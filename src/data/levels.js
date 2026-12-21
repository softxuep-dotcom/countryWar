import { historicalMap, MINOR_STATES, expandedMap, EXTRA_STATES } from './historicalMap.js';
// 关卡与地图数据。
// 闯关制：从 2 国打到 18 国，玩法和地图尺寸逐关递进。
// - 第 1 关 赵灭中山（2 国，8 城，一屏 720×1280）：教拖线出兵、攻城、灭都即胜
// - 第 2 关 三家分晋（3 国，12 城，一屏 720×1280）：教点城升级、三方混战
// - 第 3 关 中原逐鹿（5 国，20 城，1.5 倍大地图 1080×1460）：教火攻、大地图拖动缩放、灭国存档
// - 第 4 关 列国争霸（18 国，51 城，1440×1940）：七雄起步，逐渐开放诸侯

export const KINGDOMS = [
  { id: 'qin', name: '秦', color: 0x34495e, home: '陕西 · 甘肃', difficulty: '易', ai: { preset: 'normal', margin: 1.2 } },
  { id: 'chu', name: '楚', color: 0xc0392b, home: '湖北 · 湖南 · 安徽 · 江浙', difficulty: '易', ai: { preset: 'normal', margin: 1.2, useFire: true } },
  { id: 'yan', name: '燕', color: 0x16a085, home: '北京 · 天津 · 河北北部 · 辽宁', difficulty: '易', ai: { preset: 'normal', minAttack: 14 } },
  { id: 'zhao', name: '赵', color: 0xe67e22, home: '河北南部 · 山西', difficulty: '中', ai: { preset: 'normal' } },
  { id: 'qi', name: '齐', color: 0x2e86c1, home: '山东', difficulty: '中', ai: { preset: 'normal', econ: 0.7 } },
  { id: 'wei', name: '魏', color: 0x8e44ad, home: '河南北部 · 山西南部', difficulty: '难', ai: { preset: 'normal' } },
  { id: 'han', name: '韩', color: 0x27ae60, home: '河南中西部', difficulty: '中', ai: { preset: 'normal', minAttack: 12 } },
];

// 仅影响选国与玩家开局。AI 的势力顺序和强度独立于解锁进度。
const campaigns = [
  ['song', 1, '豫东 · 徐北', '难', '守商丘，取滕邹'],
  ['ba', 1, '重庆 · 川东', '难', '守鱼复，西取成都'],
  ['shu', 1, '四川西部', '易', '固葭萌，东出江州'],
  ['yue', 2, '浙江 · 苏南', '易', '守吴仓，夺故鄣关'],
  ['yiqu', 2, '陇东 · 陕北', '难', '据上郡，威胁咸阳'],
  ['lu', 2, '山东中南部', '难', '火攻临淄，抢占齐都'],
  ['zhongshan', 3, '河北中部', '极难', '火攻邯郸，八成兵突袭'],
  ['wey', 3, '豫北 · 鲁西', '极难', '火攻大梁，先破魏都'],
  ['zhou', 3, '河南西部', '极难', '火攻新郑，先破韩都'],
  ['zou', 4, '山东南部', '难', '火攻滕都，向南突围'],
  ['teng', 4, '山东南部', '中', '先取邹，再攻彭城'],
];
const rivals = [...MINOR_STATES, ...EXTRA_STATES];
export const OTHER_KINGDOMS = campaigns.map(([id, unlockAt, home, difficulty, strategy]) => ({
  ...rivals.find(k => k.id === id), unlockAt, home, difficulty, strategy,
}));
export const ALL_KINGDOMS = [...KINGDOMS, ...OTHER_KINGDOMS];
export const KINGDOM_GROUPS = [
  {title:'战国七雄',short:'七雄',nations:KINGDOMS},
  {title:'诸侯六国',short:'诸侯',nations:OTHER_KINGDOMS.filter(k=>k.unlockAt<=2)},
  {title:'孤城五国',short:'孤城',nations:OTHER_KINGDOMS.filter(k=>k.unlockAt>2)},
];

