import { flagDef } from '../data/cosmetics.js';
import { text } from './widgets.js';

const ink = '#241534', cream = '#fffdf0';
const tail = [0, 77];
const wave = [33, -5, 65, 19, 96, 6];
const hem = [65, 91, 35, 66, ...tail];

// 旗杆在左，旗面宽约 100。国字的位置按旗形留白，避开尾羽、卷轴和尖角。
// 路径中的四元组、六元组分别是二次和三次贝塞尔曲线。
const designs = {
  plain:   { x: 49, y: 42, cloth: [[0, 6], wave, [96, 78], hem] },
  cloud:   { x: 44, y: 41, cloth: [[0, 6], wave, [110, 23, 91, 39], [106, 55, 92, 73], hem] },
  thunder: { x: 40, y: 41, cloth: [[0, 6], wave, [84, 35], [100, 35], [72, 84], [68, 74], tail] },
  swallow: { x: 39, y: 42, cloth: [[0, 6], wave, [70, 42], [97, 78], hem] },
  fang:    { x: 48, y: 36, cloth: [[0, 5], [94, 5], [94, 87], [71, 66], [47, 91], [24, 66], [0, 87]] },
  long:    { x: 38, y: 42, cloth: [[0, 5], [75, 5], [75, 111], [38, 92], [0, 111]] },
  k_qin:   { x: 39, y: 39, cloth: [[0, 6], [58, 9, 98, -4], [86, 20, 70, 27], [94, 23],
    [70, 49], [96, 88], [68, 76, ...tail]] },
  k_chu:   { x: 39, y: 40, cloth: [[0, 5], [32, -5, 56, 15, 83, 1], [69, 53, 92, 97],
    [73, 92, 62, 80], [58, 99, 74, 116], [30, 102, 29, 78], [20, 100, 0, 100]] },
  k_yan:   { x: 49, y: 37, cloth: [[0, 10], [20, 10], [20, 2], [35, 2], [35, -6], [63, -6],
    [63, 2], [78, 2], [78, 10], [96, 10], [96, 80], [0, 80]] },
  k_zhao:  { x: 38, y: 41, cloth: [[0, 5], [94, 5], [70, 31], [92, 41], [70, 51], [94, 77], tail] },
  k_qi:    { x: 47, y: 40, cloth: [[0, 4], [47, 16, 91, 4], [91, 77], [47, 89, ...tail]] },
  k_wei:   { x: 46, y: 39, cloth: [[0, 4], [45, 14, 92, 4], [92, 59], [77, 83], [46, 98],
    [15, 83], [0, 59]] },
  k_han:   { x: 38, y: 40, cloth: [[0, 4], [92, 4], [76, 41], [92, 79], [69, 70], [49, 86],
    [25, 70], tail] },
  k_song:  { x: 45, y: 36, cloth: [[0, 6], wave, [89, 66], [68, 79], [46, 95], [19, 79], tail] },
  k_ba:    { x: 41, y: 37, cloth: [[0, 5], [96, 5], [87, 29], [103, 23], [81, 64], [95, 61], [65, 88], tail] },
  k_shu:   { x: 42, y: 38, cloth: [[0, 5], [76, 5], [76, 77], [67, 90], [40, 111], [10, 90], tail] },
  k_yue:   { x: 41, y: 40, cloth: [[0, 4], [60, 23, 97, 0], [71, 38], [89, 63], [61, 108, 0, 77]] },
  k_yiqu:  { x: 44, y: 37, cloth: [[0, 9], [33, -3, 90, 8], [90, 60], [103, 75], [66, 77], [42, 93], [18, 76], tail] },
  k_lu:    { x: 46, y: 35, cloth: [[0, 3], [90, 3], [90, 91], [69, 80], [45, 94], [22, 80], [0, 91]] },
  k_zhongshan:{ x: 45, y: 37, cloth: [[0, 3], [91, 3], [97, 94], [69, 83], [46, 104], [25, 83], [0, 94]] },
  k_wey:   { x: 44, y: 38, cloth: [[0, 4], [91, 4], [74, 39], [91, 87], [64, 70], [37, 86], tail] },
  k_zhou:  { x: 40, y: 39, cloth: [[0, 3], [79, 3], [79, 98], [61, 98], [61, 83], [40, 106], [19, 83], [19, 98], [0, 98]] },
  k_zou:   { x: 44, y: 36, cloth: [[0, 5], wave, [92, 65], [83, 62], [79, 83], [67, 78], [45, 96], tail] },
  k_teng:  { x: 39, y: 38, cloth: [[0, 6], [75, -3, 78, 12], [72, 74], [93, 109], [50, 92], [27, 110], tail] },
};
for (const d of Object.values(designs)) {
  d.polygon = d.cloth.map(p => ({ x: p[p.length-2], y: p[p.length-1] }));
}

