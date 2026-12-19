import { text } from '../ui/widgets.js';
import { Conquest } from './Conquest.js';

const TAU = Math.PI * 2;
const ease = t => 1 - (1-t)**3;
const gold = 0xffb51b, pearl = 0xfffce1, ember = 0xff5120;
const duration = { send:330, clash:460, repelled:530, capture:1060, reinforce:630, fire:1050, upgrade:730, revive:650 };

function glint(g,x,y,r,color,alpha) {
  const w = r*.24;
  g.fillStyle(color,alpha);
  g.fillTriangle(x,y-r,x-w,y,x+w,y).fillTriangle(x,y+r,x-w,y,x+w,y);
  g.fillTriangle(x-r*.8,y,x,y-w,x,y+w).fillTriangle(x+r*.8,y,x,y-w,x,y+w);
}

function flash(g,x,y,r,a) {
  // Hand-cut silhouette, with a smaller cream core.
  for (const [size,color] of [[r,0xf8720d],[r*.84,0xffda22],[r*.64,pearl]]) {
    g.fillStyle(color,a);
    g.fillCircle(x,y,size*.44);
    for (let i=0;i<10;i++) {
      const angle=i*TAU/10-.2, dx=Math.cos(angle), dy=Math.sin(angle);
      const len=size*(i%2 ? .69 : 1);
      g.fillTriangle(x+dx*len,y+dy*len,x+dy*size*.32,y-dx*size*.32,x-dy*size*.32,y+dx*size*.32);
    }
  }
}

function wave(g,x,y,r,k,t,color) {
  const size = r + k * (6 + 49 * ease(t));
  g.lineStyle((9-5*t)*k,color,(1-t)*.84).strokeCircle(x,y,size);
  g.lineStyle(3*k,pearl,1-t).strokeCircle(x,y,size+3*k);
}

// All effects use battle coordinates. The two graphics layers and the small
// sprite/label pools are reused, including during simultaneous army clashes.
export class BattleEffects {
  constructor(scene) {
    this.scene = scene;
    this.water = scene.toWorld(scene.add.graphics().setDepth(1));
    this.behind = scene.toWorld(scene.add.graphics().setDepth(18));
    this.front = scene.toWorld(scene.add.graphics().setDepth(32));
    this.sprites = [];
    this.labels = [];
    this.conquest = new Conquest(scene);
    this.rewards = [];
    this.regaliaShine = scene.skin==='tally' && !globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.shine = scene.toHud(scene.add.graphics().setDepth(107));
    this.events = [];
    this.clock = 0;
  }

  sprite(frame,x,y,size,angle,alpha) {
    const s = this.scene;
    const img = this.sprites[this.usedSprites++] ??= s.toWorld(s.add.image(0,0,'royal-items',frame).setDepth(33));
    img.setVisible(true).setFrame(frame).setPosition(x,y).setDisplaySize(size,size).setAngle(angle).setAlpha(alpha);
  }

  label(x,y,caption,color,k,t) {
    const s = this.scene;
    const label = this.labels[this.usedLabels++] ??= s.toWorld(text(s,0,0,'',{
      fontSize:'29px', fontStyle:'bold', resolution:2, stroke:'#341b2a', strokeThickness:7,
    }).setOrigin(.5).setDepth(36));
    if (label.text !== caption) label.setText(caption);
    if (label.style.color !== color) label.setColor(color);
    label.setPosition(x,y-(21+39*ease(t))*k).setScale(k*(1+.19*Math.sin(t*6)*Math.exp(-t*3)))
      .setAlpha(Math.min(1,4*(1-t))).setVisible(true);
  }

