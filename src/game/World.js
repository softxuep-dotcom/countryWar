// 纯逻辑世界：城池、道路、行军、遭遇战、经济、火攻、胜负、存档。不依赖 Phaser。
// 渲染层每帧读取 world 状态，并消费 world.events 做表现。

import {
  CITY_TYPES, LEVEL_MULT, MAX_LEVEL, UPGRADE_COST, ARMY_SPEED, SEA_SPEED_MULT,
  ADS, FALLEN_TROOP_MULT, SKILLS, NEUTRAL,
} from '../config.js';

const CLASH_RANGE = 14; // 两支相向部队相距多少像素即交战

function pathTo(prev, from, to) {
  if (from===to || !(prev[to]>=0)) return null;
  const path=[to];
  for(let p=to;p!==from;) {
    p=prev[p];
    path.push(p);
  }
  return path.reverse();
}

export class World {
  constructor(level) {
    this.level = level;
    this.player = level.player;
    this.time = 0;
    this.result = null; // 'win' | 'lose'
    this.events = [];
    this.stats = { captured: 0, lost: 0, sent: 0 };

    this.factions = new Map();
    for (const f of level.factions) {
      const isPlayer = f.id === level.player;
      this.factions.set(f.id, {
        id: f.id,
        name: f.name,
        short: f.short || f.name,
        color: f.color,
        isPlayer,
        alive: true,
        capital: -1,
        gold: isPlayer ? (level.startGold ?? 20) : (level.aiStartGold ?? 10),
      });
    }

    this.keyIndex = new Map();
    this.cities = level.cities.map((c, i) => {
      if (!CITY_TYPES[c.type]) throw new Error(`unknown city type ${c.type}`);
      if (c.owner && !this.factions.has(c.owner)) throw new Error(`unknown owner ${c.owner}`);
      this.keyIndex.set(c.id, i);
      const owner = c.owner || NEUTRAL;
      const capitalOf = c.type === 'capital' && owner !== NEUTRAL ? owner : null;
      if (capitalOf) this.factions.get(capitalOf).capital = i;
      const effType = c.type === 'capital' && !capitalOf ? 'city' : c.type;
      return {
        id: i,
        key: c.id,
        name: c.name,
        x: c.x,
        y: c.y,
        type: c.type,
        capitalOf,
        wild: false,
        owner,
        troops: c.troops ?? 10,
        level: 1,
        burnUntil: -1,
        protectedUntil: 0,
        radius: CITY_TYPES[effType].radius,
      };
    });

    this.edges = [];
    this.adj = this.cities.map(() => []);
    const addEdge = (ka, kb, sea) => {
      const a = this.keyIndex.get(ka);
      const b = this.keyIndex.get(kb);
      if (a === undefined || b === undefined) throw new Error(`bad road ${ka}-${kb}`);
      if (this.edgeBetween(a, b)) throw new Error(`duplicate road ${ka}-${kb}`);
      const A = this.cities[a];
      const B = this.cities[b];
      const edge = { id: this.edges.length, a, b, sea: !!sea, len: Math.hypot(A.x - B.x, A.y - B.y) };
      this.edges.push(edge);
      this.adj[a].push({ to: b, edge });
      this.adj[b].push({ to: a, edge });
    };
    for (const [a, b] of level.roads) addEdge(a, b, false);
    for (const [a, b] of level.seaRoads || []) addEdge(a, b, true);

    this.armies = [];
    this.reserved = new Float64Array(this.cities.length);
    this.nextArmyId = 1;
    this.cooldowns = new Map(); // `${owner}:${skill}` -> 可再次使用的时间
    this.lastFall = new Map(); // 亡国方 -> { capital, cities }，援军复活用
  }

  // ---------- 查询 ----------