function path(c, points, fill, stroke, width) {
  c.beginPath();
  c.moveTo(...points[0]);
  for (const p of points.slice(1)) {
    if (p.length === 6) c.bezierCurveTo(...p);
    else if (p.length === 4) c.quadraticCurveTo(...p);
    else c.lineTo(...p);
  }
  if (fill) { c.closePath(); c.fillStyle = fill; c.fill(); }
  if (stroke) { c.lineWidth = width; c.strokeStyle = stroke; c.stroke(); }
}

function gradient(c, x, y, ...colors) {
  const g = c.createLinearGradient(0, 0, x, y);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

// 专属旗的纹饰顺着旗沿排布，中心始终只显示当前出战的国名。
function insignia(c, f, gold) {
  const metal = points => path(c, points, gold, '#6b3423', 2.4);
  switch (f.pattern) {
    case 'sun':
      for (let i = 0; i < 5; i++) {
        c.save();
        c.translate(46, 65);
        c.rotate((i - 2) * .66);
        metal([[-5, 0], [0, 19], [5, 0]]);
        c.restore();
      }
      metal([[36, 65], [46, 55], [56, 65], [46, 75]]);
      break;
    case 'fangs':
      for (const x of [29, 57, 78]) metal([[x-7, 71], [x+6, 71], [x+17, 40]]);
      break;
    case 'lotus':
      metal([[11, 62], [39, 71], [41, 54], [50, 72], [69, 62], [59, 85, 41, 96], [18, 82]]);
      path(c, [[31, 75], [41, 65], [50, 75], [41, 87]], '#b52f68');
      break;
    case 'wave':
      metal([[10, 69], [43, 73, 48, 49, 69, 56], [51, 60, 62, 78, 80, 63],
        [63, 85, 48, 73, 40, 74], [19, 77]]);
      break;
    case 'horns':
      metal([[13, 51], [29, 63, 63, 64, 84, 49], [69, 70, 57, 69], [43, 85], [34, 69], [24, 69, 13, 51]]);
      break;
    case 'bamboo':
      for (let i=0;i<5;i++) {
        const x=18+i*14, y=71+5*(2-Math.abs(2-i));
        metal([[x-5, 58], [x+5, 58], [x+5, y], [x-5, y]]);
      }
      break;
    case 'peaks':
      metal([[8, 80], [27, 56], [34, 67], [48, 49], [59, 69], [69, 59], [86, 81], [61, 73], [46, 92], [27, 75]]);
      break;
    case 'wings':
      metal([[16, 61], [40, 65], [72, 54], [60, 66], [41, 77], [30, 68]]);
      metal([[70, 14], [82, 14], [65, 35]]);
      break;
    case 'tripod':
      metal([[14, 60], [64, 60], [54, 79], [57, 90], [47, 81], [39, 96], [31, 81], [21, 90], [24, 79]]);
      path(c, [[28, 69], [51, 69]], null, '#81401e', 4);
      break;
    case 'laurel':
      metal([[14, 57], [39, 69], [59, 54], [52, 69], [79, 59], [65, 77], [43, 83], [23, 70]]);
      break;
    case 'torrent':
      metal([[13, 64], [47, 76, 62, 54], [51, 74, 77, 92], [46, 81], [29, 97], [38, 78]]);
      break;
    case 'cloud':
      for (const [x, y] of f.shape === 'long' ? [[23, 82], [48, 78]] : [[18, 60], [79, 32]]) {
        path(c, [[x-11, y+5], [x+13, y+5, x+10, y-10, x, y-10], [x-10, y-10, x-6, y+1, x, y-2]], null, cream, 4);
      }
      break;
    case 'thunder':
      metal([[75, 16], [89, 15], [77, 37], [91, 37], [67, 72], [74, 46], [62, 46]]);
      break;
    case 'bird':
      path(c, [[53, 12], [70, 12, 92, 3], [74, 21], [81, 23], [63, 35], [68, 20]], ink);
      path(c, [[17, 66], [58, 72, 65, 50], [86, 80], [65, 70], [59, 75]], ink);
      break;
    case 'phoenix':
      metal([[12, 89], [27, 79, 18, 57], [43, 82, 46, 61], [52, 93, 67, 46], [67, 74, 81, 87],
        [57, 77], [54, 98, 61, 105], [29, 88, 31, 69], [24, 85, 12, 89]]);
      break;
    case 'terrace':
      for (let i = 0; i < 3; i++) {
        const x = 32 - i * 12, y = 60 + i * 6;
        metal([[x, y], [98-x, y], [102-x, y+5], [x-4, y+5]]);
      }
      break;
    case 'arrow':
      metal([[62, 36], [78, 36], [73, 27], [102, 41], [73, 55], [78, 46], [62, 46]]);
      break;
    case 'scroll':
      path(c, [[87, 0], [87, 81]], null, ink, 19);
      path(c, [[87, 0], [87, 81]], null, gold, 13);
      path(c, [[85, 10], [85, 71]], null, cream, 4);
      for (const y of [11, 69]) path(c, [[79, y], [95, y]], null, '#9f401a', 4);
      break;
    case 'shield':
      path(c, [[12, 59], [46, 78], [80, 59], [73, 74], [46, 90], [18, 74]], gold);
      metal([[46, 64], [56, 74], [46, 86], [36, 74]]);
      path(c, [[46, 69], [51, 74], [46, 80], [41, 74]], '#ac1b59');
      break;
    case 'bow':
      path(c, [[91, 0], [52, 40, 91, 82]], null, ink, 12);
      path(c, [[91, 0], [52, 40, 91, 82]], null, gold, 7);
      metal([[64, 37], [88, 37], [85, 29], [102, 41], [85, 53], [88, 45], [64, 45]]);
      break;
  }
}

const height = f => f.shape === 'long' ? 137 : 116;
const W = 128, H = 168, left = 16, base = 161;

// 按样式和国色缓存贴图，同一面旗在府库、首页和都城共用，缩放不重新绘制。
function flagTexture(scene, f, color) {
  const key = 'banner-' + f.id + '-' + color;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, W * 1.5, H * 1.5);
  const c = tex.getContext();
  c.scale(1.5, 1.5);
  c.translate(left, base - height(f));
  c.lineJoin = c.lineCap = 'round';
  const gold = gradient(c, 32, 90, '#ffba06', '#ffffa0', '#ff9d0b', '#fff176', '#e57b07', '#ffd63d');
  const cloth = designs[f.id].cloth;
  const pole = [[0, -3], [0, height(f)-5]];
  const finial = [[0, -16], [10, -3], [0, 10], [-10, -3]];
  const body = '#' + color.toString(16).padStart(6, '0');

  path(c, pole, null, cream, 22);
  path(c, finial, cream, cream, 11);
  path(c, cloth, body, cream, f.trim ? 26 : 22);
  path(c, cloth, body, ink, f.trim ? 18 : 15);
  path(c, cloth, body, f.trim ? gold : cream, f.trim ? 12 : 6);
  path(c, cloth, gradient(c, 96, 0, 'rgba(44,18,40,.45)', 'rgba(255,252,228,.07)',
    'rgba(39,21,65,.24)', 'rgba(255,255,255,0)', 'rgba(65,19,52,.32)'));
  path(c, cloth, gradient(c, 0, 82, 'rgba(255,253,233,.28)', 'rgba(255,253,240,0)', 'rgba(51,21,59,.32)'),
    f.trim ? '#723413' : null, 2);
  path(c, [[8, 10], [31, 5, 48, 12, 67, 14], [26, 14, 8, 35]], 'rgba(255,253,240,.3)');
  path(c, [[13, 13], [21, 11, 26, 11]], null, 'rgba(255,253,240,.69)', 3.2);
  insignia(c, f, gold);

  if (f.trim) {
    // 小金扣固定在旗杆两端，金台与卷轴另垂一缕朱穗。
    if (f.pattern === 'terrace' || f.pattern === 'scroll') {
      path(c, [[87, 80], [94, 104], [83, 109], [76, 106], [81, 91]], '#cb2c28', ink, 3);
      path(c, [[86, 88], [83, 103]], null, '#ff9a41', 3);
      path(c, [[78, 84], [94, 84]], null, ink, 10);
      path(c, [[78, 84], [94, 84]], null, gold, 5);
    }
    for (const y of [18, 64]) {
      path(c, [[0, y-8], [14, y], [0, y+8]], gold, '#752913', 2);
    }
  }
  path(c, pole, null, ink, 13);
  path(c, pole, null, gold, 7);
  path(c, [[-1, 9], [-1, height(f)-14]], null, cream, 2);
  path(c, finial, gold, ink, 4);
  if (f.trim) path(c, [[0, -10], [5, -3], [0, 4], [-5, -3]], '#ed2941', '#a02e1a', 1.5);
  path(c, [[-3, -5], [-1, -8]], null, cream, 2.8);
  tex.refresh();
  return key;
}

