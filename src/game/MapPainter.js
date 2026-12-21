// 地图着色：用城池位置 + 额外锚点生成有机海岸线（metaball + 噪声），
// 每个陆地像素归属最近的城池，按城池主人上色。城池不动，所以归属只在开局算一次；
// 易主时只重新填色（半分辨率 360x640，几毫秒）。

import { W, H, NEUTRAL } from '../config.js';
import { waterways, terrainDetails, renderRivers } from './Terrain.js';

const candy = {
  qin: 0x96b9ef, chu: 0xff9293, yan: 0x68d6ff, zhao: 0xffb16e,
  qi: 0x86eea1, wei: 0xc4a1fa, han: 0xffe768, song: 0xffae99,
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
    this.scale = 2;
    this.revision = 0;
    this.pending = [];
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
    this.cacheBorders();
    this.water = waterways(level, world);
    this.details = terrainDetails(this);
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
    this.shade = new Int8Array(n);
    const seed = level.id.length * 131 + 7;
    const cities = this.world.cities;
    this.bounds = cities.map(()=>({left:w,top:h,right:0,bottom:0}));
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
        const val = f + (nz - 0.5) * land.noise;
        const warp = (nz-.5)*58 + (valueNoise(X/17,Y/17,seed+5)-.5)*8;
        const coastX = X + warp * 0.18;
        const onLand = land.coast ? crossings.filter(x => x > coastX).length % 2 : val > land.threshold;
        const relief = this.relief && onLand ? (this.relief[i]/230-1)*7 : 0;
        const light = valueNoise(X/330,Y/260,seed+7);
        this.shade[i] = Math.round((nz-.5)*15 + (light-.5)*18 + relief);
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
          // Gentle highlights near settlements, calculated only at map creation.
          this.shade[i] += Math.round(13*Math.max(0,1-bd/13500)-3);
          const bounds=this.bounds[best];
          bounds.left=Math.min(bounds.left,px);
          bounds.top=Math.min(bounds.top,py);
          bounds.right=Math.max(bounds.right,px);
          bounds.bottom=Math.max(bounds.bottom,py);
        }
      }
    }
    this.relief = null;
  }

  // Stitch cell edges once. Captures change only which of these curves are visible.
  cacheBorders() {
    const {w,h,near} = this;
    const groups = new Map(), stride=w+1;
    function edge(a,b,p,q) {
      if(a===b) return;
      const key = (Math.min(a,b)+1)*1024 + Math.max(a,b);
      if(!groups.has(key)) groups.set(key,{a,b,points:new Map()});
      const adj=groups.get(key).points;
      for(const [u,v] of [[p,q],[q,p]]) {
        if(!adj.has(u)) adj.set(u,[]);
        adj.get(u).push(v);
      }
    }
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const i=y*w+x, p=y*stride+x;
      if(x>0) edge(near[i],near[i-1],p,p+stride);
      if(y>0) edge(near[i],near[i-w],p,p+1);
    }
    this.borders=[];
    for(const {a,b,points} of groups.values()) {
      const walk=start=>{
        const path=[];
        let p=start;
        while(true) {
          path.push([p%stride,Math.floor(p/stride)]);
          const next=points.get(p).pop();
          if(next===undefined) break;
          const adj=points.get(next);
          adj.splice(adj.indexOf(p),1);
          p=next;
        }
        const line=[path[0]];
        for(let j=2;j<path.length-2;j+=3) {
          const [x,y]=path[j];
          line.push([(path[j-1][0]+x*2+path[j+1][0])/4,(path[j-1][1]+y*2+path[j+1][1])/4]);
        }
        line.push(path[path.length-1]);
        this.borders.push({a,b,line});
      };
      for(const [start,list] of points) if(list.length===1) walk(start);
      for(const [start,list] of points) while(list.length) walk(start);
    }
  }

  // 路径和势力条立即失效。区域颜色相对于最后上传的纹理比较，涵盖灭国和复活时的多城变化。
  territoriesChanged() {
    this.revision++;
    this.pending.length=0;
    for (const c of this.world.cities) {
      if (this.paintedOwners[c.id]!==c.owner) this.pending.push(this.bounds[c.id]);
    }
  }

  // 相机进入变化区域前再上传整图。用当前 scroll 和 zoom，避免 worldView 晚一帧。
  flushVisible(cam) {
    if (!this.pending.length) return;
    const cx=cam.scrollX+cam.width/2, cy=cam.scrollY+cam.height/2;
    const halfW=cam.width/(2*cam.zoom)+48, halfH=cam.height/(2*cam.zoom)+48;
    for (const b of this.pending) {
      if (b.left*this.scale>cx+halfW || b.right*this.scale<cx-halfW ||
          b.top*this.scale>cy+halfH || b.bottom*this.scale<cy-halfH) continue;
      this.paint();
      return;
    }
  }

  paint() {
    const {w,h,near,shade}=this;
    const owners=this.world.cities.map(c=>c.owner);
    const colors=owners.map(id=>id===NEUTRAL ? [255,237,195] : hexToRgb(candy[id] || this.world.faction(id).color));
    const d=this.image.data, sea=[102,202,246];
    for(let i=0;i<w*h;i++) {
      const o=i*4, id=near[i], delta=shade[i];
      const rgb=id<0 ? sea : colors[id];
      d[o]=rgb[0]+delta;
      d[o+1]=rgb[1]+delta;
      d[o+2]=rgb[2]+delta*.8;
      d[o+3]=255;
    }
    this.ctx.putImageData(this.image,0,0);
    if (!this.overview) this.ctx.drawImage(this.details,0,0);
    this.drawGeography(owners);
    this.tex.refresh();
    this.paintedOwners=owners;
    this.pending.length=0;
  }

  drawGeography(owners) {
    const ctx=this.ctx;
    ctx.save();
    ctx.lineCap=ctx.lineJoin='round';
    const trace = line => {
      ctx.moveTo(...line[0]);
      for(let i=1;i<line.length-1;i++) {
        const [x,y]=line[i], [u,v]=line[i+1];
        ctx.quadraticCurveTo(x,y,(x+u)/2,(y+v)/2);
      }
      ctx.lineTo(...line[line.length-1]);
    };
    // A pale surf band and a thin sandy rim soften the transition to water.
    ctx.beginPath();
    for(const {a,b,line} of this.borders) if(a<0 || b<0) trace(line);
    for (const [width,color] of [[32,'#53f2ee40'],[19,'#acfff959'],[13,'#c7fff8a3'],[9,'#fff3b4']]) {
      ctx.lineWidth=width; ctx.strokeStyle=color; ctx.stroke();
    }
    ctx.beginPath();
    for(const {a,b,line} of this.borders) {
      if(a>=0 && b>=0 && owners[a]===owners[b]) continue;
      trace(line);
    }
    ctx.translate(0,1.6);
    ctx.lineWidth=8;
    ctx.strokeStyle='rgba(112,48,47,.11)';
    ctx.stroke();
    ctx.translate(0,-1.6);
    ctx.lineWidth=this.overview ? 5 : 5.8;
    ctx.strokeStyle='rgba(146,84,72,.18)';
    ctx.stroke();
    ctx.lineWidth=this.overview ? 3.6 : 4.1;
    ctx.strokeStyle='#fffdf7';
    ctx.stroke();
    ctx.scale(1 / this.scale, 1 / this.scale);
    renderRivers(ctx,this.water.rivers,this.overview);
    ctx.restore();
  }
}