// 玩家都城额外的开局兵力，让小国也有一战之力
export const PLAYER_CAPITAL_BONUS = 8;

export function kingdom(id) {
  return ALL_KINGDOMS.find((k) => k.id === id);
}

// ---------- 第 1 关：赵灭中山（2 国 · 8 城 · 一屏） ----------

const STAGE1 = {
  id: 'stage1',
  stageId: 'stage1',
  chapter: '第1关',
  title: '赵灭中山',
  theme: 'warring',
  player: 'zhao',
  mapSize: { w: 720, h: 1280 },
  scrollable: false,
  features: { upgrade: false, fire: false, save: false, ads: false },
  startGold: 15,
  aiStartGold: 5,
  factions: [
    { id: 'zhao', name: '赵', color: 0xe67e22 },
    { id: 'zhongshan', name: '中山', color: 0x795548, ai: { preset: 'easy', playerBias: 0.35, firstDelay: 23 } },
  ],
  land: {
    sigma: 135,
    threshold: 0.4,
    noise: 0.3,
    anchors: [[60, 220], [60, 620], [60, 1020], [360, 1080], [660, 220], [660, 620], [660, 980]],
    rivers: [
      [[0,433],[88,440],[160,510],[244,483],[317,440],[399,505],[463,590],[548,640],[658,632],[720,684]],
    ],
  },
  cities: [
    { id: 'handan', name: '邯郸', x: 220, y: 880, type: 'capital', owner: 'zhao', troops: 28 },
    { id: 'jinyang', name: '晋阳', x: 140, y: 610, type: 'city', owner: 'zhao', troops: 12 },
    { id: 'jingxing', name: '井陉', x: 300, y: 610, type: 'pass', troops: 10 },
    { id: 'bairen', name: '柏人', x: 450, y: 740, type: 'city', troops: 8 },
    { id: 'anyang', name: '安阳', x: 500, y: 970, type: 'granary', troops: 8 },
    { id: 'dai', name: '代', x: 200, y: 370, type: 'city', troops: 8 },
    { id: 'quyang', name: '曲阳', x: 570, y: 540, type: 'city', owner: 'zhongshan', troops: 7 },
    { id: 'lingshou', name: '灵寿', x: 460, y: 330, type: 'capital', owner: 'zhongshan', troops: 20 },
  ],
  roads: [
    ['handan', 'jinyang'], ['handan', 'jingxing'], ['handan', 'bairen'], ['handan', 'anyang'],
    ['jinyang', 'jingxing'], ['jinyang', 'dai'], ['bairen', 'anyang'], ['bairen', 'quyang'],
    ['jingxing', 'lingshou'], ['dai', 'lingshou'], ['quyang', 'lingshou'],
  ],
  hints: [
    { kind: 'drag', path: ['handan','bairen'], text: '从橙色都城拖到亮圈，松手出兵' },
    { kind: 'link', path: ['jinyang','handan','bairen','quyang'], text: '一笔连过三座橙城，合攻曲阳' },
    { kind: 'goal', city:'lingshou', text: '攻下中山国都城灵寿，即可获胜' },
  ],
};

// ---------- 第 2 关：三家分晋（3 国 · 12 城 · 一屏） ----------

