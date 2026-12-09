// AI 势力：会守都城、会主动打人（包括玩家和其他 AI）、会集结兵力、会升级，难的还会用火攻。
// 针对原作差评"AI 太被动、不会打你"。

import { CITY_TYPES, NEUTRAL, SKILLS } from '../config.js';

export const AI_PRESETS = {
  easy: {
    thinkMin: 2.8, thinkMax: 4.5, margin: 1.5, playerBias: 0.6, neutralBias: 1.4,
    econ: 0.3, minAttack: 10, firstDelay: 5, maxHops: 2, useFire: false, hostileStart: 0.25, hostileRamp: 300,
  },
  normal: {
    thinkMin: 1.8, thinkMax: 3.0, margin: 1.3, playerBias: 1.0, neutralBias: 1.15,
    econ: 0.45, minAttack: 8, firstDelay: 3, maxHops: 3, useFire: false, hostileStart: 0.25, hostileRamp: 300,
  },
  hard: {
    thinkMin: 1.2, thinkMax: 2.2, margin: 1.2, playerBias: 1.15, neutralBias: 1.0,
    econ: 0.55, minAttack: 8, firstDelay: 2, maxHops: 3, useFire: true, hostileStart: 0.25, hostileRamp: 300,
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
    if (this.defend()) return;
    if (this.rng() < this.p.econ) this.tryUpgrade();
    if (this.p.useFire && this.rng() < 0.3) this.tryFire();
    if (this.attack()) return;
    if (this.combinedAttack()) return;
    this.consolidate();
  }

  mine() { return this.w.citiesOf(this.id); }

  // 边境城留守兵力：周围敌军越多留得越多，都城多留
  // exclude：正要进攻的目标不算威胁（打下来威胁就没了，否则攻都城时会一直不敢出手）
  keepFor(c, exclude = -1) {
    const w = this.w;
    let threat = 0;
    for (const { to } of w.adj[c.id]) {
      if (to === exclude) continue;
      const n = w.cities[to];
      if (n.owner !== c.owner && n.owner !== NEUTRAL && w.isHostile(c.owner, n.owner)) threat = Math.max(threat, n.troops);
    }
    let keep = 2 + threat * 0.45;
    if (c.type === 'capital') keep = 4 + threat * 0.7;
    return Math.min(keep, c.troops * 0.75);
  }

  // 有敌军来袭且守不住：从相邻己方城调兵
  defend() {
    const w = this.w;
    const me = this.id;
    let worst = null;
    for (const c of this.mine()) {
      const inc = w.incomingHostile(c.id, me);
      if (inc <= 0) continue;
      const deficit = inc - (c.troops + w.incomingOwn(c.id, me)) * w.defOf(c);
      if (deficit <= -2) continue;
      const score = deficit * (c.type === 'capital' ? 3 : 1);
      if (!worst || score > worst.score) worst = { c, deficit, score };
    }
    if (!worst) return false;
    const target = worst.c;
    const helpers = w.adj[target.id]
      .map((n) => w.cities[n.to])
      .filter((n) => n.owner === me && n.troops > 4 && w.incomingHostile(n.id, me) < n.troops * 0.5)
      .sort((a, b) => b.troops - a.troops);
    let need = worst.deficit / w.defOf(target) + 4;
    let sent = false;
    for (const h of helpers) {
      if (need <= 0) break;
      const amount = Math.min(Math.floor(h.troops * 0.7), Math.ceil(need));
      if (amount < 2) continue;
      if (w.send(me, [h.id, target.id], amount)) {
        need -= amount;
        sent = true;
      }
    }
    return sent;
  }

  // 从 src 出发、只经过己方城，能打到的所有非己方城
  reachable(srcId) {
    const w = this.w;
    const me = this.id;
    const prev = new Map([[srcId, -1]]);
    const depth = new Map([[srcId, 0]]);
    const queue = [srcId];
    const out = [];
    for (let qi = 0; qi < queue.length; qi++) {
      const cur = queue[qi];
      const d = depth.get(cur);
      for (const { to } of w.adj[cur]) {
        if (prev.has(to)) continue;
        prev.set(to, cur);
        depth.set(to, d + 1);
        const c = w.cities[to];
        if (c.owner === me) {
          if (d + 1 < this.p.maxHops) queue.push(to);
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
    let troops = t.troops;
    if (t.owner !== NEUTRAL && t.burnUntil <= w.time + travel) {
      troops = Math.min(Math.max(troops, w.capOf(t)), troops + w.prodOf(t) * travel);
    }
    return troops * w.defOf(t) - w.incomingOwn(t.id, this.id);
  }

  valueOf(t) {
    const w = this.w;
    let v = CITY_TYPES[t.type].value;
    if (t.owner === w.player) v *= this.playerBiasNow ?? this.p.playerBias;
    if (t.owner === NEUTRAL) v *= this.p.neutralBias;
    if (t.type === 'capital' && t.owner !== NEUTRAL) v *= 2.5; // 能灭国就灭国
    return v;
  }

  attack() {
    const w = this.w;
    const me = this.id;
    let best = null;
    for (const src of this.mine()) {
      if (src.troops < this.p.minAttack) continue;
      for (const { target: t, path } of this.reachable(src.id)) {
        if (!w.isHostile(me, t.owner)) continue;
        const avail = Math.floor(src.troops - this.keepFor(src, t.id));
        if (avail < 3) continue;
        const travel = w.travelTime(path);
        const need = this.needFor(t, travel);
        if (need <= 0) continue;
        if (avail < need * this.marginNow + 1) continue;
        const score = this.valueOf(t) / (need + 6 + travel * 1.5);
        if (!best || score > best.score) {
          best = { score, path, count: Math.min(avail, Math.ceil(need * this.marginNow) + 2) };
        }
      }
    }
    if (!best) return false;
    return !!w.send(me, best.path, best.count);
  }

  // 单城打不下：几座相邻己方城一起打同一个目标
  combinedAttack() {
    const w = this.w;
    const me = this.id;
    const groups = new Map();
    for (const src of this.mine()) {
      for (const { to, edge } of w.adj[src.id]) {
        const t = w.cities[to];
        if (t.owner === me || !w.isHostile(me, t.owner)) continue;
        const avail = Math.floor(src.troops - this.keepFor(src, to));
        if (avail < 4) continue;
        let g = groups.get(to);
        if (!g) groups.set(to, (g = { t, parts: [], total: 0, travel: 0 }));
        g.parts.push({ src, avail });
        g.total += avail;
        g.travel = Math.max(g.travel, edge.len / 80);
      }
    }
    let best = null;
    for (const g of groups.values()) {
      if (g.parts.length < 2) continue;
      const need = this.needFor(g.t, g.travel);
      if (need <= 0 || g.total < need * this.marginNow + 2) continue;
      const score = this.valueOf(g.t) / (need + 6);
      if (!best || score > best.score) best = { ...g, need, score };
    }
    if (!best) return false;
    let remaining = Math.ceil(best.need * this.marginNow) + 3;
    for (const { src, avail } of best.parts.sort((a, b) => b.avail - a.avail)) {
      if (remaining <= 0) break;
      const n = Math.min(avail, remaining);
      if (w.send(me, [src.id, best.t.id], n)) remaining -= n;
    }
    return true;
  }

  // 后方城把兵送往压力最大的前线
  consolidate() {
    const w = this.w;
    const me = this.id;
    const mine = this.mine();
    const fronts = mine.filter((c) => w.isFrontline(c));
    if (!fronts.length) return false;
    const pressure = (c) => {
      let s = 0;
      for (const { to } of w.adj[c.id]) {
        const n = w.cities[to];
        if (n.owner !== me) s += n.owner === NEUTRAL ? n.troops * 0.3 : n.troops;
      }
      return s - c.troops * 0.5;
    };
    for (const c of mine) {
      if (w.isFrontline(c) || c.troops < 12) continue;
      let best = null;
      for (const f of fronts) {
        const path = w.findPath(me, c.id, f.id);
        if (!path) continue;
        const score = pressure(f) - path.length * 4;
        if (!best || score > best.score) best = { path, score };
      }
      if (best && w.send(me, best.path, Math.floor(c.troops * 0.7))) return true;
    }
    return false;
  }

  tryUpgrade() {
    const w = this.w;
    const f = w.faction(this.id);
    const reserve = this.p.useFire ? SKILLS.fire.cost : 0;
    const order = { capital: 0, granary: 1, city: 2, pass: 3 };
    const candidates = this.mine()
      .filter((c) => w.upgradeCost(c) !== null && f.gold - reserve >= w.upgradeCost(c))
      .sort((a, b) => (order[a.type] - order[b.type]) || (Number(w.isFrontline(a)) - Number(w.isFrontline(b))));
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