// 行军旗直接绘入现有 Graphics，复用同一轮廓的端点，省去小尺寸下的曲线和细纹。
export function drawFlag(g, x, y, size, color, flagId, detail = true) {
  const f = flagDef(flagId), d = designs[f.id], k = size / 100, h = height(f);
  g.save().translateCanvas(x, y - k*h).scaleCanvas(k, k);
  g.lineStyle(13, 0x241534).lineBetween(0, -4, 0, h);
  g.fillStyle(color).fillPoints(d.polygon, true);
  g.lineStyle(detail ? 16 : 14, 0x241534).strokePoints(d.polygon, true, true);
  g.lineStyle(8, f.trim ? 0xffd13f : 0xfffce9).strokePoints(d.polygon, true, true);
  g.fillStyle(0xffd13f).fillCircle(0, -4, 9);
  g.restore();
  return { cx: x + d.x*k, cy: y + (d.y-h)*k, bw: d.x*k*2, bh: d.y*k*2 };
}

export function flagView(scene, x, y, size, color, flagId, name) {
  const f = flagDef(flagId), d = designs[f.id], k = size / 100;
  const art = scene.add.image(0, 0, flagTexture(scene, f, color))
    .setOrigin(left/W, base/H).setDisplaySize(W*k, H*k);
  const fs = Math.round(size * (name.length > 1 ? .28 : .44));
  const label = text(scene, d.x*k, (d.y - height(f))*k, name, {
    fontSize: fs+'px', fontStyle: 'bold', color: cream, stroke: ink,
    strokeThickness: Math.max(2, fs*.17), resolution: 2,
  }).setOrigin(.5);
  return scene.add.container(x, y, [art, label]);
}