  faction(id) { return this.factions.get(id); }
  city(key) { return this.cities[this.keyIndex.get(key)]; }
  capitalOf(owner) {
    const f = this.factions.get(owner);
    return f && f.capital >= 0 ? this.cities[f.capital] : null;
  }
  isCapitalOf(c, owner) { return !!c && owner !== NEUTRAL && c.capitalOf === owner; }
  isCapital(c) { return !!c && c.capitalOf !== null && c.owner === c.capitalOf; }
  effectiveType(c) { return c.type === 'capital' && !this.isCapital(c) ? 'city' : c.type; }
  typeOf(c) { return CITY_TYPES[this.effectiveType(c)]; }
  prodOf(c) {
    if (c.wild) return this.typeOf(c).prod * 0.3;
    return c.owner === NEUTRAL ? 0 : this.typeOf(c).prod * LEVEL_MULT[c.level].prod;
  }
  capOf(c) { return c.wild ? 25 : Math.round(this.typeOf(c).cap * LEVEL_MULT[c.level].cap); }
  defOf(c) {
    const t = this.typeOf(c);
    return t.defPerLevel ? Math.round(10 * (t.def + (c.level - 1) * t.defPerLevel)) / 10 : t.def;
  }
  goldOf(c) {
    if (c.wild || c.owner === NEUTRAL) return 0;
    const t = this.typeOf(c);
    return t.goldPerLevel ? Math.round(10 * (t.gold + (c.level - 1) * t.goldPerLevel)) / 10 : t.gold;
  }
  upgradeCost(c) { return c.level >= MAX_LEVEL ? null : UPGRADE_COST[c.level + 1]; }
  citiesOf(owner) { return this.cities.filter((c) => c.owner === owner); }

  edgeBetween(a, b) {
    const n = this.adj[a].find((x) => x.to === b);
    return n ? n.edge : null;
  }

  // 没有结盟：不同势力（含中立）之间都可以互相攻击
  isHostile(a, b) { return a !== b; }
  protectionLeft(c) { return c ? Math.max(0, c.protectedUntil - this.time) : 0; }
  canAttack(owner, city) { return this.isHostile(owner, city.owner) && !this.protectionLeft(city); }

  isFrontline(c) {
    return this.adj[c.id].some((n) => this.cities[n.to].owner !== c.owner);
  }

  cooldownLeft(owner, skill) {
    return Math.max(0, (this.cooldowns.get(`${owner}:${skill}`) ?? 0) - this.time);
  }

  // 广度优先找路：中途经过的城必须是 owner 自己的，终点任意。
  routeTree(owner, from, stop = -1) {
    const prev = new Int32Array(this.cities.length).fill(-1);
    const queue = [from];
    prev[from] = from;
    for (let qi = 0; qi < queue.length; qi++) {
      const cur = queue[qi];
      for (const { to: nx } of this.adj[cur]) {
        if (prev[nx] !== -1) continue;
        prev[nx] = cur;
        if (nx === stop) return prev;
        if (this.cities[nx].owner === owner) queue.push(nx);
      }
    }
    return prev;
  }

  findPath(owner, from, to) {
    if (from===to) return null;
    return pathTo(this.routeTree(owner,from,to),from,to);
  }

  // 拖线高亮一次查出所有目的地。与松手时 canOrder 共用同一条最短路和通行规则。
  orderPaths(owner, from) {
    const paths = new Map();
    if (this.cities[from]?.owner !== owner) return paths;
    const prev = this.routeTree(owner,from);
    for (const c of this.cities) {
      if (c.owner!==owner && !this.canAttack(owner,c)) continue;
      const path=pathTo(prev,from,c.id);
      if (path) paths.set(c.id,path);
    }
    return paths;
  }

  travelTime(path, segment = 0, travelled = 0) {
    let t = 0;
    for (let i = segment; i < path.length - 1; i++) {
      const e = this.edgeBetween(path[i], path[i + 1]);
      t += (e.len - (i === segment ? travelled : 0)) / (ARMY_SPEED * (e.sea ? SEA_SPEED_MULT : 1));
    }
    return t;
  }

  // 估算最后一路抵达时还缺多少兵。只计已经出发的同阵营部队，不预测未来调令或途中交战。
  troopsNeeded(owner, target, travel) {
    let defenders = target.troops, support = 0;
    for (const a of this.armies) {
      if (a.dead || a.target !== target.id || this.travelTime(a.path, a.seg, a.t) > travel) continue;
      if (a.owner === target.owner) defenders += a.count;
      if (a.owner === owner) support += a.count;
    }
    const burn = Math.max(0, target.burnUntil - this.time);
    defenders = Math.min(this.capOf(target), defenders + this.prodOf(target) * Math.max(0, travel-burn));
    return Math.max(0, Math.floor(defenders * this.defOf(target) + 1e-6) + 1 - support);
  }

  // 能否从 from 向 to 下令；返回路径或 null
  canOrder(owner, from, to) {
    const src = this.cities[from];
    const dst = this.cities[to];
    if (!src || !dst || from === to || src.owner !== owner) return null;
    if (dst.owner !== owner && !this.canAttack(owner, dst)) return null;
    return this.findPath(owner, from, to);
  }

