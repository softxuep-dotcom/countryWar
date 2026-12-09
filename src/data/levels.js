// 地图数据。坐标是 720x1280 设计分辨率，地图区约 y 160–1100。
// 地理只取大意（用户要求不必精确）：竖屏里把战国版图压成上下走向。
// land.anchors 是额外的陆地锚点 [x, y, sigma?]，和城池一起生成有机的海岸线。
//
// 结构（2026-12-09 做减法后）：
// - TUTORIAL：新手教学“三家分晋”，固定玩赵。
// - 主线“一统天下”：一张七国地图，玩家选老家对应的国，其余六国由 AI 控制；灭完六国即一统。
//   用 buildUnifyLevel(国 id) 生成具体关卡。

export const TUTORIAL = {
  id: 'tutorial',
  chapter: '教学',
  title: '三家分晋',
  theme: 'warring',
  player: 'zhao',
  startGold: 20,
  aiStartGold: 10,
  factions: [
    { id: 'zhao', name: '赵', color: 0xe67e22 },
    { id: 'wei', name: '魏', color: 0x8e44ad, ai: { preset: 'easy' } },
    { id: 'han', name: '韩', color: 0x27ae60, ai: { preset: 'easy', playerBias: 0.5 } },
  ],
  land: {
    sigma: 120,
    threshold: 0.42,
    noise: 0.35,
    anchors: [[0, 150], [0, 450], [0, 750], [0, 1050], [0, 1280], [200, 60], [480, 60], [720, 80], [720, 380],
      [180, 1250], [420, 1280], [680, 600, 90]],
  },
  cities: [
    { id: 'handan', name: '邯郸', x: 360, y: 300, type: 'capital', owner: 'zhao', troops: 20 },
    { id: 'jinyang', name: '晋阳', x: 170, y: 250, type: 'city', owner: 'zhao', troops: 10 },
    { id: 'zhongshan', name: '中山', x: 570, y: 240, type: 'granary', troops: 10 },
    { id: 'jingxing', name: '井陉', x: 150, y: 450, type: 'pass', troops: 14 },
    { id: 'anyang', name: '安阳', x: 420, y: 450, type: 'city', troops: 8 },
    { id: 'shangdang', name: '上党', x: 240, y: 620, type: 'city', troops: 10 },
    { id: 'puyang', name: '濮阳', x: 520, y: 620, type: 'granary', troops: 12 },
    { id: 'anyi', name: '安邑', x: 120, y: 780, type: 'city', owner: 'wei', troops: 10 },
    { id: 'daliang', name: '大梁', x: 270, y: 880, type: 'capital', owner: 'wei', troops: 15 },
    { id: 'yiyang', name: '宜阳', x: 620, y: 790, type: 'city', owner: 'han', troops: 10 },
    { id: 'xinzheng', name: '新郑', x: 520, y: 900, type: 'capital', owner: 'han', troops: 15 },
    { id: 'chen', name: '陈', x: 380, y: 1040, type: 'city', troops: 12 },
  ],
  roads: [
    ['handan', 'jinyang'], ['handan', 'zhongshan'], ['handan', 'anyang'],
    ['jinyang', 'jingxing'], ['jingxing', 'shangdang'], ['anyang', 'shangdang'], ['anyang', 'puyang'],
    ['shangdang', 'anyi'], ['shangdang', 'daliang'], ['puyang', 'yiyang'], ['puyang', 'xinzheng'],
    ['anyi', 'daliang'], ['daliang', 'chen'], ['chen', 'xinzheng'], ['xinzheng', 'yiyang'],
  ],
  hints: [
    { kind: 'drag', from: 'handan', to: 'anyang', text: '按住你的城，拖到相邻的城出兵' },
    { kind: 'tap', city: 'handan', text: '点一下自己的城：花金升级产兵和上限' },
    { kind: 'toast', text: '攻下敌国都城即可灭国。守住你的邯郸！' },
  ],
};

