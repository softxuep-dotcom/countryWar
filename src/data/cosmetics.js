// 府库里的皮肤和国旗。只改外观，不影响数值；只用在玩家自己的城和部队上。
// 解锁方式（四选一）：
// - price：花刀币买
// - ads：看几次激励视频（进度存档）
// - unify：一统过几个不同的国
// - kingdom：用该国一统天下（七国专属旗）

// 皮肤 = 城池球的边框和纹饰。球的底色始终是本国颜色，兵力数字必须清楚。
export const SKINS = [
  { id: 'plain', name: '素球', price: 0 },
  { id: 'bronze', name: '青铜', price: 200 },
  { id: 'jade', name: '玉璧', price: 200 },
  { id: 'lacquer', name: '漆器', price: 300 },
  { id: 'pottery', name: '陶俑', ads: 3 },
  { id: 'mirror', name: '铜镜', price: 400 },
  { id: 'goldcake', name: '金饼', price: 500 },
  { id: 'silk', name: '帛画', price: 600 },
  { id: 'tally', name: '虎符', unify: 3 },
];

// 国旗 = 旗形 + 纹样。旗色就是本国颜色，旗上写本国国名。
// shape：square 方旗 / swallow 燕尾 / fang 牙旗（下沿锯齿）/ long 长幡
export const FLAGS = [
  { id: 'plain', name: '素旗', price: 0, shape: 'square' },
  { id: 'cloud', name: '云纹旗', price: 100, shape: 'square', pattern: 'cloud' },
  { id: 'thunder', name: '雷纹旗', price: 150, shape: 'square', pattern: 'thunder' },
  { id: 'swallow', name: '燕尾旗', price: 200, shape: 'swallow' },
  { id: 'fang', name: '牙旗', ads: 3, shape: 'fang' },
  { id: 'long', name: '长幡', price: 300, shape: 'long', pattern: 'cloud' },
  // 七国专属：金边 + 专属纹样。图案是程序画的占位，美术定稿后替换。
  { id: 'k_qin', name: '秦·玄鸟旗', kingdom: 'qin', shape: 'swallow', pattern: 'bird', trim: true },
  { id: 'k_chu', name: '楚·凤旗', kingdom: 'chu', shape: 'long', pattern: 'phoenix', trim: true },
  { id: 'k_yan', name: '燕·金台旗', kingdom: 'yan', shape: 'square', pattern: 'terrace', trim: true },
  { id: 'k_zhao', name: '赵·骑射旗', kingdom: 'zhao', shape: 'swallow', pattern: 'arrow', trim: true },
  { id: 'k_qi', name: '齐·稷下旗', kingdom: 'qi', shape: 'square', pattern: 'scroll', trim: true },
  { id: 'k_wei', name: '魏·武卒旗', kingdom: 'wei', shape: 'fang', pattern: 'shield', trim: true },
  { id: 'k_han', name: '韩·劲弩旗', kingdom: 'han', shape: 'fang', pattern: 'bow', trim: true },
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
