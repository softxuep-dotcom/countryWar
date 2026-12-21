// 全局常量与数值。逻辑层（World/AI）只依赖本文件，不依赖 Phaser，便于 node 无头模拟。

export const W = 720;
export const H = 1280;
export const NEUTRAL = 'neutral';
export const FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';

// 地图可操作区域（上下是 HUD）
export const HUD_TOP = 150;
export const HUD_BOTTOM = 1120;

// 城池类型。prod=每秒产兵，cap=驻军上限（在途援军预占空位），def=守军系数（攻方每 def 个兵才抵 1 个守军），
// gold=每秒金币，bounty=攻下时一次性赏金，value=AI 估值。
export const CITY_TYPES = {
  capital: { prod: 1.0, cap: 60, def: 1.5, gold: 0.6, radius: 34, bounty: 40, value: 3.0 },
  city: { prod: 0.6, cap: 40, def: 1.0, gold: 0.25, radius: 28, bounty: 8, value: 1.2 },
  pass: { prod: 0.3, cap: 50, def: 1.6, defPerLevel: 0.1, gold: 0.1, radius: 28, bounty: 8, value: 1.0 },
  granary: { prod: 0.35, cap: 30, def: 1.0, gold: 0.8, goldPerLevel: 0.2, radius: 28, bounty: 12, value: 1.5 },
};

// 城池等级倍率（下标 = 等级）
export const LEVEL_MULT = [null, { prod: 1, cap: 1 }, { prod: 1.5, cap: 1.5 }, { prod: 2.1, cap: 2 }];
export const MAX_LEVEL = 3;
export const UPGRADE_COST = [0, 0, 30, 60]; // 升到第 i 级的花费

export const ARMY_SPEED = 80; // 像素/秒
export const SEA_SPEED_MULT = 0.55; // 海路减速（目前地图没用到海路）
export const FALLEN_TROOP_MULT = 0.5; // 灭国后残城兵力保留比例

// 每局先派半数，玩家可主动切换为集中兵力突击。
export const SEND_RATIO = 0.5;
export const ASSAULT_RATIO = 0.8;

// 计策只留一个大招：火攻（对应原作核弹的爽点）
export const SKILLS = {
  fire: { cost: 35, cooldown: 18, burn: 6, ratio: 0.5 }, // 烧掉目标一半兵力，6 秒不产兵
};

export const VERSION = '0.4.0';

// 局外货币“刀币”（v0.4 闯关制）
export const COINS = {
  perKill: 20, // 每灭一国
  unify: 100, // 列国争霸一统额外奖励
  stageFirst: 100, // 第 1–3 关首次通关奖励
  tutorialFirst: 100,
};

// 广告位（见 docs/screens.md）
export const ADS = {
  startBonus: 15, // ② 开局加兵：都城多带的兵
  reviveTroops: 25, // ① 援军复活：收复都城后的守军
  reviveProtection: 12, // 援军收复的城池免受攻城和火攻（游戏内秒）
  retryProtection: 6, // 战败后从存档再战，仅保护都城
  adsToUnlock: 3, // ⑥ 看几次广告解锁一件
  interstitialGapMs: 300000, // ④ 两次插屏至少间隔 5 分钟
  interstitialMinGames: 3, // ④ 前三局不放插屏
};