// 七国。home 是大致对应的今天省份，给玩家“选老家”用。
// difficulty 按 npm run sim 校准（2026-12-09，玩家位由普通 AI 代打的胜率：秦楚燕约 25–30%，赵约 23%，齐约 11%，魏约 7%，韩约 1%）。
// ai 是该国由电脑控制时的性格。
export const KINGDOMS = [
  { id: 'qin', name: '秦', color: 0x34495e, home: '陕西 · 甘肃', difficulty: '易', ai: { preset: 'normal', margin: 1.2 } },
  { id: 'chu', name: '楚', color: 0xc0392b, home: '湖北 · 湖南 · 安徽 · 江浙', difficulty: '易', ai: { preset: 'normal', margin: 1.2, useFire: true } },
  { id: 'yan', name: '燕', color: 0x16a085, home: '北京 · 天津 · 河北北部 · 辽宁', difficulty: '易', ai: { preset: 'normal', minAttack: 14 } },
  { id: 'zhao', name: '赵', color: 0xe67e22, home: '河北南部 · 山西', difficulty: '中', ai: { preset: 'normal' } },
  { id: 'qi', name: '齐', color: 0x2e86c1, home: '山东', difficulty: '难', ai: { preset: 'normal', econ: 0.7 } },
  { id: 'wei', name: '魏', color: 0x8e44ad, home: '河南北部 · 山西南部', difficulty: '难', ai: { preset: 'normal' } },
  { id: 'han', name: '韩', color: 0x27ae60, home: '河南中西部', difficulty: '极难', ai: { preset: 'normal', minAttack: 12 } },
];

// 玩家都城额外的开局兵力，让小国也有一战之力
export const PLAYER_CAPITAL_BONUS = 8;

