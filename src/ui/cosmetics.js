// 皮肤和国旗的绘制（全部程序画，没有图片资源；美术定稿后可以换成贴图）。
// - drawSkin：在城池球外圈画边框和纹饰，不改球的底色，兵力数字不被挡住
// - drawFlag：画一面带旗杆的旗，旗色 = 本国颜色
// - flagView / ballView：带文字的完整版本，给都城、首页形象位、府库预览用
import Phaser from 'phaser';
import { flagDef } from '../data/cosmetics.js';
import { text } from './widgets.js';

const TAU = Math.PI * 2;

function studs(g, x, y, r, n, color, size, offset = 0) {
  g.fillStyle(color, 1);
  for (let i = 0; i < n; i++) {
    const a = offset + (i / n) * TAU;
    g.fillCircle(x + Math.cos(a) * r, y + Math.sin(a) * r, size);
  }
}

function arc(g, x, y, r, from, to, width, color, alpha = 1) {
  g.lineStyle(width, color, alpha);
  g.beginPath();
  g.arc(x, y, r, from, to, false);
  g.strokePath();
}

// 在 (x, y) 半径 r 的城池球上画皮肤。plain 什么都不画。
export function drawSkin(g, x, y, r, skinId) {
  const k = r / 34;
  // 让小图标也能靠轮廓辨认装扮。翼饰停在脸颊两侧，避开表情、冠冕与兵数。
  const trims={
    bronze:[0x49352e,0x329887,0xfad379], jade:[0x0c6561,0x65f9bd,0xedfff2],
    lacquer:[0x241728,0xe24938,0xffbd59], pottery:[0x693428,0xc26f39,0xffcf92],
    mirror:[0x3f4472,0x93ceff,0xffffff], goldcake:[0x954109,0xffac12,0xfffc92],
    silk:[0x93204c,0xff6486,0xffecc0], tally:[0x262435,0xff9e12,0xffeb7f],
  };
  if (!trims[skinId]) return;
  const [edge,body,light]=trims[skinId];
  const badge=(s,pts,fill,stroke=edge,line=2.2)=>{
    const path=pts.map(([u,v])=>({x:x+s*u*k,y:y+v*k}));
    g.fillStyle(fill).fillPoints(path,true);
    if(line) g.lineStyle(line*k,stroke).strokePoints(path,true,true);
  };
  g.lineStyle(9*k,edge).strokeCircle(x,y,r);
  for(const s of [-1,1]){
    if (skinId==='goldcake' || skinId==='bronze') {
      for(const i of [0,1,2]) {
        const h=i*9-21;
        badge(s,[[29,h+4],[49-i*2,h-6],[46-i*2,h+5],[33,h+17]],body);
        badge(s,[[32,h+5],[47-i*2,h-4],[43-i*2,h+2]],light,0,0);
      }
    } else if(skinId==='tally'){
      badge(s,[[19,-25],[40,-38],[36,-15],[43,-4],[36,10],[27,5],[35,-6],[23,-11]],body);
      badge(s,[[26,-24],[36,-32],[33,-20]],edge,0,0);
      badge(s,[[19,-7],[32,-12],[25,-3]],edge,0,0);
    } else if(skinId==='silk'){
      badge(s,[[31,-9],[46,0],[45,16],[54,21],[40,25],[34,10],[28,8]],body);
      badge(s,[[35,0],[43,4],[43,13]],light,0,0);
    } else if(skinId==='lacquer' || skinId==='pottery'){
      for(let i=0;i<3;i++){
        const v=i*10-15;
        badge(s,[[30,v],[41+i,v-5],[45+i,v+6],[33,v+9]],body);
        g.fillStyle(light).fillCircle(x+s*(39+i)*k,y+(v+2)*k,2*k);
      }
    } else {
      badge(s,[[33,-23],[45,-6],[34,13],[24,-6]],body);
      badge(s,[[33,-20],[35,-6],[27,-6]],light,0,0);
      badge(s,[[35,-5],[41,-5],[34,9]],edge,0,0);
    }
  }
  switch (skinId) {
    case 'bronze':
      g.lineStyle(6 * k, 0xb08d57, 1).strokeCircle(x, y, r);
      g.lineStyle(2 * k, 0x5e4524, 1).strokeCircle(x, y, r + 3.5 * k);
      studs(g, x, y, r, 8, 0xe2c48a, 2.2 * k, Math.PI / 8);
      break;
    case 'jade':
      g.lineStyle(7 * k, 0x8fd1b0, 1).strokeCircle(x, y, r);
      g.lineStyle(1.5 * k, 0xe6fff2, 0.9).strokeCircle(x, y, r + 3.5 * k);
      g.lineStyle(2 * k, 0xc8f0dc, 0.7).strokeCircle(x, y, r * 0.78);
      studs(g, x, y, r, 12, 0x5fae88, 1.4 * k);
      break;
    case 'lacquer':
      g.lineStyle(7 * k, 0x1a1210, 1).strokeCircle(x, y, r);
      g.lineStyle(2 * k, 0xc0392b, 1).strokeCircle(x, y, r);
      studs(g, x, y, r + 3.5 * k, 4, 0xc0392b, 2.4 * k, Math.PI / 4);
      break;
    case 'pottery':
      g.lineStyle(6 * k, 0xa0522d, 1).strokeCircle(x, y, r);
      g.lineStyle(1.5 * k, 0x5c2e14, 1).strokeCircle(x, y, r + 3 * k);
      studs(g, x, y, r, 9, 0x5c2e14, 1.6 * k, 0.3);
      break;
    case 'mirror':
      g.lineStyle(6 * k, 0xcfd6dc, 1).strokeCircle(x, y, r);
      g.lineStyle(2 * k, 0x6f7a84, 1).strokeCircle(x, y, r + 3.5 * k);
      arc(g, x, y, r - 7 * k, -2.5, -1.5, 3 * k, 0xffffff, 0.85);
      break;
    case 'goldcake':
      g.lineStyle(7 * k, 0xf2c14e, 1).strokeCircle(x, y, r);
      g.lineStyle(2 * k, 0x8a6414, 1).strokeCircle(x, y, r + 4 * k);
      studs(g, x, y, r, 6, 0xfff1b8, 2 * k);
      break;
    case 'silk':
      g.lineStyle(3 * k, 0xf4ead2, 1).strokeCircle(x, y, r + 1 * k);
      g.lineStyle(2 * k, 0xb8860b, 1).strokeCircle(x, y, r + 5 * k);
      studs(g, x, y, r + 5 * k, 6, 0xf4ead2, 3.2 * k, Math.PI / 6);
      studs(g, x, y, r + 5 * k, 6, 0xc0392b, 1.4 * k, Math.PI / 6);
      break;
    case 'tally':
      // 虎符：左右两半合在一起
      arc(g, x, y, r, Math.PI / 2, Math.PI * 1.5, 7 * k, 0xe0b13a);
      arc(g, x, y, r, -Math.PI / 2, Math.PI / 2, 7 * k, 0x5a4026);
      g.lineStyle(2 * k, 0x1a120b, 1).lineBetween(x, y - r - 5 * k, x, y - r + 5 * k).lineBetween(x, y + r - 5 * k, x, y + r + 5 * k);
      break;
    default:
      break;
  }
}

