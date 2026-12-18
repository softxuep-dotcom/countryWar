// AI 势力：会守都城、会主动打人（包括玩家和其他 AI）、会集结兵力、会升级，难的还会用火攻。
// 针对原作差评"AI 太被动、不会打你"。

import { NEUTRAL, SKILLS } from '../config.js';

export const AI_PRESETS = {
  easy: {
    thinkMin: 2.8, thinkMax: 4.5, margin: 1.5, playerBias: 0.6, neutralBias: 1.4,
    econ: 0.3, minAttack: 10, firstDelay: 5, useFire: false, hostileStart: 0.25, hostileRamp: 300,
  },
  normal: {
    thinkMin: 1.8, thinkMax: 3.0, margin: 1.3, playerBias: 1.0, neutralBias: 1.15,
    econ: 0.45, minAttack: 8, firstDelay: 3, useFire: false, hostileStart: 0.25, hostileRamp: 300,
  },
  hard: {
    thinkMin: 1.2, thinkMax: 2.2, margin: 1.2, playerBias: 1.15, neutralBias: 1.0,
    econ: 0.55, minAttack: 8, firstDelay: 2, useFire: true, hostileStart: 0.25, hostileRamp: 300,
  },
};

export function aiParams(spec = {}) {
  const { preset = 'normal', ...rest } = spec;
  return { ...AI_PRESETS[preset], ...rest };
}

export class AIController {
  constructor(world, factionId, params, rng = Math.random) {
    this.w = world;
    this.id = factionId;
    this.p = params;
    this.rng = rng;
    this.timer = params.firstDelay * (0.6 + rng() * 0.8);
  }

  update(dt) {
    const f = this.w.faction(this.id);
    if (!f.alive || this.w.result) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = this.p.thinkMin + this.rng() * (this.p.thinkMax - this.p.thinkMin);
    this.think();
  }

  think() {
    // 开局给玩家喘息：对玩家的敌意从 hostileStart 起，经 hostileRamp 秒升满；3 分钟后越来越敢打，避免僵局
    const t = this.w.time;
    this.playerBiasNow = this.p.playerBias * Math.min(1, this.p.hostileStart + t / this.p.hostileRamp);
    this.marginNow = Math.max(1.05, this.p.margin - Math.max(0, t - 180) / 500);
    const mine = this.mine();
    // 先为前线分配援兵，避免只要能进攻就永远不补防。
    this.reinforce(mine);
    if (this.w.level.features?.upgrade !== false && this.rng() < this.p.econ) this.tryUpgrade();
    if (this.p.useFire && this.w.level.features?.fire !== false && this.rng() < 0.3) this.tryFire();
    this.attack(mine);
  }

  mine() { return this.w.citiesOf(this.id); }

  // 敌方边境城集结的援军也算威胁。进攻时只略过这次准备攻下的目标。
  pressure(c, exclude = -1) {
    const w = this.w;
    let threat = 0;
    for (const { to } of w.adj[c.id]) {
      if (to === exclude) continue;
      const n = w.cities[to];
      if (n.owner === NEUTRAL || !w.isHostile(this.id, n.owner)) continue;
      threat = Math.max(threat, n.troops + w.incomingOwn(to, n.owner));
    }
    return threat / w.defOf(c);
  }

  available(c, exclude = -1) {
    const w = this.w;
    const base = w.isCapital(c) ? 6 : 2;
    const reserve = this.pressure(c, exclude) * (w.isCapital(c) ? 0.85 : 0.6);
    const underAttack = w.incomingHostile(c.id, this.id) / w.defOf(c);
    return Math.max(0, Math.floor(c.troops - base - Math.max(reserve, underAttack)));
  }

  reinforce(mine) {
    const w = this.w;
    const fronts = [];
    for (const c of mine) {
      const incoming = w.incomingHostile(c.id, this.id);
      const threat = this.pressure(c);
      if (!incoming && !threat) continue;
      const defended = c.troops + w.incomingOwn(c.id, this.id);
      const urgent = incoming > 0 && incoming / w.defOf(c) + 2 > defended;
      const desired = Math.max(incoming / w.defOf(c) + 4, threat * 0.85 + 2);
      const need = Math.min(w.reinforcementRoom(c), Math.ceil(desired - defended));
      if (need < (urgent ? 1 : 6)) continue;
      const score = (urgent ? 200 : 0) + need * (w.isCapital(c) ? 2 : 1);
      fronts.push({ c, need, score, urgent });
    }
    if (!fronts.length) return;

    // 不从同样缺兵的前线抽调，避免两座城来回对调。断路的城不参与。
    const pending = new Set(fronts.map(f => f.c.id));
    const sources = mine.filter(c => !pending.has(c.id) && !w.incomingHostile(c.id, this.id));
    for (const f of fronts.sort((a, b) => b.score - a.score)) {
      const helpers = [];
      for (const src of sources) {
        const avail = Math.min(this.available(src), Math.floor(src.troops * 0.7));
        if (avail < (f.urgent ? 2 : 5)) continue;
        const path = w.findPath(this.id, src.id, f.c.id);
        if (path) helpers.push({ path, avail, travel: w.travelTime(path) });
      }
      if (!helpers.length) continue;
      for (const h of helpers.sort((a, b) => a.travel - b.travel || b.avail - a.avail)) {
        const army = w.send(this.id, h.path, Math.min(f.need, h.avail));
        if (army) f.need -= army.count;
        if (f.need <= 0) break;
      }
      break;
    }
  }

