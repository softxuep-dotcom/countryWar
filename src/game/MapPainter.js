// 地图着色：用城池位置 + 额外锚点生成有机海岸线（metaball + 噪声），
// 每个陆地像素归属最近的城池，按城池主人上色。城池不动，所以归属只在开局算一次；
// 易主时只重新填色（半分辨率 360x640，几毫秒）。

import { W, H, NEUTRAL } from '../config.js';

const S = 2; // 纹理缩放：纹理 1 像素 = 设计分辨率 2 像素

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
    this.scale = mw > 900 ? 3 : 2;
    this.w = Math.ceil(mw / this.scale);
    this.h = Math.ceil(mh / this.scale);
    const key = `terrain-${level.id}`;
    if (scene.textures.exists(key)) scene.textures.remove(key);
    this.tex = scene.textures.createCanvas(key, this.w, this.h);
    this.ctx = this.tex.getContext();
    this.image = this.ctx.createImageData(this.w, this.h);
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
      for (let px = 0; px < w; px++) {
        const i = py * w + px;
        const X = px * scale + scale / 2;
        const Y = py * scale + scale / 2;
        let f = 0;
        for (const a of anchors) {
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
        if (val > land.threshold) {
          this.isLand[i] = 1;
          let best = -1;
          let bd = Infinity;
          for (let ci = 0; ci < cities.length; ci++) {
            const c = cities[ci];
            const dx = X - c.x;
            const dy = Y - c.y;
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
    const colors = cities.map((c) => (c.owner === NEUTRAL ? null : hexToRgb(this.world.faction(c.owner).color)));
    const [lr, lg, lb] = theme.land;
    const [sr, sg, sb] = theme.sea;
    const [hr, hg, hb] = theme.seaShallow;
    const [br, bg, bb] = theme.border;
    const thr = this.threshold;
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
          const v = 0.93 + nz * 0.12;
          r = lr * v;
          g = lg * v;
          b = lb * v;
          const ci = this.near[i];
          const col = colors[ci];
          if (col) {
            r += (col[0] - r) * 0.45;
            g += (col[1] - g) * 0.45;
            b += (col[2] - b) * 0.45;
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
            const other = right !== ci ? right : down !== ci ? down : -1;
            if (other >= 0) {
              const k = owners[other] !== owners[ci] ? 0.6 : 0.14;
              r += (br - r) * k;
              g += (bg - g) * k;
              b += (bb - b) * k;
            }
          }
        }
        d[o] = r;
        d[o + 1] = g;
        d[o + 2] = b;
        d[o + 3] = 255;
      }
    }
    this.ctx.putImageData(this.image, 0, 0);
    this.tex.refresh();
  }
}