const STAGE2 = {
  id: 'stage2',
  stageId: 'stage2',
  chapter: '第2关',
  title: '三家分晋',
  theme: 'warring',
  player: 'zhao',
  mapSize: { w: 720, h: 1280 },
  scrollable: false,
  features: { upgrade: true, fire: false, save: false, ads: true },
  startGold: 30, // 开场即可体验第一次升级
  aiStartGold: 10,
  factions: [
    { id: 'zhao', name: '赵', color: 0xe67e22 },
    { id: 'wei', name: '魏', color: 0x8e44ad, ai: { preset: 'easy', firstDelay: 10 } },
    { id: 'han', name: '韩', color: 0x27ae60, ai: { preset: 'easy', playerBias: 0.5, firstDelay: 10 } },
  ],
  land: {
    sigma: 120,
    threshold: 0.42,
    noise: 0.35,
    anchors: [[0, 150], [0, 450], [0, 750], [0, 1050], [0, 1280], [200, 60], [480, 60], [720, 80], [720, 380],
      [180, 1250], [420, 1280], [680, 600, 90]],
    rivers: [
      [[0,593],[87,605],[140,665],[235,733],[314,721],[369,639],[397,559],[493,534],[548,475],[660,471],[720,415]],
    ],
  },
  cities: [
    { id: 'handan', name: '邯郸', x: 360, y: 300, type: 'capital', owner: 'zhao', troops: 28 },
    { id: 'jinyang', name: '晋阳', x: 170, y: 250, type: 'city', owner: 'zhao', troops: 12 },
    { id: 'zhongshan', name: '中山', x: 570, y: 240, type: 'granary', troops: 10 },
    { id: 'jingxing', name: '井陉', x: 150, y: 450, type: 'pass', troops: 14 },
    { id: 'anyang', name: '安阳', x: 420, y: 450, type: 'city', troops: 8 },
    { id: 'shangdang', name: '上党', x: 240, y: 620, type: 'city', troops: 10 },
    { id: 'puyang', name: '濮阳', x: 520, y: 620, type: 'granary', troops: 12 },
    { id: 'anyi', name: '安邑', x: 120, y: 780, type: 'city', owner: 'wei', troops: 10 },
    { id: 'daliang', name: '大梁', x: 270, y: 880, type: 'capital', owner: 'wei', troops: 16 },
    { id: 'yiyang', name: '宜阳', x: 620, y: 790, type: 'city', owner: 'han', troops: 10 },
    { id: 'xinzheng', name: '新郑', x: 520, y: 900, type: 'capital', owner: 'han', troops: 16 },
    { id: 'chen', name: '陈', x: 380, y: 1040, type: 'city', troops: 12 },
  ],
  roads: [
    ['handan', 'jinyang'], ['handan', 'zhongshan'], ['handan', 'anyang'],
    ['jinyang', 'jingxing'], ['jingxing', 'shangdang'], ['anyang', 'shangdang'], ['anyang', 'puyang'],
    ['shangdang', 'anyi'], ['shangdang', 'daliang'], ['puyang', 'yiyang'], ['puyang', 'xinzheng'],
    ['anyi', 'daliang'], ['daliang', 'chen'], ['chen', 'xinzheng'], ['xinzheng', 'yiyang'],
  ],
  hints: [
    { kind: 'tap', city: 'handan', text: '点一下自己的城：花金升级产兵和上限' },
    { kind: 'toast', text: '魏、韩交战时，趁虚攻打敌都' },
  ],
};

// 兼容旧引用
export const TUTORIAL = STAGE2;

// ---------- 第 3 关：中原逐鹿（5 国 · 20 城 · 1.5 倍大地图 1080×1460） ----------