  play(event) {
    const s = this.scene, w = s.world, type = event.type;
    const city = w.cities[type==='send' ? event.from : event.city];
    const {x,y} = city || event;
    const player = w.player;
    const mine = event.owner===player || event.to===player || event.from===player ||
      city?.owner===player || event.a===player || event.b===player;
    if (s.isOverview() || (!mine && ['send','upgrade','reinforce'].includes(type))) return;
    const view = s.cameras.main.worldView, pad = 110/s.mapZoom;
    if (x<view.left-pad || x>view.right+pad || y<view.top-pad || y>view.bottom+pad) return;
    if (this.events.length >= 20) {
      const i = this.events.findIndex(f=>!f.mine);
      if (i<0 && !mine) return;
      this.events.splice(Math.max(0,i),1);
    }
    if (type==='capture' && mine) this.conquest.start(city);
    this.events.push({event, type, city, x, y, mine, ms:0});
  }

  update(dt) {
    const s = this.scene;
    const paused = s.paused && !s.ended;
    const delta = paused ? 0 : dt*1000;
    this.clock += delta;
    this.front.clear();
    this.behind.clear();
    this.water.clear();
    this.shine.clear();
    this.usedSprites = this.usedLabels = this.usedRewards = 0;
    this.conquest.update(delta,s.isOverview());
    if (s.isOverview()) this.events.length = 0;
    else {
      const k = 1/s.mapZoom;
      this.riverLight();
      this.cityEffects(k);
      for (let i=this.events.length-1; i>=0; i--) {
        const fx=this.events[i];
        fx.ms+=delta;
        if (fx.ms>=duration[fx.type]) this.events.splice(i,1);
        else this.draw(fx,k);
      }
    }
    for(let i=this.usedSprites;i<this.sprites.length;i++) this.sprites[i].setVisible(false);
    for(let i=this.usedLabels;i<this.labels.length;i++) this.labels[i].setVisible(false);
    for(let i=this.usedRewards;i<this.rewards.length;i++) this.rewards[i].setVisible(false);
  }

  // Launch from world space, then travel in the HUD so panning the map can't
  // throw an airborne coin off course. Gold has already been credited by World.
  reward(fx,r,k) {
    const s=this.scene, goal=s.goldIcon;
    if(fx.ms<260) return;
    fx.origin ??= s.worldToHud(fx.x,fx.y-r-23*k);
    const {x,y}=fx.origin;
    if (x<0 || x>720 || y<s.hudTop || y>s.hudBottom) return;
    for(let j=0;j<3;j++) {
      const t=(fx.ms-260-j*66)/500;
      if(t<0 || t>=1) continue;
      const arc=Math.sin(Math.PI*t), p=t*t;
      const px=x+(goal.x-x)*p+(j-1)*64*arc;
      const py=y+(goal.y-y)*p-86*arc;
      const img=this.rewards[this.usedRewards++] ??=s.toHud(s.add.image(0,0,'royal-items',4).setDepth(108));
      const size=32+13*arc;
      img.setVisible(true).setPosition(px,py).setAngle(340*t+j*31)
        .setDisplaySize(size*(.43+.57*Math.abs(Math.cos(t*TAU))),size);
      glint(this.shine,px-7,py+28,10,pearl,arc);
    }
    const t=(fx.ms-760)/300;
    if(t<0) return;
    const strength=Math.sin(Math.PI*t);
    this.shine.lineStyle(4,0xffec80,1-t).strokeCircle(goal.x,goal.y,27+13*t);
    for(const sign of [-1,1]) glint(this.shine,goal.x+sign*23,goal.y-sign*19,15*strength,pearl,1);
  }

  riverLight() {
    const bounds=this.scene.cameras.main.worldView;
    for(const line of this.scene.painter.water.rivers) {
      for(let j=1;j<line.length-1;j+=8) {
        const t=(this.clock/3300+j*.327)%1;
        if (t>.52) continue;
        const [x,y]=line[j], [u,v]=line[j+1];
        if (!bounds.contains(x,y)) continue;
        const a=Math.sin(t/.52*Math.PI);
        glint(this.water,x+(u-x)*t,y+(v-y)*t,10*a,0xffffff,a);
      }
    }
  }

