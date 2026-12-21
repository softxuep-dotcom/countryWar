// 府库里的皮肤和国旗。只改外观，不影响数值；只用在玩家自己的城和部队上。
// 解锁方式。广告装扮同时提供 coinPrice 刀币购买选项。
// - price：花刀币买
// - ads：看几次激励视频（进度存档）
// - unify：一统过几个不同的国
// - kingdom：用该国一统天下（列国专属旗）

// frame 对应 regalia 图集。保留原存档 ID，脸部按所属国家着色。
export const SKINS = [
  { id: 'plain', name: '诸侯', price: 0 },
  { id: 'bronze', name: '青铜战将', price: 200, frame: 0 },
  { id: 'jade', name: '碧玉莲华', price: 200, frame: 1 },
  { id: 'lacquer', name: '赤翎先锋', price: 300, frame: 2 },
  { id: 'pottery', name: '大秦锐士', ads: 3, coinPrice: 350, frame: 3 },
  { id: 'mirror', name: '月宫玉兔', price: 400, frame: 4 },
  { id: 'goldcake', name: '招财进宝', price: 500, frame: 5 },
  { id: 'silk', name: '凤舞九天', price: 600, frame: 6 },
  { id: 'tally', name: '虎符神将', unify: 3, frame: 7 },
];

// 国旗 = 旗形 + 纹样。旗色就是本国颜色，旗上写本国国名。
// shape：square 方旗 / swallow 燕尾 / fang 牙旗（下沿锯齿）/ long 长幡
export const FLAGS = [
  { id: 'plain', name: '素旗', price: 0, shape: 'square' },
  { id: 'cloud', name: '云纹旗', price: 100, shape: 'square', pattern: 'cloud' },
  { id: 'thunder', name: '雷纹旗', price: 150, shape: 'square', pattern: 'thunder' },
  { id: 'swallow', name: '燕尾旗', price: 200, shape: 'swallow' },
  { id: 'fang', name: '牙旗', ads: 3, coinPrice: 250, shape: 'fang' },
  { id: 'long', name: '长幡', price: 300, shape: 'long', pattern: 'cloud' },
  // 列国专属旗按一统记录解锁。
  { id: 'k_qin', name: '秦·玄鸟旗', kingdom: 'qin', shape: 'swallow', pattern: 'bird', trim: true },
  { id: 'k_chu', name: '楚·凤旗', kingdom: 'chu', shape: 'long', pattern: 'phoenix', trim: true },
  { id: 'k_yan', name: '燕·金台旗', kingdom: 'yan', shape: 'square', pattern: 'terrace', trim: true },
  { id: 'k_zhao', name: '赵·骑射旗', kingdom: 'zhao', shape: 'swallow', pattern: 'arrow', trim: true },
  { id: 'k_qi', name: '齐·稷下旗', kingdom: 'qi', shape: 'square', pattern: 'scroll', trim: true },
  { id: 'k_wei', name: '魏·武卒旗', kingdom: 'wei', shape: 'fang', pattern: 'shield', trim: true },
  { id: 'k_han', name: '韩·劲弩旗', kingdom: 'han', shape: 'fang', pattern: 'bow', trim: true },
  { id: 'k_song', name: '宋·朝阳旗', kingdom: 'song', shape: 'square', pattern: 'sun', trim: true },
  { id: 'k_ba', name: '巴·虎牙旗', kingdom: 'ba', shape: 'fang', pattern: 'fangs', trim: true },
  { id: 'k_shu', name: '蜀·芙蓉旗', kingdom: 'shu', shape: 'long', pattern: 'lotus', trim: true },
  { id: 'k_yue', name: '越·沧浪旗', kingdom: 'yue', shape: 'swallow', pattern: 'wave', trim: true },
  { id: 'k_yiqu', name: '义渠·角旗', kingdom: 'yiqu', shape: 'square', pattern: 'horns', trim: true },
  { id: 'k_lu', name: '鲁·竹简旗', kingdom: 'lu', shape: 'fang', pattern: 'bamboo', trim: true },
  { id: 'k_zhongshan', name: '中山·岳旗', kingdom: 'zhongshan', shape: 'long', pattern: 'peaks', trim: true },
  { id: 'k_wey', name: '卫·飞羽旗', kingdom: 'wey', shape: 'swallow', pattern: 'wings', trim: true },
  { id: 'k_zhou', name: '周·金鼎旗', kingdom: 'zhou', shape: 'long', pattern: 'tripod', trim: true },
  { id: 'k_zou', name: '邹·桂枝旗', kingdom: 'zou', shape: 'square', pattern: 'laurel', trim: true },
  { id: 'k_teng', name: '滕·流云旗', kingdom: 'teng', shape: 'long', pattern: 'torrent', trim: true },
];

export const skinDef = (id) => SKINS.find((s) => s.id === id) || SKINS[0];
export const flagDef = (id) => FLAGS.find((f) => f.id === id) || FLAGS[0];
export const exclusiveFlagOf = (kingdomId) => FLAGS.find((f) => f.kingdom === kingdomId) || null;

// 解锁条件的文字（未拥有时显示在格子里）
export function lockText(item, ctx) {
  if (item.price) return `${item.price} 刀币`;
  if (item.ads) return `看广告 ${ctx.adProgress[item.id] || 0}/${item.ads}`;
  if (item.unify) return `一统 ${Math.min(ctx.unified, item.unify)}/${item.unify} 国`;
  if (item.kingdom) return '用该国一统';
  return '';
}

// 是否已拥有。专属旗和“一统 N 国”的皮肤按通关记录算，不用单独存。
export function owns(kind, item, ctx) {
  const list = kind === 'skin' ? ctx.skins : ctx.flags;
  if (list.includes(item.id)) return true;
  if (item.unify) return ctx.unified >= item.unify;
  if (item.kingdom) return ctx.cleared.has(`unify:${item.kingdom}`);
  return false;
}