  incomingHostile(cityId, owner) {
    let s = 0;
    for (const a of this.armies) {
      if (!a.dead && a.target === cityId && a.owner !== owner && this.isHostile(owner, a.owner)) s += a.count;
    }
    return s;
  }

  incomingOwn(cityId, owner) {
    let s = 0;
    for (const a of this.armies) if (!a.dead && a.target === cityId && a.owner === owner) s += a.count;
    return s;
  }

  // 下令时实时计算，连发多路援军也不能重复占用同一个空位。
  reinforcementRoom(c) {
    return Math.max(0, this.capOf(c) - Math.floor(c.troops) - this.incomingOwn(c.id, c.owner));
  }

  roadPoint(edge, t) {
    const a = this.cities[edge.a];
    const b = this.cities[edge.b];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const bend = this.level.land.coast ? Math.sin(t * Math.PI * 2) * 0.034 : 0;
    return { x: a.x + dx * t - dy * bend, y: a.y + dy * t + dx * bend };
  }

  armyPos(a) {
    const t = Math.min(1, a.t / a.edge.len);
    return this.roadPoint(a.edge, a.path[a.seg] === a.edge.a ? t : 1 - t);
  }

  shares() {
    const counts = new Map();
    for (const c of this.cities) counts.set(c.owner, (counts.get(c.owner) || 0) + 1);
    return counts;
  }

  // ---------- 指令 ----------

  send(owner, path, count) {
    if (!path || path.length < 2) return null;
    const src = this.cities[path[0]];
    if (owner === NEUTRAL || src.owner !== owner) return null;
    const dst = this.cities[path[path.length - 1]];
    if (dst.owner !== owner && !this.canAttack(owner, dst)) return null;
    const limit = dst.owner === owner ? this.reinforcementRoom(dst) : Infinity;
    const n = Math.floor(Math.min(count, src.troops, limit));
    if (n < 1) return null;
    src.troops -= n;
    const army = this.startMarch(owner, path, n);
    if (owner === this.player) this.stats.sent += n;
    this.events.push({ type: 'send', owner, from: path[0], to: army.target, count: n });
    return army;
  }

  startMarch(owner, path, count) {
    const army = {
      id: this.nextArmyId++,
      owner,
      count,
      path,
      seg: 0,
      t: 0,
      edge: this.edgeBetween(path[0], path[1]),
      target: path[path.length - 1],
      dead: false,
    };
    this.armies.push(army);
    return army;
  }

  // ratio < 1：按比例出兵；ratio >= 1：全军出动，留 1 兵守城
  orderRatio(owner, from, to, ratio) {
    const path = this.canOrder(owner, from, to);
    if (!path) return null;
    const src = this.cities[from];
    const count = ratio >= 1 ? Math.floor(src.troops) - 1 : Math.floor(src.troops * ratio);
    if (count < 1) return null;
    return this.send(owner, path, count);
  }

  upgrade(owner, cityId) {
    const c = this.cities[cityId];
    const f = this.factions.get(owner);
    if (!c || !f || c.owner !== owner) return false;
    const cost = this.upgradeCost(c);
    if (cost === null || f.gold < cost) return false;
    f.gold -= cost;
    c.level += 1;
    this.events.push({ type: 'upgrade', city: cityId, owner, level: c.level });
    return true;
  }

  // 兼容旧档已经领取的免费火攻，冷却照算。
  castFire(owner, cityId, free = false) {
    const s = SKILLS.fire;
    const f = this.factions.get(owner);
    const c = this.cities[cityId];
    if (!f?.alive || !c || !this.canAttack(owner, c)) return false;
    if (this.cooldownLeft(owner, 'fire') > 0 || (!free && f.gold < s.cost)) return false;
    if (!free) f.gold -= s.cost;
    this.cooldowns.set(`${owner}:fire`, this.time + s.cooldown);
    const lost = Math.floor(c.troops * s.ratio);
    c.troops -= lost;
    c.burnUntil = this.time + s.burn;
    this.events.push({ type: 'fire', city: cityId, owner, lost });
    return true;
  }

  // ---------- 存档 ----------