const STAGE3 = {
  id: 'stage3',
  stageId: 'stage3',
  chapter: '第3关',
  title: '中原逐鹿',
  theme: 'warring',
  player: 'zhao',
  mapSize: { w: 1080, h: 1460 },
  scrollable: true,
  features: { upgrade: true, fire: true, save: true, ads: true },
  startGold: 35, // 新解锁的火攻可直接使用
  aiStartGold: 12,
  factions: [
    { id: 'zhao', name: '赵', color: 0xe67e22 },
    { id: 'yan', name: '燕', color: 0x16a085, ai: { preset: 'normal', minAttack: 14 } },
    { id: 'qi', name: '齐', color: 0x2e86c1, ai: { preset: 'normal', econ: 0.7 } },
    { id: 'wei', name: '魏', color: 0x8e44ad, ai: { preset: 'normal' } },
    { id: 'han', name: '韩', color: 0x27ae60, ai: { preset: 'normal', minAttack: 12 } },
  ],
  land: {
    sigma: 165,
    threshold: 0.4,
    noise: 0.34,
    anchors: [
      [0, 180], [0, 560], [0, 940], [0, 1320],
      [260, 100], [600, 100], [920, 140],
      [260, 1400], [640, 1380],
    ],
    rivers: [
      [[0,435],[115,460],[178,543],[128,652],[110,810],[205,898],[330,857],[416,761],[576,732],[631,624],[621,504],[722,465],[811,391],[1080,341]],
    ],
  },
  cities: [
    // 赵（西北）
    { id: 'handan', name: '邯郸', x: 350, y: 420, type: 'capital', owner: 'zhao', troops: 34 },
    { id: 'jinyang', name: '晋阳', x: 160, y: 310, type: 'city', owner: 'zhao', troops: 14 },
    { id: 'dai', name: '代', x: 360, y: 190, type: 'granary', owner: 'zhao', troops: 10 },
    // 燕（东北）
    { id: 'ji', name: '蓟', x: 740, y: 210, type: 'capital', owner: 'yan', troops: 28 },
    { id: 'yuyang', name: '渔阳', x: 940, y: 190, type: 'city', owner: 'yan', troops: 10 },
    { id: 'liaodong', name: '辽东', x: 940, y: 410, type: 'granary', owner: 'yan', troops: 10 },
    // 齐（正东）
    { id: 'linzi', name: '临淄', x: 860, y: 710, type: 'capital', owner: 'qi', troops: 28 },
    { id: 'jimo', name: '即墨', x: 950, y: 920, type: 'granary', owner: 'qi', troops: 12 },
    { id: 'gaotang', name: '高唐', x: 710, y: 580, type: 'city', owner: 'qi', troops: 10 },
    // 魏（中腹）
    { id: 'daliang', name: '大梁', x: 520, y: 920, type: 'capital', owner: 'wei', troops: 28 },
    { id: 'anyi', name: '安邑', x: 240, y: 780, type: 'city', owner: 'wei', troops: 12 },
    { id: 'ye', name: '邺', x: 460, y: 640, type: 'pass', owner: 'wei', troops: 12 },
    // 韩（西南）
    { id: 'xinzheng', name: '新郑', x: 380, y: 1220, type: 'capital', owner: 'han', troops: 28 },
    { id: 'yiyang', name: '宜阳', x: 160, y: 1120, type: 'city', owner: 'han', troops: 12 },
    { id: 'nanyang', name: '南阳', x: 220, y: 1340, type: 'granary', owner: 'han', troops: 10 },
    // 中立战略要地
    { id: 'shangdang', name: '上党', x: 190, y: 550, type: 'pass', troops: 14 },
    { id: 'zhongshan', name: '中山', x: 560, y: 370, type: 'city', troops: 10 },
    { id: 'puyang', name: '濮阳', x: 690, y: 860, type: 'granary', troops: 12 },
    { id: 'luoyi', name: '洛邑', x: 330, y: 990, type: 'granary', troops: 18 },
    { id: 'tao', name: '陶', x: 740, y: 1150, type: 'city', troops: 12 },
  ],
  roads: [
    ['handan', 'jinyang'], ['handan', 'dai'], ['handan', 'shangdang'], ['handan', 'zhongshan'], ['handan', 'ye'],
    ['jinyang', 'shangdang'], ['dai', 'ji'], ['zhongshan', 'ji'], ['zhongshan', 'gaotang'],
    ['ji', 'yuyang'], ['ji', 'liaodong'], ['yuyang', 'liaodong'], ['liaodong', 'gaotang'], ['liaodong', 'linzi'],
    ['gaotang', 'linzi'], ['gaotang', 'ye'], ['linzi', 'jimo'], ['linzi', 'puyang'], ['jimo', 'tao'],
    ['shangdang', 'anyi'], ['ye', 'anyi'], ['ye', 'daliang'], ['ye', 'puyang'],
    ['anyi', 'luoyi'], ['anyi', 'yiyang'], ['daliang', 'luoyi'], ['daliang', 'puyang'], ['daliang', 'xinzheng'], ['daliang', 'tao'],
    ['puyang', 'tao'], ['luoyi', 'xinzheng'], ['luoyi', 'yiyang'],
    ['yiyang', 'xinzheng'], ['yiyang', 'nanyang'], ['nanyang', 'xinzheng'], ['xinzheng', 'tao'],
  ],
  hints: [
    { kind: 'toast', text: '点火攻再选敌城，守军减半并停产 6 秒' },
  ],
};