// 旗面轮廓（左上角 bx, by，宽 bw，高 bh）
function bannerPoints(shape, bx, by, bw, bh) {
  const P = (x, y) => new Phaser.Math.Vector2(x, y);
  if (shape === 'swallow') {
    return [P(bx, by), P(bx + bw, by), P(bx + bw * 0.7, by + bh / 2), P(bx + bw, by + bh), P(bx, by + bh)];
  }
  if (shape === 'fang') {
    const pts = [P(bx, by), P(bx + bw, by), P(bx + bw, by + bh * 0.78)];
    const teeth = 4;
    for (let i = teeth; i >= 0; i--) {
      const x = bx + (bw * i) / teeth;
      pts.push(P(x, i % 2 ? by + bh : by + bh * 0.78));
    }
    return pts;
  }
  if (shape === 'long') {
    return [P(bx, by), P(bx + bw, by), P(bx + bw, by + bh), P(bx + bw / 2, by + bh * 0.86), P(bx, by + bh)];
  }
  return [P(bx, by), P(bx + bw, by), P(bx + bw, by + bh), P(bx, by + bh)];
}

// 纹样画在旗面上，颜色淡，文字压在上面
function drawPattern(g, pattern, bx, by, bw, bh, color, alpha) {
  if (!pattern) return;
  const lw = Math.max(1.2, bh * 0.07);
  const cx = bx + bw / 2;
  const cy = by + bh / 2;
  g.lineStyle(lw, color, alpha);
  switch (pattern) {
    case 'cloud': {
      for (const [px, py] of [[0.22, 0.28], [0.78, 0.74], [0.8, 0.24], [0.2, 0.76]]) {
        g.beginPath();
        g.arc(bx + bw * px, by + bh * py, bh * 0.1, 0, Math.PI * 1.5, false);
        g.strokePath();
      }
      break;
    }
    case 'thunder': {
      for (const py of [0.18, 0.82]) {
        g.beginPath();
        const n = 6;
        for (let i = 0; i <= n; i++) {
          const x = bx + bw * 0.08 + ((bw * 0.84) / n) * i;
          const y = by + bh * py + (i % 2 ? -bh * 0.06 : bh * 0.06);
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.strokePath();
      }
      break;
    }
    case 'bird': {
      // 两只展翅的鸟（V 形）
      for (const [px, py, s] of [[0.3, 0.3, 0.16], [0.62, 0.22, 0.12]]) {
        const x = bx + bw * px;
        const y = by + bh * py;
        g.beginPath();
        g.moveTo(x - bw * s, y - bh * s * 0.6);
        g.lineTo(x, y + bh * s * 0.4);
        g.lineTo(x + bw * s, y - bh * s * 0.6);
        g.strokePath();
      }
      break;
    }
    case 'phoenix': {
      g.strokeCircle(cx, by + bh * 0.28, bh * 0.1);
      for (const dx of [-0.18, 0, 0.18]) {
        g.beginPath();
        g.moveTo(cx, by + bh * 0.38);
        g.lineTo(cx + bw * dx, by + bh * 0.9);
        g.strokePath();
      }
      break;
    }
    case 'terrace': {
      g.fillStyle(color, alpha);
      [[0.7, 0.86], [0.5, 0.74], [0.3, 0.62]].forEach(([w, y]) => g.fillRect(cx - (bw * w) / 2, by + bh * y, bw * w, bh * 0.07));
      break;
    }
    case 'arrow': {
      const x1 = bx + bw * 0.15;
      const y1 = by + bh * 0.85;
      const x2 = bx + bw * 0.6;
      const y2 = by + bh * 0.15;
      g.lineBetween(x1, y1, x2, y2);
      g.lineBetween(x2, y2, x2 - bw * 0.14, y2 + bh * 0.04);
      g.lineBetween(x2, y2, x2 - bw * 0.02, y2 + bh * 0.2);
      break;
    }
    case 'scroll': {
      for (const py of [0.2, 0.5, 0.8]) g.lineBetween(bx + bw * 0.12, by + bh * py, bx + bw * 0.88, by + bh * py);
      break;
    }
    case 'shield': {
      g.strokeRect(bx + bw * 0.62, by + bh * 0.14, bw * 0.24, bh * 0.4);
      g.lineBetween(bx + bw * 0.74, by + bh * 0.14, bx + bw * 0.74, by + bh * 0.54);
      g.lineBetween(bx + bw * 0.62, by + bh * 0.34, bx + bw * 0.86, by + bh * 0.34);
      break;
    }
    case 'bow': {
      g.beginPath();
      g.arc(bx + bw * 0.28, cy, bh * 0.36, -1.1, 1.1, false);
      g.strokePath();
      g.lineBetween(bx + bw * 0.28 + Math.cos(-1.1) * bh * 0.36, cy + Math.sin(-1.1) * bh * 0.36,
        bx + bw * 0.28 + Math.cos(1.1) * bh * 0.36, cy + Math.sin(1.1) * bh * 0.36);
      g.lineBetween(bx + bw * 0.2, cy, bx + bw * 0.85, cy);
      break;
    }
    default:
      break;
  }
}

// 画一面旗。(x, y) 是旗杆底端，size 是旗面宽度。返回旗面中心和尺寸，给文字定位。
// detail=false 时只画轮廓（行军部队上的小旗）。
export function drawFlag(g, x, y, size, color, flagId, detail = true) {
  const f = flagDef(flagId);
  let bw = size;
  let bh = size * 0.68;
  if (f.shape === 'long') { bw = size * 0.66; bh = size * 1.1; }
  const poleH = Math.max(bh + size * 0.55, size * 1.25);
  const top = y - poleH;
  const pw = Math.max(1.5, size * 0.07);
  g.lineStyle(pw, 0x3b2a1a, 1).lineBetween(x, y, x, top);
  g.fillStyle(0xffd54a, 1).fillCircle(x, top, pw * 1.3);
  const bx = x + pw / 2;
  const by = top + pw;
  const pts = bannerPoints(f.shape, bx, by, bw, bh);
  g.fillStyle(color, 1).fillPoints(pts, true);
  if (detail) drawPattern(g, f.pattern, bx, by, bw, bh, f.trim ? 0xffd54a : 0xffffff, f.trim ? 0.85 : 0.5);
  g.lineStyle(Math.max(1.2, size * (f.trim ? 0.08 : 0.05)), f.trim ? 0xffd54a : 0xffffff, 1).strokePoints(pts, true, true);
  const textW = f.shape === 'swallow' ? bw * 0.7 : bw;
  return { cx: bx + textW / 2, cy: by + (f.shape === 'long' ? bh * 0.45 : bh / 2), bw: textW, bh };
}

// 带国名的旗（容器）。(x, y) 是旗杆底端。
export function flagView(scene, x, y, size, color, flagId, name) {
  const cont = scene.add.container(x, y);
  const g = scene.add.graphics();
  const box = drawFlag(g, 0, 0, size, color, flagId);
  const fs = Math.round(Math.min(box.bh * 0.52, box.bw * 0.52));
  const label = text(scene, box.cx, box.cy, name, {
    fontSize: `${fs}px`, fontStyle: 'bold', color: '#ffffff', stroke: '#1a120b', strokeThickness: Math.max(2, fs / 7),
  }).setOrigin(0.5);
  cont.add([g, label]);
  return cont;
}

// 完整的国家球：阴影 + 本国底色 + 皮肤 + 高光 + 国名；withFlag 时在右上插旗。返回容器。
export function ballView(scene, x, y, r, color, name, skinId, flagId, withFlag = true) {
  const cont = scene.add.container(x, y);
  const parts = [
    scene.add.ellipse(0, r * 0.82, r * 2.1, r * 0.7, 0x000000, 0.3),
    scene.add.circle(0, 0, r, color).setStrokeStyle(Math.max(2, r / 14), 0xffffff, 0.95),
  ];
  const g = scene.add.graphics();
  drawSkin(g, 0, 0, r, skinId);
  parts.push(g);
  parts.push(scene.add.ellipse(-r * 0.3, -r * 0.42, r * 0.9, r * 0.5, 0xffffff, 0.22));
  parts.push(text(scene, 0, 0, name, {
    fontSize: `${Math.round(r * 0.95)}px`, fontStyle: 'bold', stroke: '#1a120b', strokeThickness: Math.max(3, r / 9),
  }).setOrigin(0.5));
  if (withFlag) parts.push(flagView(scene, r * 0.62, -r * 0.35, r * 0.95, color, flagId, name));
  cont.add(parts);
  return cont;
}