  // 保留产兵和行军的小数进度，避免反复读档改变驻军空位或技能剩余时间。
  snapshot() {
    const cooldowns = {};
    for (const [k, until] of this.cooldowns) {
      if (until > this.time) cooldowns[k] = until;
    }
    return {
      time: this.time,
      stats: { ...this.stats },
      cities: this.cities.map((c) => [c.owner, c.troops, c.level, c.wild, c.burnUntil, c.protectedUntil]),
      factions: Object.fromEntries([...this.factions.values()].map((f) => [f.id, [f.alive, f.gold]])),
      armies: this.armies.filter(a => !a.dead).map(({ id, owner, count, path, seg, t, returning }) =>
        ({ id, owner, count, path: [...path], seg, t, returning })),
      cooldowns,
    };
  }

  // 旧档没有 armies。直接恢复在途状态，避免再次扣兵、播报或按当前归属重算路线。
  restoreArmies(rows) {
    this.armies = [];
    this.nextArmyId = 1;
    this.reserved.fill(0);
    if (!Array.isArray(rows)) return;
    const seen = new Set();
    for (const row of rows) {
      if (!row || row.dead || !this.factions.get(row.owner)?.alive) continue;
      const { id, owner, count, path, seg, t, returning } = row;
      if (!Number.isSafeInteger(id) || id < 1 || id > 0x7fffffff || seen.has(id) || !Number.isSafeInteger(count) || count < 1) continue;
      if (!Array.isArray(path) || path.length > this.cities.length || !Number.isInteger(seg) || seg < 0 || seg+1 >= path.length) continue;
      if (new Set(path).size !== path.length) continue;
      if (path.some((p,i) => !Number.isInteger(p) || !this.cities[p] || (i && !this.edgeBetween(path[i-1],p)))) continue;
      const edge = this.edgeBetween(path[seg], path[seg+1]);
      if (!Number.isFinite(t) || t < 0 || t >= edge.len) continue;
      const target = path[path.length-1];
      const army = { id, owner, count, path: [...path], seg, t, edge, target, dead: false };
      if (returning === true) army.returning = true;
      this.armies.push(army);
      if (this.cities[target].owner === owner) this.reserved[target] += count;
      this.nextArmyId = Math.max(this.nextArmyId, id + 1);
      seen.add(id);
    }
  }

  restore(snap) {
    if (!snap || !Array.isArray(snap.cities) || snap.cities.length !== this.cities.length) return false;
    if (snap.time != null && (!Number.isFinite(snap.time) || snap.time < 0)) return false;
    // 最早的战役存档也会写全各国。漏掉亡国方会沿用新局的存活状态，导致无法一统。
    for (const { id, capital } of this.factions.values()) {
      const state = snap.factions?.[id];
      if (!Array.isArray(state) || typeof state[0] !== 'boolean' || !Number.isFinite(state[1])) return false;
      if (state[0] && capital >= 0 && snap.cities[capital]?.[0] !== id) return false;
    }
    for (const row of snap.cities) {
      if (!Array.isArray(row) || (row[0] !== NEUTRAL && !this.factions.has(row[0])) ||
          !Number.isFinite(row[1]) || row[1] < 0 || !Number.isInteger(row[2]) || !LEVEL_MULT[row[2]]) return false;
    }
    this.time = snap.time || 0;
    snap.cities.forEach(([owner, troops, level, wild, burnUntil, protectedUntil], i) => {
      const c = this.cities[i];
      c.owner = owner;
      // 旧档无法区分曾被占领的初始中立城，按开局归属保守推断。
      c.wild = owner === NEUTRAL && (wild ?? !!this.level.cities[i].owner);
      c.level = level;
      c.troops = Math.min(troops, this.capOf(c));
      c.burnUntil = Number.isFinite(burnUntil) ? burnUntil : -1;
      c.protectedUntil = owner !== NEUTRAL && Number.isFinite(protectedUntil)
        ? Math.min(protectedUntil, this.time + Math.max(ADS.reviveProtection, ADS.retryProtection)) : 0;
      c.radius = this.typeOf(c).radius;
    });
    for (const f of this.factions.values()) [f.alive, f.gold] = snap.factions[f.id];
    this.stats = { captured: 0, lost: 0, sent: 0, ...snap.stats };
    this.restoreArmies(snap.armies);
    this.events = [];
    this.cooldowns.clear();
    for (const [k, until] of Object.entries(snap.cooldowns || {})) {
      if (until > this.time) this.cooldowns.set(k, until);
    }
    this.lastFall.clear();
    this.result = null;
    return true;
  }

  // ---------- 推进 ----------