// ---------- 第 4 关：列国争霸（7 国 · 34 城 · 2 倍大地图 1440×1940） ----------

const UNIFY_MAP = {
  mapSize: { w: 1440, h: 1940 },
  land: {
    sigma: 200,
    threshold: 0.4,
    noise: 0.34,
    anchors: [
      [0, 220], [0, 620], [0, 1020], [0, 1420], [0, 1820],
      [340, 110], [760, 110], [1140, 140],
      [300, 1860], [720, 1860], [1080, 1780],
    ],
  },
  cities: [
    // 秦（西，5 城）
    { id: 'xianyang', name: '咸阳', x: 230, y: 970, type: 'capital', owner: 'qin', troops: 30 },
    { id: 'longxi', name: '陇西', x: 140, y: 680, type: 'city', owner: 'qin', troops: 10 },
    { id: 'shangjun', name: '上郡', x: 350, y: 600, type: 'pass', owner: 'qin', troops: 12 },
    { id: 'hangu', name: '函谷', x: 450, y: 960, type: 'pass', owner: 'qin', troops: 16 },
    { id: 'hanzhong', name: '汉中', x: 240, y: 1320, type: 'granary', owner: 'qin', troops: 10 },

    // 赵（北，4 城）
    { id: 'handan', name: '邯郸', x: 750, y: 500, type: 'capital', owner: 'zhao', troops: 30 },
    { id: 'jinyang', name: '晋阳', x: 490, y: 400, type: 'city', owner: 'zhao', troops: 10 },
    { id: 'dai', name: '代', x: 780, y: 270, type: 'granary', owner: 'zhao', troops: 10 },
    { id: 'yunzhong', name: '云中', x: 490, y: 210, type: 'city', owner: 'zhao', troops: 10 },

    // 燕（东北，4 城）
    { id: 'ji', name: '蓟', x: 1090, y: 290, type: 'capital', owner: 'yan', troops: 30 },
    { id: 'yuyang', name: '渔阳', x: 1300, y: 220, type: 'city', owner: 'yan', troops: 10 },
    { id: 'liaodong', name: '辽东', x: 1300, y: 480, type: 'city', owner: 'yan', troops: 10 },
    { id: 'xiadu', name: '下都', x: 1020, y: 490, type: 'granary', owner: 'yan', troops: 10 },

    // 齐（东，4 城）
    { id: 'linzi', name: '临淄', x: 1180, y: 800, type: 'capital', owner: 'qi', troops: 30 },
    { id: 'jimo', name: '即墨', x: 1320, y: 1010, type: 'granary', owner: 'qi', troops: 12 },
    { id: 'gaotang', name: '高唐', x: 1000, y: 740, type: 'city', owner: 'qi', troops: 10 },
    { id: 'ju', name: '莒', x: 1180, y: 1150, type: 'pass', owner: 'qi', troops: 12 },

    // 魏（中北，3 城）
    { id: 'daliang', name: '大梁', x: 890, y: 960, type: 'capital', owner: 'wei', troops: 30 },
    { id: 'anyi', name: '安邑', x: 600, y: 790, type: 'city', owner: 'wei', troops: 10 },
    { id: 'ye', name: '邺', x: 780, y: 740, type: 'pass', owner: 'wei', troops: 12 },

    // 韩（中南，3 城）
    { id: 'xinzheng', name: '新郑', x: 760, y: 1220, type: 'capital', owner: 'han', troops: 30 },
    { id: 'yiyang', name: '宜阳', x: 520, y: 1170, type: 'city', owner: 'han', troops: 10 },
    { id: 'yangdi', name: '阳翟', x: 660, y: 1370, type: 'granary', owner: 'han', troops: 10 },

    // 楚（南，5 城）
    { id: 'ying', name: '郢', x: 620, y: 1690, type: 'capital', owner: 'chu', troops: 30 },
    { id: 'shouchun', name: '寿春', x: 1120, y: 1520, type: 'city', owner: 'chu', troops: 12 },
    { id: 'wan', name: '宛', x: 420, y: 1470, type: 'city', owner: 'chu', troops: 10 },
    { id: 'chen', name: '陈', x: 890, y: 1460, type: 'city', owner: 'chu', troops: 10 },
    { id: 'wu', name: '吴', x: 1260, y: 1740, type: 'granary', owner: 'chu', troops: 12 },

    // 中立城（6 城）
    { id: 'shangdang', name: '上党', x: 560, y: 580, type: 'pass', troops: 16 },
    { id: 'zhongshan', name: '中山', x: 920, y: 520, type: 'city', troops: 10 },
    { id: 'puyang', name: '濮阳', x: 1020, y: 1040, type: 'granary', troops: 12 },
    { id: 'luoyi', name: '洛邑', x: 640, y: 1000, type: 'granary', troops: 22 },
    { id: 'ba', name: '巴蜀', x: 180, y: 1660, type: 'granary', troops: 14 },
    { id: 'tao', name: '陶', x: 1040, y: 1280, type: 'city', troops: 10 },
  ],
  roads: [
    // 秦周边
    ['xianyang', 'longxi'], ['xianyang', 'shangjun'], ['xianyang', 'hangu'], ['xianyang', 'hanzhong'],
    ['longxi', 'shangjun'], ['shangjun', 'jinyang'], ['shangjun', 'shangdang'],
    ['hangu', 'anyi'], ['hangu', 'luoyi'], ['hangu', 'yiyang'],
    ['hanzhong', 'wan'], ['hanzhong', 'ba'], ['ba', 'wan'], ['ba', 'ying'],
    // 赵周边
    ['handan', 'jinyang'], ['handan', 'dai'], ['handan', 'shangdang'], ['handan', 'zhongshan'], ['handan', 'ye'],
    ['jinyang', 'yunzhong'], ['jinyang', 'shangdang'], ['yunzhong', 'dai'], ['dai', 'ji'],
    // 燕周边
    ['ji', 'yuyang'], ['ji', 'liaodong'], ['ji', 'xiadu'], ['yuyang', 'liaodong'],
    ['xiadu', 'zhongshan'], ['xiadu', 'liaodong'], ['xiadu', 'gaotang'], ['liaodong', 'linzi'],
    // 齐周边
    ['zhongshan', 'gaotang'], ['gaotang', 'linzi'], ['gaotang', 'ye'], ['gaotang', 'puyang'],
    ['linzi', 'jimo'], ['linzi', 'puyang'], ['linzi', 'ju'], ['jimo', 'ju'], ['ju', 'tao'], ['ju', 'shouchun'],
    // 魏周边
    ['ye', 'anyi'], ['ye', 'daliang'], ['anyi', 'shangdang'], ['anyi', 'luoyi'],
    ['daliang', 'luoyi'], ['daliang', 'puyang'], ['daliang', 'xinzheng'], ['daliang', 'tao'],
    ['puyang', 'tao'],
    // 韩周边
    ['xinzheng', 'luoyi'], ['xinzheng', 'yiyang'], ['xinzheng', 'yangdi'], ['xinzheng', 'chen'], ['xinzheng', 'tao'],
    ['yiyang', 'luoyi'], ['yiyang', 'wan'], ['yiyang', 'yangdi'], ['yangdi', 'wan'], ['yangdi', 'chen'],
    // 楚周边
    ['wan', 'ying'], ['chen', 'ying'], ['chen', 'shouchun'], ['chen', 'tao'],
    ['ying', 'shouchun'], ['shouchun', 'wu'], ['ying', 'wu'],
  ],
};

