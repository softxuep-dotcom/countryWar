// 地图着色：用城池位置 + 额外锚点生成有机海岸线（metaball + 噪声），
// 每个陆地像素归属最近的城池，按城池主人上色。城池不动，所以归属只在开局算一次；
// 易主时只重新填色（半分辨率 360x640，几毫秒）。

import { W, H, NEUTRAL } from '../config.js';

const candy = {
  qin: 0x96b9ef, chu: 0xff9994, yan: 0x88d9ec, zhao: 0xffb16e,
  qi: 0x89dfba, wei: 0xc2a5ef, han: 0xffe484, song: 0xffae99,
  zhongshan: 0xe3c190, zhou: 0xc7e78c, lu: 0xf199c4, yue: 0x70d6c4,
  ba: 0xc991ec, shu: 0x88c7f9, wey: 0xf888aa, zou: 0x76d4ad,
  teng: 0xa1a1f4, yiqu: 0xf5a3c8,
}; // 纹理缩放：纹理 1 像素 = 设计分辨率 2 像素

function hash2(x, y, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function valueNoise(x, y, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const hexToRgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];

export class MapPainter {
  constructor(scene, level, world, theme) {
    this.scene = scene;
    this.world = world;
    this.theme = theme;
    const mw = level.mapSize?.w || W;
    const mh = level.mapSize?.h || H;
    // 大地图用稍大步长，保持纹理尺寸和重绘速度都很轻
    this.scale = level.land.coast ? 2 : mw > 900 ? 3 : 2;
    this.atlas = level.land.coast ? level.land : null;
    this.w = Math.ceil(mw / this.scale);
    this.h = Math.ceil(mh / this.scale);
    const key = `terrain-${level.id}`;
    if (scene.textures.exists(key)) scene.textures.remove(key);
    this.tex = scene.textures.createCanvas(key, this.w, this.h);
    this.ctx = this.tex.getContext();
    this.image = this.ctx.createImageData(this.w, this.h);
    if (this.atlas && scene.textures.exists('atlas-relief')) {
      this.ctx.drawImage(scene.textures.get('atlas-relief').getSourceImage(), 0, 0, this.w, this.h);
      const pixels = this.ctx.getImageData(0, 0, this.w, this.h).data;
      this.relief = new Uint8Array(this.w * this.h);
      for (let i = 0; i < this.relief.length; i++) this.relief[i] = pixels[i * 4 + 1];
    }
    this.precompute(level);
    this.sprite = scene.add.image(0, 0, key).setOrigin(0, 0).setScale(this.scale).setDepth(0);
  }

  precompute(level) {
    const { w, h, scale } = this;
    const n = w * h;
    const land = level.land;
    const anchors = [
      ...this.world.cities.map((c) => ({ x: c.x, y: c.y, s: land.sigma })),
      ...(land.anchors || []).map(([x, y, s]) => ({ x, y, s: s ?? land.sigma })),
    ];
    this.isLand = new Uint8Array(n);
    this.near = new Int16Array(n).fill(-1);
    this.field = new Float32Array(n);
    this.noise = new Float32Array(n);
    const seed = level.id.length * 131 + 7;
    const cities = this.world.cities;
    for (let py = 0; py < h; py++) {
      const latitude = (py + 0.5) * scale;
      const crossings = [];
      if (land.coast) {
        for (let j = 0; j < land.coast.length; j++) {
          const [x1, y1] = land.coast[j];
          const [x2, y2] = land.coast[(j + 1) % land.coast.length];
          if ((y1 > latitude) !== (y2 > latitude)) crossings.push(x1 + (latitude - y1) * (x2 - x1) / (y2 - y1));
        }
      }
      for (let px = 0; px < w; px++) {
        const i = py * w + px;
        const X = px * scale + scale / 2;
        const Y = py * scale + scale / 2;
        let f = 0;
        if (!land.coast) for (const a of anchors) {
          const dx = X - a.x;
          const dy = Y - a.y;
          const d2 = dx * dx + dy * dy;
          const s2 = a.s * a.s;
          if (d2 < 9 * s2) f += Math.exp(-d2 / (2 * s2));
        }
        const nz = valueNoise(X / 110, Y / 110, seed) * 0.6 + valueNoise(X / 38, Y / 38, seed + 1) * 0.4;
        this.noise[i] = nz;
        const val = f + (nz - 0.5) * land.noise;
        this.field[i] = val;
        const warp = land.coast ? (nz - 0.5) * 64 : 0;
        const coastX = X + warp * 0.18;
        const onLand = land.coast ? crossings.filter(x => x > coastX).length % 2 : val > land.threshold;
        if (onLand) {
          this.isLand[i] = 1;
          let best = -1;
          let bd = Infinity;
          for (let ci = 0; ci < cities.length; ci++) {
            const c = cities[ci];
            const dx = X + warp - c.x;
            const dy = Y + warp * 0.6 - c.y;
            const d2 = (dx * dx + dy * dy) / (c.type === 'capital' ? 1.3 : 1);
            if (d2 < bd) { bd = d2; best = ci; }
          }
          this.near[i] = best;
        }
      }
    }
    this.threshold = land.threshold;
  }

  paint() {
    const { w, h, theme } = this;
    const d = this.image.data;
    const cities = this.world.cities;
    const owners = cities.map((c) => c.owner);
    const colors = cities.map((c) => (c.owner === NEUTRAL ? null : hexToRgb((this.atlas && candy[c.owner]) || this.world.faction(c.owner).color)));
    const [lr, lg, lb] = this.atlas ? [252, 249, 239] : theme.land;
    const [sr, sg, sb] = this.atlas ? [191, 226, 241] : theme.sea;
    const [hr, hg, hb] = theme.seaShallow;
    const [br, bg, bb] = this.atlas ? [255, 255, 255] : theme.border;
    const thr = this.threshold;
    const tint = this.atlas ? 0.9 : 0.45;
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const i = py * w + px;
        const o = i * 4;
        const nz = this.noise[i];
        let r;
        let g;
        let b;
        if (!this.isLand[i]) {
          // 海：靠近海岸更浅
          const k = Math.min(1, Math.max(0, (this.field[i] - (thr - 0.3)) / 0.3));
          const v = 0.94 + nz * 0.1;
          r = (sr + (hr - sr) * k) * v;
          g = (sg + (hg - sg) * k) * v;
          b = (sb + (hb - sb) * k) * v;
        } else {
          const v = 0.93 + nz * 0.12 + (this.atlas ? (hash2(px, py, 17) - 0.5) * 0.045 : 0);
          r = lr * v;
          g = lg * v;
          b = lb * v;
          const ci = this.near[i];
          const col = colors[ci];
          if (col) {
            r += (col[0] - r) * tint;
            g += (col[1] - g) * tint;
            b += (col[2] - b) * tint;
          }
          // 海岸线
          const coast = (px > 0 && !this.isLand[i - 1]) || (px < w - 1 && !this.isLand[i + 1])
            || (py > 0 && !this.isLand[i - w]) || (py < h - 1 && !this.isLand[i + w]);
          if (coast) {
            r += (br - r) * 0.55;
            g += (bg - g) * 0.55;
            b += (bb - b) * 0.55;
          } else {
            // 地块边界：不同主人用深线，同主人用淡线
            const right = px < w - 1 ? this.near[i + 1] : ci;
            const down = py < h - 1 ? this.near[i + w] : ci;
            let other = right !== ci ? right : down !== ci ? down : -1;
            if (this.atlas) {
              const left = px ? this.near[i - 1] : ci;
              const up = py ? this.near[i - w] : ci;
              if (left >= 0 && owners[left] !== owners[ci]) other = left;
              if (up >= 0 && owners[up] !== owners[ci]) other = up;
            }
            if (other >= 0) {
              const foreign = owners[other] !== owners[ci];
              const k = this.overview ? Number(foreign) : this.atlas ? (foreign ? 1 : 0.48) : (foreign ? 0.6 : 0.14);
              r += (br - r) * k;
              g += (bg - g) * k;
              b += (bb - b) * k;
            }
          }
        }
        if (this.relief && this.isLand[i]) {
          const ink = 1 + (Math.min(1.06, this.relief[i] / 223) - 1) * 0.07;
          r *= ink;
          g *= ink;
          b *= ink;
        }
        d[o] = r;
        d[o + 1] = g;
        d[o + 2] = b;
        d[o + 3] = 255;
      }
    }
    this.ctx.putImageData(this.image, 0, 0);
    if (this.atlas) this.drawGeography();
    this.tex.refresh();
  }

  drawGeography() {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(1 / this.scale, 1 / this.scale);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#61ace0';
    ctx.lineWidth = 5;
    for (const river of this.atlas.rivers) {
      ctx.beginPath();
      ctx.moveTo(...river[0]);
      for (let i = 1; i < river.length - 1; i++) {
        const [x,y] = river[i];
        const [nx,ny] = river[i + 1];
        ctx.quadraticCurveTo(x,y,(x+nx)/2,(y+ny)/2);
      }
      ctx.lineTo(...river[river.length - 1]);
      ctx.stroke();
    }
    if (this.relief) { ctx.restore(); return; }
    // 太行、秦岭及战区外围采用低对比的山脊排线。
    ctx.strokeStyle = 'rgba(92,75,51,0.29)';
    ctx.lineWidth = 1.8;
    for (const [x,y,dx,dy] of [[690,255,48,414],[60,1060,485,45],[15,52,840,33],[75,1340,274,-68],[53,1720,477,51]]) {
      ctx.beginPath();
      for (let j = 0; j < 100; j++) {
        const t = hash2(j,x,12);
        const mx = x + dx*t + (hash2(j,y,7)-0.5)*65;
        const my = y + dy*t + (hash2(j,x,31)-0.5)*68;
        const h = 6 + hash2(j,y,4)*15;
        ctx.moveTo(mx-h,my+h*0.7);
        ctx.lineTo(mx,my-h*0.4);
        ctx.lineTo(mx+h*0.35,my);
        ctx.lineTo(mx+h,my+h*0.6);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}
