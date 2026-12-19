// 本地存档。网页版用 localStorage；微信版由适配层把 localStorage 映射到 wx 本地存储。
// - cleared：关卡首通（stage1 / stage2 / stage3）及各国一统（unify:qin 等）
// - best：各关最快通关用时（秒）
// - campaign：第 3、4 关战役进度、复活保护和本局已得的刀币
// - profile：局外数据（刀币、皮肤和国旗、看广告进度、设置、首次启动标记）

import { kingdom, stageById } from './data/levels.js';
import { skinDef, flagDef } from './data/cosmetics.js';

const CLEARED_KEY = 'lieguo.cleared.v1';
const BEST_KEY = 'lieguo.best.v1';
const CAMPAIGN_KEY = 'lieguo.unify.v1';
const PROFILE_KEY = 'lieguo.profile.v1';
const AD_STATS_KEY = 'lieguo.adstats.v1';
export const ALL_KEYS = [CLEARED_KEY, BEST_KEY, CAMPAIGN_KEY, PROFILE_KEY, AD_STATS_KEY];

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isCount = value => Number.isSafeInteger(value) && value >= 0;
const counts = value => isRecord(value)
  ? Object.fromEntries(Object.entries(value).filter(([, n]) => isCount(n))) : {};

// 损坏的记录可能仍然是合法 JSON。只在读取时降级，不主动覆盖原档。
function read(key, fallback = {}) {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    const value = raw ? JSON.parse(raw) : null;
    const valid = Array.isArray(fallback) ? Array.isArray(value) : isRecord(value);
    return valid ? value : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    if (!globalThis.localStorage) return false;
    if (value === null) globalThis.localStorage.removeItem(key);
    else globalThis.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function clearAll() {
  for (const k of ALL_KEYS) write(k, null);
}

// ---------- 通关记录与解锁 ----------

export function loadCleared() {
  return new Set(read(CLEARED_KEY, []).filter(id =>
    typeof id === 'string' && (!id.startsWith('unify:') || kingdom(id.slice(6)))));
}

export function markCleared(id) {
  const s = loadCleared();
  s.add(id);
  write(CLEARED_KEY, [...s]);
}

// 调试：一键解锁全部关卡（1–4 关）
export function unlockAllStages() {
  const s = loadCleared();
  s.add('stage1');
  s.add('stage2');
  s.add('stage3');
  write(CLEARED_KEY, [...s]);
  updateProfile((p) => { p.tutorialSeen = true; });
}

// 一统过几个不同的国
export function unifiedCount() {
  return [...loadCleared()].filter((id) => id.startsWith('unify:')).length;
}

// 闯关解锁：1 关常开 -> 通关 1 开 2 -> 通关 2 开 3 -> 通关 3（或旧版已有一统记录）开 4
export function isStageUnlocked(stageId, cleared = loadCleared()) {
  if (stageId === 'stage1') return true;
  if (stageId === 'stage2') return cleared.has('stage1') || cleared.has('tutorial') || unifiedCount() > 0;
  if (stageId === 'stage3') return cleared.has('stage2') || unifiedCount() > 0;
  if (stageId === 'stage4') return cleared.has('stage3') || unifiedCount() > 0;
  return false;
}

export function isStageCleared(stageId, cleared = loadCleared()) {
  if (stageId === 'stage4') return unifiedCount() > 0;
  return cleared.has(stageId);
}

export function clearedStageCount(cleared = loadCleared()) {
  return ['stage1', 'stage2', 'stage3', 'stage4'].filter((id) => isStageCleared(id, cleared)).length;
}

export function nextPlayableStage(cleared = loadCleared()) {
  for (const id of ['stage1', 'stage2', 'stage3', 'stage4']) {
    if (!isStageCleared(id, cleared)) return id;
  }
  return 'stage4';
}

// ---------- 最快通关用时 ----------

export function loadBestTimes() {
  return counts(read(BEST_KEY));
}

export function recordBestTime(stageId, seconds) {
  const best = loadBestTimes();
  const previous = best[stageId];
  const time = Math.floor(seconds);
  if (previous == null || time < previous) {
    best[stageId] = time;
    write(BEST_KEY, best);
  }
  return { previous, best: best[stageId], improved: previous != null && time < previous };
}

// ---------- 战役存档（占城、每 10 个游戏秒及切后台时保存） ----------

// 旧版只有一统战役，没有 stageId。地图和行军数据交给 World.restore 校验。
export function loadCampaign() {
  const c = read(CAMPAIGN_KEY, null);
  if (!c || !kingdom(c.player) || !isRecord(c.snap)) return null;
  const stageId = c.stageId ?? 'stage4';
  if (stageId !== 'stage4' && !(stageId === 'stage3' && c.player === stageById(stageId).level.player)) return null;
  if (c.defeated !== true) delete c.defeated;
  return { ...c, stageId, coins: isCount(c.coins) ? c.coins : 0 };
}

export function saveCampaign(player, snap, fallen = null, coins = 0, stageId = 'stage4') {
  return write(CAMPAIGN_KEY, { stageId, player, snap, fallen, coins, savedAt: Date.now() });
}

// 标记最后一份可继续的存档，保留败局之前的战场与存档时间。
export function markCampaignDefeated(stageId, player) {
  const campaign = loadCampaign();
  if (!campaign || campaign.stageId !== stageId || campaign.player !== player) return false;
  return write(CAMPAIGN_KEY, { ...campaign, defeated: true });
}

export function clearCampaign() {
  write(CAMPAIGN_KEY, null);
}

// ---------- 局外数据 ----------

const DEFAULT_PROFILE = {
  coins: 0,
  skins: ['plain'],
  flags: ['plain'],
  skin: 'plain',
  flag: 'plain',
  adProgress: {}, // 物品 id -> 已看广告次数
  vibrate: true,
  music: true,
  sound: true,
  tutorialSeen: false, // 首次启动直接进第 1 关，之后进首页
  tutorialReward: false,
  bigMapGuideSeen: false, // 第 3 关首次进入弹大地图操作引导
  lastKingdom: null, // 上次所用的国（首页形象位用它的颜色）
  games: 0, // 已结束的对局数（插屏门槛）
  lastInterstitial: 0,
};

function collection(ids, definition) {
  const known = Array.isArray(ids) ? ids.filter(id => definition(id).id === id) : [];
  return [...new Set(['plain', ...known])];
}

export function loadProfile() {
  const p = { ...DEFAULT_PROFILE, ...read(PROFILE_KEY) };
  for (const [key, fallback] of Object.entries(DEFAULT_PROFILE)) {
    if (typeof fallback === 'boolean' && typeof p[key] !== 'boolean') p[key] = fallback;
    if (typeof fallback === 'number' && !isCount(p[key])) p[key] = fallback;
  }
  if (!kingdom(p.lastKingdom)) p.lastKingdom = null;
  p.adProgress = counts(p.adProgress);
  p.skins = collection(p.skins, skinDef);
  p.flags = collection(p.flags, flagDef);
  // 一统奖励按通关记录解锁，已装备的奖励不一定在购买清单里。
  p.skin = skinDef(p.skin).id;
  p.flag = flagDef(p.flag).id;
  return p;
}

// 读出、修改、写回。fn 直接改传入的对象。返回修改后的 profile。
export function updateProfile(fn) {
  const p = loadProfile();
  fn(p);
  write(PROFILE_KEY, p);
  return p;
}

export function addCoins(n) {
  return updateProfile((p) => { p.coins = Math.max(0, p.coins + n); }).coins;
}

// 军令跟随本机自然日，独立于关卡存档。奖励与进度一起落盘，读档及结算翻倍不会重发。
function orderState(profile, now) {
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].join('-');
  const goal = 3, reward = 40;
  const count = profile.order?.day === day && isCount(profile.order.count) ? Math.min(goal, profile.order.count) : 0;
  return { day, count, goal, reward, done: count >= goal };
}

export function dailyOrder(now = new Date()) {
  return orderState(loadProfile(), now);
}

export function recordConquest(now = new Date()) {
  const profile = loadProfile();
  const order = orderState(profile, now);
  if (order.done) return null;
  order.count++;
  order.done = order.count === order.goal;
  profile.order = { day: order.day, count: order.count };
  if (order.done) profile.coins += order.reward;
  write(PROFILE_KEY, profile);
  return order;
}

// ---------- 广告统计（网页试玩版看哪个广告位被点得多） ----------

export function recordAd(placement, field) {
  const s = loadAdStats();
  const e = s[placement] || { shown: 0, rewarded: 0 };
  e[field] = (e[field] || 0) + 1;
  s[placement] = e;
  write(AD_STATS_KEY, s);
}

export function loadAdStats() {
  const stats = read(AD_STATS_KEY);
  for (const key of Object.keys(stats)) {
    stats[key] = { shown: 0, rewarded: 0, ...counts(stats[key]) };
  }
  return stats;
}