// 旧的 34 城和 36 城存档仍用当时的地图及国家顺序。
const ATLAS = historicalMap(UNIFY_MAP);
const EXPANDED = expandedMap(ATLAS);

export function buildUnifyLevel(playerId, legacy = false, originalAtlas = false) {
  const map = legacy ? UNIFY_MAP : originalAtlas ? ATLAS : EXPANDED;
  const available = legacy ? KINGDOMS : [...KINGDOMS, ...(originalAtlas ? MINOR_STATES : rivals)];
  const me = available.find(k => k.id === playerId);
  if (!me) throw new Error(`unknown kingdom ${playerId}`);
  const ordered = [me, ...available.filter(k => k.id !== playerId)];
  const loneCapital = map === EXPANDED && map.cities.filter(c => c.owner === playerId).length === 1;
  // 魏和被包围的单城势力开局可选升级或火攻，巴在东西夹击下补守军。
  let reserves = PLAYER_CAPITAL_BONUS, startGold = 25;
  if (loneCapital) {
    reserves += 10;
    startGold = playerId==='teng' ? 30 : 35;
  } else if (map === EXPANDED && playerId==='wei') {
    reserves += 6;
    startGold = 35;
  } else if (map === EXPANDED && playerId==='ba') {
    reserves += 10;
  }
  return {
    id: 'unify',
    stageId: 'stage4',
    chapter: `第4关 · ${me.name}`,
    title: '列国争霸',
    theme: 'warring',
    player: playerId,
    mapSize: map.mapSize,
    scrollable: true,
    features: { upgrade: true, fire: true, save: true, ads: true },
    startGold,
    aiStartGold: 15,
    factions: ordered.map((k) => ({ id: k.id, name: k.name, color: k.color, ai: k.id === playerId ? undefined : k.ai })),
    land: map.land,
    cities: map.cities.map((c) => (c.owner === playerId && c.type === 'capital'
      ? { ...c, troops: c.troops + reserves } : { ...c })),
    roads: map.roads,
    hints: [{ kind: 'toast', text: '攻下敌都即可灭国，点左上头像回防' }],
  };
}

