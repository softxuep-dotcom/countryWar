export const MINOR_STATES = [
  { id: 'song', name: '宋', color: 0xb06848 },
  { id: 'zhongshan', name: '中山', color: 0x967347 },
  { id: 'zhou', name: '周', color: 0xba9437 },
  { id: 'lu', name: '鲁', color: 0xaf5785 },
].map(f => ({ ...f, ai: { preset: 'normal' } }));

// 北向上的七雄战区。控制点是游戏地图坐标，海岸由辽西经渤海湾绕山东半岛。
export const coast = [[0,0],[1440,0],[1440,233],[1380,273],[1324,341],[1295,358],[1312,310],[1340,252],[1322,209],[1256,221],[1193,268],[1120,291],[1081,321],[1056,378],[1074,427],[1110,452],[1162,456],[1184,486],[1233,491],[1278,460],[1304,471],[1338,454],[1360,467],[1404,457],[1382,486],[1349,510],[1327,550],[1294,571],[1262,617],[1235,661],[1251,743],[1283,798],[1311,892],[1324,975],[1379,1042],[1356,1101],[1402,1141],[1440,1200],[1440,1940],[0,1940]];
export const rivers = [
  [[0,390],[190,415],[270,365],[310,241],[400,198],[484,235],[471,460],[452,665],[489,871],[607,899],[718,908],[795,854],[863,790],[922,687],[997,598],[1060,466],[1104,449]],
  [[0,1520],[173,1528],[250,1634],[360,1595],[471,1418],[580,1386],[676,1424],[737,1493],[835,1514],[914,1432],[1047,1458],[1158,1373],[1253,1318],[1335,1210],[1439,1182]],
];
const positions = {
  longxi:[82,890], xianyang:[305,909], shangjun:[367,499], hangu:[489,928], hanzhong:[247,1190],
  handan:[805,622], jinyang:[626,470], dai:[755,231], yunzhong:[519,156],
  ji:[983,235], yuyang:[1065,158], liaodong:[1390,143], xiadu:[905,332],
  linzi:[1128,614], jimo:[1262,543], gaotang:[981,558], ju:[1172,756],
  daliang:[864,901], anyi:[538,799], ye:[807,715], xinzheng:[760,998],
  yiyang:[584,993], yangdi:[694,1073], ying:[589,1360], shouchun:[1059,1156],
  wan:[546,1133], chen:[887,1071], wu:[1291,1321], shangdang:[669,661],
  zhongshan:[830,443], puyang:[925,775], luoyi:[654,917], ba:[144,1515], tao:[983,875],
};
export function historicalMap(base) {
  const cities = base.cities.map(c => {
    const [x,y] = positions[c.id];
    return { ...c, x, y };
  });
  Object.assign(cities.find(c => c.id === 'zhongshan'), { name:'灵寿', owner:'zhongshan', type:'capital', troops:24 });
  Object.assign(cities.find(c => c.id === 'luoyi'), { name:'洛邑', owner:'zhou', type:'capital', troops:24 });
  Object.assign(cities.find(c => c.id === 'ba'), { name:'成都', owner:'qin' });
  cities.push(
    { id:'shangqiu', name:'商丘', x:993,y:988,type:'capital',owner:'song',troops:26 },
    { id:'qufu', name:'曲阜', x:1065,y:804,type:'capital',owner:'lu',troops:26 },
  );
  const roads = base.roads.filter(([a,b]) => !(a === 'liaodong' || b === 'liaodong') || a === 'yuyang');
  roads.push(['qufu','ju'],['qufu','linzi'],['qufu','tao'],['qufu','shangqiu'],
    ['shangqiu','tao'],['shangqiu','daliang'],['shangqiu','chen'],['shangqiu','shouchun']);
  return { ...base, cities, roads, land:{ ...base.land, coast, rivers } };
}


export const EXTRA_STATES = [
  // 越背靠海岸，吴仓收入稳定。放慢 AI 升城频率，玩家仍可自由升级。
  { id: 'yue', name: '越', color: 0x119b95, ai: { econ: 0.22 } },
  { id: 'ba', name: '巴', color: 0x995ccc },
  { id: 'shu', name: '蜀', color: 0x458ac5 },
  { id: 'wey', name: '卫', color: 0xe65663 },
  { id: 'zou', name: '邹', color: 0x448c76 },
  { id: 'teng', name: '滕', color: 0x6564bd },
  { id: 'yiqu', name: '义渠', color: 0xd87195 },
].map(f => ({ ...f, ai: { preset: 'normal', ...f.ai } }));