  // 从 src 出发、只经过己方城，能打到的所有非己方城
  reachable(srcId) {
    const w = this.w;
    const me = this.id;
    const prev = new Map([[srcId, -1]]);
    const queue = [srcId];
    const out = [];
    for (let qi = 0; qi < queue.length; qi++) {
      const cur = queue[qi];
      for (const { to } of w.adj[cur]) {
        if (prev.has(to)) continue;
        prev.set(to, cur);
        const c = w.cities[to];
        if (c.owner === me) {
          queue.push(to);
        } else {
          const path = [to];
          for (let p = cur; p !== -1; p = prev.get(p)) path.push(p);
          out.push({ target: c, path: path.reverse() });
        }
      }
    }
    return out;
  }

  // 估算打下目标需要多少兵（到达时）
  needFor(t, travel) {
    const w = this.w;
    const growth = Math.max(0, travel - Math.max(0, t.burnUntil - w.time)) * w.prodOf(t);
    const troops = Math.min(w.capOf(t), t.troops + growth + w.incomingOwn(t.id, t.owner));
    return Math.max(1, troops * w.defOf(t)) - w.incomingOwn(t.id, this.id);
  }

  // 最后两国争夺通往都城的要道。只缓存道路距离，实际能否借道仍以每次出征时的归属为准。
  duelDistances() {
    const w = this.w;
    if (w.level.stageId !== 'stage4') return null;
    let rival = null;
    for (const f of w.factions.values()) {
      if (!f.alive || f.id === this.id) continue;
      if (rival) return null;
      rival = f;
    }
    if (!rival || rival.capital < 0) return null;
    if (this.duelCapital === rival.capital) return this.distances;
    const distance = new Int16Array(w.cities.length).fill(-1);
    const queue = [rival.capital];
    distance[rival.capital] = 0;
    for (const id of queue) {
      for (const { to } of w.adj[id]) {
        if (distance[to] >= 0) continue;
        distance[to] = distance[id] + 1;
        queue.push(to);
      }
    }
    this.duelCapital = rival.capital;
    this.distances = distance;
    return distance;
  }

  valueOf(t, distance) {
    const w = this.w;
    let v = w.typeOf(t).value;
    if (t.owner === w.player) {
      v *= this.playerBiasNow ?? this.p.playerBias;
      // 大混战里分散多国围攻玩家的压力，仍会抓落单的城；决战恢复正常。
      if (w.level.stageId === 'stage4' && !distance) v *= 0.55;
    }
    if (t.owner === NEUTRAL) v *= this.p.neutralBias;
    if (w.isCapital(t)) v *= 2.5; // 能灭国就灭国
    if (distance) v *= 2 ** -distance[t.id];
    return v;
  }

  // 每座城只做一次己方路网搜索，单城出击与跨城联攻共用同一批路径。
  attack(mine) {
    const w = this.w;
    const distance = this.duelDistances();
    // 决战多带一批驻军，减少刚占下就被反夺的消耗战。
    const margin = this.marginNow + (distance ? 0.6 : 0);
    const groups = new Map();
    for (const src of mine) {
      if (src.troops < this.p.minAttack) continue;
      for (const { target, path } of this.reachable(src.id)) {
        if (!w.isHostile(this.id, target.owner)) continue;
        const avail = this.available(src, target.id);
        if (avail < 4) continue;
        if (!groups.has(target)) groups.set(target, []);
        groups.get(target).push({ path, avail, travel: w.travelTime(path) });
      }
    }
    let best = null;
    for (const [target, parts] of groups) {
      // 按抵达时间逐个加入兵源，只征用能满足胜算的最近一批。
      parts.sort((a, b) => a.travel - b.travel || b.avail - a.avail);
      let total = 0;
      for (const part of parts) {
        total += part.avail;
        const need = this.needFor(target, part.travel);
        if (need <= 0) break;
        if (total < need * margin + 1) continue;
        const score = this.valueOf(target, distance) / (need + 6 + part.travel * 1.5);
        if (!best || score > best.score) {
          // 敌后还有重兵时，随进攻部队多带一支驻军，避免刚攻下就被反扑。
          const garrison = Math.min(w.capOf(target) / 3, this.pressure(target) * 0.5);
          const count = Math.ceil(need + Math.max(garrison, need * (margin - 1))) + 2;
          best = { parts, score, count: Math.min(total, count) };
        }
        break;
      }
    }
    if (!best) return;
    for (const part of best.parts) {
      const army = w.send(this.id, part.path, Math.min(part.avail, best.count));
      if (army) best.count -= army.count;
      if (best.count <= 0) break;
    }
  }

  tryUpgrade() {
    const w = this.w;
    const f = w.faction(this.id);
    const reserve = this.p.useFire ? SKILLS.fire.cost : 0;
    const order = { capital: 0, granary: 1, city: 2, pass: 3 };
    const candidates = this.mine()
      .filter((c) => w.upgradeCost(c) !== null && f.gold - reserve >= w.upgradeCost(c))
      .sort((a, b) => (order[w.effectiveType(a)] - order[w.effectiveType(b)]) || (Number(w.isFrontline(a)) - Number(w.isFrontline(b))));
    if (candidates.length) w.upgrade(this.id, candidates[0].id);
  }

  tryFire() {
    const w = this.w;
    const f = w.faction(this.id);
    if (w.cooldownLeft(this.id, 'fire') > 0 || f.gold < SKILLS.fire.cost + 10) return;
    let best = null;
    for (const c of this.mine()) {
      for (const { to } of w.adj[c.id]) {
        const t = w.cities[to];
        if (t.owner === this.id || t.owner === NEUTRAL || !w.isHostile(this.id, t.owner) || t.troops < 20) continue;
        const score = t.troops * (t.owner === w.player ? this.playerBiasNow : 1);
        if (!best || score > best.score) best = { t, score };
      }
    }
    if (best) w.castFire(this.id, best.t.id);
  }
}