  cityEffects(k) {
    const s = this.scene, g = this.behind, view = s.cameras.main.worldView;
    if (this.regaliaShine && !s.drag && !s.skillMode) {
      const capital=s.world.capitalOf(s.world.player);
      const phase=this.clock%3200;
      if (phase<820 && s.world.isCapital(capital) && !s.threatenedIds.has(capital.id)) {
        const r=s.cityRadius(capital);
        for (const [x,y,delay] of [[-.99,-.75,0],[.05,-1.35,260]]) {
          const a=(phase-delay)/560;
          if(a<=0 || a>=1) continue;
          const size=r*.34*Math.sin(Math.PI*a);
          glint(this.front,capital.x+x*r,capital.y+y*r,size*1.45,0xffba17,.93);
          glint(this.front,capital.x+x*r,capital.y+y*r,size,0xfffbd2,1);
        }
      }
    }
    for (const c of s.world.cities) {
      if (!view.contains(c.x,c.y)) continue;
      const target = s.skillMode==='fire' && s.world.isHostile(s.world.player,c.owner);
      const burning = c.burnUntil>s.world.time;
      const protection = s.world.protectionLeft(c);
      if (!burning && !target && !protection) continue;
      const r = s.cityRadius(c);
      if (protection) {
        const radius = r*1.26 + k * (12 + 2*Math.sin(this.clock*.005));
        const alpha = protection < 2 ? .6 + .35*Math.cos(this.clock*.014) : .92;
        g.fillStyle(0x56efff,.26).fillCircle(c.x,c.y,radius);
        g.lineStyle(9*k,0x006d95,alpha).strokeCircle(c.x,c.y,radius);
        g.lineStyle(5*k,0x75ffff,alpha).strokeCircle(c.x,c.y,radius);
        g.lineStyle(2*k,0xffffff,alpha).strokeCircle(c.x,c.y,radius+3*k);
        for (let i=0;i<3;i++) {
          const a=i*TAU/3 + this.clock*.001;
          glint(g,c.x+radius*Math.cos(a),c.y+radius*Math.sin(a),9*k,0xffffff,alpha);
        }
      }
      if (target) {
        const radius = r+(10+2*Math.sin(this.clock*.007))*k;
        for(let i=0;i<4;i++) {
          const angle=i*TAU/4+this.clock*.00055;
          for (const [width,color] of [[7,ember],[2,pearl]]) {
            g.lineStyle(width*k,color,.87).beginPath().arc(c.x,c.y,radius,angle,angle+.66,false).strokePath();
          }
        }
      }
      if (burning) {
        g.fillStyle(ember,.25).fillCircle(c.x,c.y,r+8*k);
        for (let i=0;i<8;i++) {
          const t=(this.clock/810+i*.377+c.id)%1;
          const dx=(i%2?1:-1)*(r+Math.sin(i*12+t*5)*7*k);
          const dy=(.4-t)*r*2.5;
          g.fillStyle(i%3?0xff7311:0xfff5af,1-t).fillCircle(c.x+dx,c.y+dy,(5-3*t)*k);
        }
      }
    }
  }