// 群雄剧本。旧图的 ba 是成都，给新剧本的成都单独命名。
export function expandedMap(base) {
  const cities = base.cities.map(c => ({ ...c }));
  const byId = Object.fromEntries(cities.map(c => [c.id, c]));
  Object.assign(byId.ba, { id: 'chengdu', owner: 'shu', type: 'capital', troops: 30 });
  Object.assign(byId.puyang, { owner: 'wey', type: 'capital', troops: 25 });
  Object.assign(byId.qufu, { x: 1063, y: 723 });
  Object.assign(byId.ju, { x: 1205, y: 717 });
  byId.wu.owner = 'yue';
  // 越保留吴仓，楚据故鄣关，宋在彭城设防。开局先争江东，避免越独占东南三城。
  // 旧档按城池下标保存行军路线，保留原顺序和路网。
  const additions = [
    ['kuaiji', '会稽', 1300, 1480, 'yue', 'capital', 22],
    ['guzhang', '故鄣', 1150, 1370, 'chu', 'pass'],
    ['jiangzhou', '江州', 345, 1550, 'ba', 'capital'],
    ['yufu', '鱼复', 425, 1360, 'ba', 'pass'],
    ['langzhong', '阆中', 280, 1350, 'ba', 'city'],
    ['jiameng', '葭萌', 120, 1325, 'shu', 'pass'],
    ['linqiong', '临邛', 87, 1660, 'shu', 'granary'],
    ['zou', '邹', 1107, 839, 'zou', 'capital'],
    ['teng', '滕', 1132, 967, 'teng', 'capital'],
    ['yiqu', '义渠', 225, 655, 'yiqu', 'capital'],
    ['yuzhi', '郁郅', 157, 493, 'yiqu', 'city'],
    ['pengcheng', '彭城', 1194, 1069, 'song', 'city', 16],
    ['jiangling', '江陵', 610, 1507, 'chu', 'granary'],
    ['changsha', '长沙', 702, 1716, 'chu', 'city'],
    ['yuzhang', '豫章', 976, 1577, 'chu', 'city'],
  ];
  for (const [id, name, x, y, owner, type, troops = type === 'capital' ? 26 : 12] of additions) {
    cities.push({ id, name, x, y, owner, type, troops });
  }
  const removed = new Set(['longxi-shangjun','ba-wan','ba-ying','hanzhong-ba','ying-wu','ju-shouchun','qufu-shangqiu','ju-tao']);
  const roads = base.roads.filter(pair => !removed.has(pair.join('-')));
  roads.push(
    ['longxi','yiqu'], ['yiqu','xianyang'], ['yiqu','yuzhi'], ['yuzhi','shangjun'], ['yiqu','shangjun'],
    ['hanzhong','jiameng'], ['jiameng','chengdu'], ['jiameng','langzhong'], ['chengdu','linqiong'],
    ['chengdu','jiangzhou'], ['linqiong','jiangzhou'], ['langzhong','chengdu'], ['langzhong','hanzhong'],
    ['langzhong','jiangzhou'], ['langzhong','yufu'], ['jiangzhou','yufu'], ['yufu','ying'], ['yufu','wan'],
    ['jiangzhou','jiangling'], ['ying','jiangling'], ['jiangling','changsha'], ['changsha','yuzhang'],
    ['jiangling','yuzhang'], ['yuzhang','shouchun'], ['yuzhang','kuaiji'], ['yuzhang','guzhang'],
    ['wu','kuaiji'], ['guzhang','kuaiji'], ['guzhang','wu'], ['guzhang','shouchun'],
    ['qufu','zou'], ['zou','ju'], ['zou','tao'], ['zou','teng'], ['teng','shangqiu'], ['teng','ju'],
    ['teng','pengcheng'], ['pengcheng','shangqiu'], ['pengcheng','shouchun'], ['pengcheng','wu'],
  );
  return { ...base, cities, roads };
}