  update(dt) {
    if (this.result) return;
    this.time += dt;

    // 援军提前占位。自然产兵不抢在途名额，遭遇战或改旗后自动释放。
    this.reserved.fill(0);
    for (const a of this.armies) {
      if (!a.dead && this.cities[a.target].owner === a.owner) this.reserved[a.target] += a.count;
    }
    for (const c of this.cities) {
      if (c.owner === NEUTRAL && !c.wild) continue;
      if (!c.wild) this.factions.get(c.owner).gold += this.goldOf(c) * dt;
      const cap = this.capOf(c) - this.reserved[c.id];
      if (c.burnUntil > this.time) continue;
      if (c.troops < cap) c.troops = Math.min(cap, c.troops + this.prodOf(c) * dt);
    }

    // 本帧新产生的回撤部队从下一帧开始移动。
    for (let i = 0, n = this.armies.length; i < n; i++) {
      const a = this.armies[i];
      if (a.dead) continue;
      a.t += ARMY_SPEED * (a.edge.sea ? SEA_SPEED_MULT : 1) * dt;
      while (!a.dead && a.t >= a.edge.len) {
        const node = this.cities[a.path[a.seg + 1]];
        const isFinal = a.seg + 1 === a.path.length - 1;
        if (isFinal || (node.owner !== a.owner && this.isHostile(a.owner, node.owner))) {
          a.dead = true;
          this.arrive(a, node);
          break;
        }
        a.t -= a.edge.len;
        a.seg += 1;
        a.edge = this.edgeBetween(a.path[a.seg], a.path[a.seg + 1]);
      }
    }

    this.resolveClashes();
    this.armies = this.armies.filter((a) => !a.dead);

    this.checkEnd();
  }

  arrive(a, node) {
    if (node.owner === a.owner) {
      // 合攻中先到的部队可能已经夺城，后到部队按新城的容量入驻。
      const count = Math.min(a.count, this.capOf(node) - Math.floor(node.troops));
      node.troops = Math.min(this.capOf(node), node.troops + count);
      if (count > 0) this.events.push({ type: 'reinforce', city: node.id, owner: a.owner, count });
      if (count < a.count) this.withdraw(a, a.count - count);
      return;
    }
    // 存档中的旧军令可能已到城下，也可能只把该城当作中转站。
    if (this.protectionLeft(node)) {
      this.withdraw(a, a.count);
      this.events.push({ type: 'repelled', city: node.id, owner: a.owner, count: a.count });
      return;
    }
    const def = this.defOf(node);
    const defenders = node.troops * def;
    if (a.count > defenders + 1e-6) {
      const survivors = Math.max(1, a.count - defenders);
      this.capture(node, a.owner, survivors);
      if (survivors > node.troops) this.withdraw(a, Math.floor(survivors - node.troops));
    } else {
      node.troops = Math.max(0, node.troops - a.count / def);
      this.events.push({ type: 'repelled', city: node.id, owner: a.owner, count: a.count });
    }
  }

  // 攻城超编时沿来路退回，优先回出发城。退路被切断或沿途全满的余兵遣散。
  withdraw(a, count) {
    if (!count || a.returning) return;
    const route = [a.path[a.seg + 1]];
    for (let i = a.seg; i >= 0 && this.cities[a.path[i]].owner === a.owner; i--) {
      route.push(a.path[i]);
    }
    for (let i = route.length - 1; i > 0 && count > 0; i--) {
      const n = Math.min(count, this.reinforcementRoom(this.cities[route[i]]));
      if (!n) continue;
      this.startMarch(a.owner, route.slice(0, i + 1), n).returning = true;
      count -= n;
    }
  }

  capture(city, newOwner, troops) {
    const old = city.owner;
    const wasCapital = this.isCapitalOf(city, old);
    const bounty = (wasCapital ? CITY_TYPES.capital : this.typeOf(city)).bounty;
    city.owner = newOwner;
    city.wild = false;
    city.level = 1;
    city.troops = Math.min(troops, this.capOf(city));
    city.burnUntil = -1;
    city.protectedUntil = 0;
    city.radius = this.typeOf(city).radius;
    const nf = this.factions.get(newOwner);
    if (nf) nf.gold += bounty;
    if (newOwner === this.player) this.stats.captured++;
    if (old === this.player) this.stats.lost++;
    this.events.push({ type: 'capture', city: city.id, from: old, to: newOwner, bounty });
    if (wasCapital) this.collapse(old, newOwner, city);
  }