  draw(fx,k) {
    const {type,city,x,y,event:e,mine,ms} = fx;
    const s=this.scene, g=this.front, back=this.behind;
    const v=city && s.cityViews[city.id], r=city ? s.cityRadius(city) : 0;
    const t=ms/duration[type];
    const hit = type==='fire' ? (ms-190)/860 : t;
    if (type==='fire' && hit<0) {
      const p=-hit*860/190;
      const dx=112*p*k, dy=-k*(166*p+16);
      for (const [width,color,a] of [[33,ember,.45],[21,gold,.9],[8,pearl,1]]) {
        g.lineStyle(width*k,color,a).lineBetween(x+dx,y+dy,x+dx+52*k,y+dy-82*k);
      }
      this.sprite(5,x+dx,y+dy,76*k,0,1);
      return;
    }
    if (v && hit<.55) {
      const bounce=Math.sin(hit/.55*TAU)*(1-hit/.55);
      const squash=(type==='repelled'||type==='fire' ? .29 : -.18)*bounce;
      v.face.setScale(.5*(1+squash),.5*(1-squash));
    }
    if (type==='send') {
      wave(back,x,y,r,k,t,gold);
      return;
    }
    if (type==='clash') {
      flash(g,x,y,(mine?52:34)*k*(1-t*t),1-t*t);
      for(const sign of [-1,1]) {
        const a=sign*34*k;
        g.lineStyle(5*k,0xfff5dc,1-t).lineBetween(x-a,y+26*k,x+a,y-26*k);
      }
    } else if (type==='fire') {
      wave(back,x,y,r,k,hit,ember);
      if(hit<.36) flash(back,x,y,r+60*k,1-hit/.36);
      for (let i=0;i<5;i++) {
        const side=i%2 ? 1 : -1;
        const u=Math.max(0,hit-i*.036);
        const dx=side*(r*.9+ease(u)*(18+i*9)*k);
        const dy=(13+25*u-92*u*u-i*13)*k;
        this.sprite(5,x+dx,y+dy,(51+i*3)*(1-u)*k,side*22-16,1-hit);
      }
      if (mine) this.label(x,y-r,'−'+e.lost,'#ffb34b',k,hit);
    } else if (type==='repelled') {
      wave(back,x,y,r,k,t,0x50bfff);
      if (t<.42) flash(back,x,y,r+29*k,1-t/.42);
      if (mine) this.label(x,y-r,city.owner===s.world.player?'守住':'受阻','#c5faff',k,t);
    } else if (type==='capture') {
      const won=e.to===s.world.player;
      wave(back,x,y,r,k,t,s.colorOf(e.to));
      if (won) {
        for (let i=0;i<12;i++) {
          const a=i*TAU/12+t*.55, dx=Math.cos(a), dy=Math.sin(a);
          const span=r+(i%2?66:46)*k*ease(t);
          back.fillStyle(0xfff6a3,.74*(1-t)).fillTriangle(x,y,
            x+span*dx+dy*8*k,y+span*dy-dx*8*k,x+span*dx-dy*8*k,y+span*dy+dx*8*k);
        }
        this.reward(fx,r,k);
        this.sprite(4,x-26*k,y-r-(22+39*ease(t))*k,34*k,15*t,Math.min(1,4*(1-t)));
        this.label(x+17*k,y-r,'+'+e.bounty,'#ffed62',k,t);
      } else if (mine) this.label(x,y-r,'失守','#ff8980',k,t);
    } else {
      const up=type==='upgrade';
      wave(back,x,y,r,k,t,up ? gold : 0x2dd694);
      if (type!=='revive') this.label(x,y-r,up ? 'Lv'+e.level : '+'+e.count,up ? '#ffe856' : '#98ff9a',k,t);
    }
    // Radial sparks, drifting embers, or green reinforcement crosses.
    const n=mine ? 10 : 5;
    for(let i=0;i<n;i++) {
      const a=i*TAU/n+x*.03;
      const dist=r+(16+(i*19)%51)*k*ease(hit);
      const px=x+Math.cos(a)*dist, py=y+Math.sin(a)*dist+k*(type==='fire'?-80*hit:29*hit*hit);
      const size=(mine?10:7)*k*(1-hit*.7), alpha=1-hit*hit;
      if(type==='reinforce'||type==='revive') {
        g.lineStyle(4*k,0x19c36e,alpha).lineBetween(px-size,py,px+size,py).lineBetween(px,py-size,px,py+size);
      } else {
        glint(g,px,py,size*1.5,type==='fire'?ember:gold,alpha);
        glint(g,px,py,size,pearl,alpha);
      }
    }
  }
}