const UNIFY_MAP = {
  land: {
    sigma: 120,
    threshold: 0.42,
    noise: 0.35,
    anchors: [[0, 150], [0, 450], [0, 750], [0, 1050], [0, 1280], [200, 80], [420, 70], [620, 90],
      [150, 1230], [350, 1230], [540, 1150, 100]],
  },
  cities: [
    { id: 'xianyang', name: '咸阳', x: 110, y: 640, type: 'capital', owner: 'qin', troops: 30 },
    { id: 'longxi', name: '陇西', x: 90, y: 440, type: 'city', owner: 'qin', troops: 10 },
    { id: 'hangu', name: '函谷', x: 220, y: 620, type: 'pass', owner: 'qin', troops: 16 },
    { id: 'hanzhong', name: '汉中', x: 120, y: 850, type: 'granary', owner: 'qin', troops: 10 },

    { id: 'handan', name: '邯郸', x: 390, y: 330, type: 'capital', owner: 'zhao', troops: 30 },
    { id: 'jinyang', name: '晋阳', x: 250, y: 260, type: 'city', owner: 'zhao', troops: 10 },
    { id: 'dai', name: '代', x: 425, y: 205, type: 'granary', owner: 'zhao', troops: 8 },

    { id: 'ji', name: '蓟', x: 590, y: 200, type: 'capital', owner: 'yan', troops: 30 },
    { id: 'liaodong', name: '辽东', x: 660, y: 330, type: 'city', owner: 'yan', troops: 10 },

    { id: 'linzi', name: '临淄', x: 610, y: 520, type: 'capital', owner: 'qi', troops: 30 },
    { id: 'jimo', name: '即墨', x: 650, y: 660, type: 'granary', owner: 'qi', troops: 10 },

    { id: 'daliang', name: '大梁', x: 450, y: 600, type: 'capital', owner: 'wei', troops: 30 },
    { id: 'anyi', name: '安邑', x: 310, y: 500, type: 'city', owner: 'wei', troops: 10 },

    { id: 'xinzheng', name: '新郑', x: 380, y: 770, type: 'capital', owner: 'han', troops: 30 },
    { id: 'yiyang', name: '宜阳', x: 250, y: 760, type: 'city', owner: 'han', troops: 10 },

    { id: 'ying', name: '郢', x: 330, y: 1040, type: 'capital', owner: 'chu', troops: 30 },
    { id: 'shouchun', name: '寿春', x: 570, y: 960, type: 'city', owner: 'chu', troops: 12 },
    { id: 'wan', name: '宛', x: 200, y: 930, type: 'city', owner: 'chu', troops: 10 },
    { id: 'chen', name: '陈', x: 440, y: 900, type: 'city', owner: 'chu', troops: 10 },

    { id: 'shangdang', name: '上党', x: 300, y: 390, type: 'pass', troops: 16 },
    { id: 'zhongshan', name: '中山', x: 520, y: 330, type: 'city', troops: 10 },
    { id: 'puyang', name: '濮阳', x: 530, y: 700, type: 'granary', troops: 12 },
    { id: 'luoyi', name: '洛邑', x: 320, y: 640, type: 'granary', troops: 24 },
    { id: 'ba', name: '巴蜀', x: 80, y: 1040, type: 'granary', troops: 14 },
    { id: 'tao', name: '陶', x: 560, y: 810, type: 'city', troops: 10 },
  ],
  roads: [
    ['xianyang', 'longxi'], ['xianyang', 'hangu'], ['xianyang', 'hanzhong'], ['longxi', 'shangdang'],
    ['hangu', 'anyi'], ['hangu', 'luoyi'], ['hangu', 'yiyang'], ['hanzhong', 'wan'], ['hanzhong', 'ba'], ['ba', 'wan'],
    ['handan', 'jinyang'], ['handan', 'dai'], ['handan', 'shangdang'], ['jinyang', 'shangdang'], ['handan', 'zhongshan'],
    ['dai', 'ji'], ['ji', 'zhongshan'], ['ji', 'liaodong'], ['liaodong', 'linzi'], ['zhongshan', 'linzi'],
    ['linzi', 'jimo'], ['linzi', 'puyang'], ['jimo', 'puyang'], ['jimo', 'tao'],
    ['daliang', 'anyi'], ['anyi', 'shangdang'], ['daliang', 'luoyi'], ['daliang', 'puyang'], ['anyi', 'luoyi'],
    ['xinzheng', 'yiyang'], ['xinzheng', 'luoyi'], ['xinzheng', 'tao'], ['xinzheng', 'chen'], ['yiyang', 'wan'],
    ['chen', 'ying'], ['chen', 'shouchun'], ['chen', 'tao'], ['ying', 'wan'], ['ying', 'shouchun'], ['shouchun', 'tao'],
  ],
};

export function kingdom(id) {
  return KINGDOMS.find((k) => k.id === id);
}

// 生成“一统天下”关卡：playerId 由玩家控制，其余六国按各自性格由 AI 控制。
export function buildUnifyLevel(playerId) {
  const me = kingdom(playerId);
  if (!me) throw new Error(`unknown kingdom ${playerId}`);
  const ordered = [me, ...KINGDOMS.filter((k) => k.id !== playerId)];
  return {
    id: 'unify',
    chapter: me.name,
    title: '一统天下',
    theme: 'warring',
    player: playerId,
    startGold: 25,
    aiStartGold: 15,
    factions: ordered.map((k) => ({ id: k.id, name: k.name, color: k.color, ai: k.id === playerId ? undefined : k.ai })),
    land: UNIFY_MAP.land,
    cities: UNIFY_MAP.cities.map((c) => (c.owner === playerId && c.type === 'capital'
      ? { ...c, troops: c.troops + PLAYER_CAPITAL_BONUS } : { ...c })),
    roads: UNIFY_MAP.roads,
    hints: [{ kind: 'toast', text: `攻下敌国都城即可灭国。灭掉六国，一统天下！` }],
  };
}