// ---------- 闯关元数据（供 StageScene / MenuScene / 结算页使用） ----------

export const STAGES = [
  {
    id: 'stage1',
    num: 1,
    name: '赵灭中山',
    tag: '2国 · 一屏',
    mapDesc: '一屏地图，无需拖动',
    unlockHint: '初始解锁',
    newFeature: '拖线出兵 · 攻城 · 灭都即胜',
    nextUnlockDesc: '3 国混战 · 解锁「点城升级」',
    factions: STAGE1.factions,
    level: STAGE1,
  },
  {
    id: 'stage2',
    num: 2,
    name: '三家分晋',
    tag: '3国 · 一屏',
    mapDesc: '一屏地图，无需拖动',
    unlockHint: '通关第1关解锁',
    newFeature: '点城升级 · 三方混战',
    nextUnlockDesc: '5 国争雄 · 解锁「火攻」与「大地图」',
    factions: STAGE2.factions,
    level: STAGE2,
  },
  {
    id: 'stage3',
    num: 3,
    name: '中原逐鹿',
    tag: '5国 · 大地图',
    mapDesc: '1.5 倍大地图 · 可拖动缩放',
    unlockHint: '通关第2关解锁',
    newFeature: '火攻 · 空地拖动与双指缩放 · 灭国存档',
    nextUnlockDesc: '七雄任选 · 每用一国一统可得专属旗',
    factions: STAGE3.factions,
    level: STAGE3,
  },
  {
    id: 'stage4',
    num: 4,
    name: '列国争霸',
    tag: '18国 · 大地图',
    mapDesc: '2 倍大地图 · 51 座城池',
    unlockHint: '通关第3关解锁',
    newFeature: '从七雄起步 · 用不同国家一统解锁诸侯',
    nextUnlockDesc: '',
    factions: [...KINGDOMS, ...MINOR_STATES, ...EXTRA_STATES],
    level: null, // 选国后由 buildUnifyLevel 生成
  },
];

export function stageById(id) {
  return STAGES.find((s) => s.id === id) || STAGES[0];
}

export function buildStageLevel(stageId, playerId = 'zhao', legacy = false, originalAtlas = false) {
  if (stageId === 'stage4') return buildUnifyLevel(playerId || 'qin', legacy, originalAtlas);
  const s = stageById(stageId);
  const base = s.level;
  return {
    ...base,
    cities: base.cities.map((c) => ({ ...c })),
    roads: base.roads.map((r) => [...r]),
    factions: base.factions.map((f) => ({ ...f })),
  };
}
