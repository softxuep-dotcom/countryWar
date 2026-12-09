// 本地存档：教学/各国一统是否完成，以及“一统天下”主线的进度（每灭一国存一次）。

const CLEARED_KEY = 'lieguo.cleared.v1';
const CAMPAIGN_KEY = 'lieguo.unify.v1';

function read(key, fallback) {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    if (value === null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, JSON.stringify(value));
  } catch {
    // 存储不可用时不影响游戏
  }
}

export function loadCleared() {
  return new Set(read(CLEARED_KEY, []));
}

export function markCleared(id) {
  const s = loadCleared();
  s.add(id);
  write(CLEARED_KEY, [...s]);
}

// 主线存档：{ player, snap, fallen }，fallen 是最近一次被玩家灭掉的国 id（开局存档为 null）
export function loadCampaign() {
  const c = read(CAMPAIGN_KEY, null);
  return c && c.player && c.snap ? c : null;
}

export function saveCampaign(player, snap, fallen = null) {
  write(CAMPAIGN_KEY, { player, snap, fallen, savedAt: Date.now() });
}

export function clearCampaign() {
  write(CAMPAIGN_KEY, null);
}