  // 都城陷落即灭国：残余城池变为中立、兵力减半，在途部队溃散
  collapse(fid, by, capital) {
    const f = this.factions.get(fid);
    if (!f || !f.alive) return;
    f.alive = false;
    const lost = [];
    for (const c of this.cities) {
      if (c.owner !== fid) continue;
      lost.push(c.id);
      c.owner = NEUTRAL;
      c.wild = true;
      c.troops = Math.min(this.capOf(c), Math.floor(c.troops * FALLEN_TROOP_MULT));
      c.level = 1;
      c.burnUntil = -1;
      c.protectedUntil = 0;
      c.radius = this.typeOf(c).radius;
    }
    for (const a of this.armies) if (a.owner === fid) a.dead = true;
    this.lastFall.set(fid, { capital: capital.id, cities: lost });
    this.events.push({ type: 'fall', faction: fid, by, city: capital.id });
  }

  // 只在战败后读档调用。保留当时的兵力与行军，普通读档不能刷新保护。
  resumeAfterDefeat() {
    const capital = this.capitalOf(this.player);
    if (this.result || !this.faction(this.player)?.alive || capital?.owner !== this.player) return false;
    capital.burnUntil = -1;
    capital.protectedUntil = Math.max(capital.protectedUntil, this.time + ADS.retryProtection);
    return true;
  }

  // ① 援军复活：收复都城和仍中立的残城，正冲着这些城去的敌军就地溃散。
  revive(fid, troops = ADS.reviveTroops) {
    const f = this.factions.get(fid);
    const fall = this.lastFall.get(fid);
    if (!f || f.alive || !fall) return false;
    f.alive = true;
    const capital = this.cities[fall.capital];
    capital.owner = fid;
    capital.wild = false;
    capital.level = 1;
    capital.troops = Math.min(troops, this.capOf(capital));
    capital.radius = this.typeOf(capital).radius;
    const back = new Set([capital.id]);
    for (const id of fall.cities) {
      const c = this.cities[id];
      if (c.owner === NEUTRAL) {
        c.owner = fid;
        c.wild = false;
        c.radius = this.typeOf(c).radius;
        back.add(id);
      }
    }
    for (const id of back) {
      const c = this.cities[id];
      c.burnUntil = -1;
      c.protectedUntil = this.time + ADS.reviveProtection;
    }
    // 改旗后，尚未走过的中转城也会触发攻城。已通过的路段不影响后续行军。
    for (const a of this.armies) {
      if (a.owner !== fid && a.path.some((id, i) => i > a.seg && back.has(id))) a.dead = true;
    }
    this.armies = this.armies.filter((a) => !a.dead);
    this.lastFall.delete(fid);
    this.result = null;
    this.events.push({ type: 'revive', faction: fid, city: capital.id, cities: [...back] });
    return true;
  }

  resolveClashes() {
    const byEdge = new Map();
    for (const a of this.armies) {
      if (a.dead) continue;
      let list = byEdge.get(a.edge.id);
      if (!list) byEdge.set(a.edge.id, (list = []));
      list.push(a);
    }
    for (const [eid, list] of byEdge) {
      if (list.length < 2) continue;
      const e = this.edges[eid];
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const A = list[i];
          const B = list[j];
          if (A.dead || B.dead || !this.isHostile(A.owner, B.owner)) continue;
          const dirA = A.path[A.seg] === e.a ? 1 : -1;
          const dirB = B.path[B.seg] === e.a ? 1 : -1;
          if (dirA === dirB) continue;
          // 以 e.a 为原点的位置；正向部队位置 >= 反向部队位置时相遇
          const sA = dirA > 0 ? A.t : e.len - A.t;
          const sB = dirB > 0 ? B.t : e.len - B.t;
          const fwd = dirA > 0 ? sA : sB;
          const back = dirA > 0 ? sB : sA;
          if (fwd + CLASH_RANGE < back) continue;
          const pos = this.armyPos(A);
          if (A.count > B.count) { A.count -= B.count; B.dead = true; }
          else if (B.count > A.count) { B.count -= A.count; A.dead = true; }
          else { A.dead = true; B.dead = true; }
          this.events.push({ type: 'clash', x: pos.x, y: pos.y, a: A.owner, b: B.owner });
        }
      }
    }
  }

  checkEnd() {
    if (this.result) return;
    const p = this.factions.get(this.player);
    if (!p.alive) {
      this.result = 'lose';
      this.events.push({ type: 'end', result: 'lose' });
      return;
    }
    for (const f of this.factions.values()) if (!f.isPlayer && f.alive) return;
    this.result = 'win';
    this.events.push({ type: 'end', result: 'win' });
  }
}
