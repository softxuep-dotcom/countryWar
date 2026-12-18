import { FONT, W, H } from '../config.js';
import { unlockAllStages } from '../save.js';
import { buttonTexture, creamPanel, dialogFrame } from './jade.js';
import { mascot } from './mascots.js';
import { cue } from '../audio.js';

export { creamPanel };

// 文字清晰度：微信包里 globalThis 是适配层的私有宿主，像素比挂在它的 window 上
export const RES = Math.min(2, globalThis.window?.devicePixelRatio || globalThis.devicePixelRatio || 1);

export function text(scene, x, y, str, style = {}) {
  return scene.add.text(x, y, str, {
    fontFamily: '"Arial Rounded MT Bold", "YouYuan", ' + FONT,
    fontSize: '24px',
    color: '#ffffff',
    resolution: RES,
    ...style,
  });
}

// 圆角按钮：容器负责显示，透明 Zone 负责点击（避免容器命中区偏移的问题）
export function button(scene, x, y, w, h, opts) {
  const {
    label, sub = '', fill = 0x5a4330, color = '#fffcee', fontSize = 27, subSize = 20, onClick,
  } = opts;
  const container = scene.add.container(x, y);
  const g = scene.add.image(0, 5, '__WHITE');
  const draw = (f = fill) => {
    const variant = typeof f === 'string' ? f : opts.variant ||
      (f === 0x8b3a1a || f === 0x7a4a14 ? 'orange' : f === 0x3a3028 ? 'muted' : f === 0x4e6b2a ? 'jade' : 'teal');
    if (variant === 'bare') { g.setVisible(false); return; }
    g.setVisible(true).setTexture(buttonTexture(scene, w, h, variant)).setDisplaySize(w,h+10);
  };
  draw();
  const labelText = text(scene, 0, sub ? -subSize*.5-3 : 0, label, {
    fontSize: `${fontSize}px`, fontStyle: 'bold', color, stroke: '#15223d', strokeThickness: Math.max(4,fontSize*.16),
    resolution: 2,
  })
    .setOrigin(0.5);
  const subText = text(scene, 0, fontSize*.5+1, sub, {
    fontSize: `${subSize}px`, fontStyle:'bold', color: '#fffbd0', stroke:'#223044', strokeThickness:3,
  }).setOrigin(0.5);
  for (const t of [labelText, subText]) if (t.width > w-30) t.setScale((w-30)/t.width);
  container.add([g, labelText, subText]);
  const zone = scene.add.zone(x, y, w, h).setInteractive({ useHandCursor: true });
  let held = null;
  const release = () => {
    held = null;
    scene.tweens.killTweensOf(container);
    scene.tweens.add({ targets: container, scale: 1, duration: 165, ease: 'Back.Out' });
  };
  zone.on('pointerdown', (pointer, lx, ly, event) => {
    event?.stopPropagation?.();
    if (held !== null) return;
    held = pointer.id;
    scene.tweens.killTweensOf(container);
    container.setScale(.95);
  });
  zone.on('pointerout', pointer => {
    if (pointer.id === held) release();
  });
  zone.on('pointerup', (pointer, lx, ly, event) => {
    if (pointer.id !== held) return;
    event?.stopPropagation?.();
    release();
    if (pointer.wasCanceled) return;
    cue('tap');
    onClick?.();
  });
  const api = {
    container, zone, g, label: labelText, sub: subText, draw, w, h,
    setDepth(d) { container.setDepth(d); zone.setDepth(d + 1); return api; },
    destroy() { scene.tweens.killTweensOf(container); container.destroy(); zone.destroy(); },
  };
  return api;
}

// 纵向铺到安全区之外，旧关卡与新大厅共用。
export function backdrop(scene) {
  const g = scene.add.graphics();
  g.fillStyle(0x075d62, 1).fillRect(-W, -H, W*3, H*3);
  return g;
}

// 一个国家球：圆 + 高光 + 国名字
export function kingdomBall(scene, x, y, r, color, name) {
  const parts = [
    scene.add.ellipse(x, y + r * 0.82, r * 2.1, r * 0.7, 0x000000, 0.3),
    scene.add.circle(x, y, r, color).setStrokeStyle(3, 0xffffff, 0.95),
    scene.add.ellipse(x - r * 0.3, y - r * 0.42, r * 0.9, r * 0.5, 0xffffff, 0.22),
    text(scene, x, y, name, { fontSize: `${Math.round(r * 0.95)}px`, fontStyle: 'bold', stroke: '#1a120b', strokeThickness: 5 })
      .setOrigin(0.5),
  ];
  return parts;
}

// 设计分辨率固定 720×1280。屏幕比例不同（刘海屏、电脑窗口）时画布用 EXPAND 铺满屏幕，
// 再把主相机视口放在正中，四周露出底色。所有场景在 create() 开头调用。
// 注意：读指针坐标要用 pointer.worldX / worldY（已扣掉视口偏移）。
// 微信右上角胶囊按钮的下沿（换算成游戏坐标）；网页版为 0
function safeTop(scene) {
  const mini = globalThis.__LIEGUO_MINIGAME__;
  const cap = mini?.capsule;
  const ww = mini?.info?.windowWidth;
  if (!cap || !ww || !(cap.bottom > 0)) return 0;
  return (cap.bottom + 6) * (scene.scale.width / ww);
}

// 计算 720×1280 设计区在当前画布中的视口与缩放，供 fitCamera 和大地图双相机复用
export function computeDesignRect(scene) {
  const sw = scene.scale.width;
  const sh = scene.scale.height;
  const top = Math.max(0, Math.min(safeTop(scene), sh * 0.12));
  const room = Math.max((sh - H) / 2, 0);
  if (room >= top) {
    return { vx: Math.max(0, Math.round((sw - W) / 2)), vy: Math.round(room), vw: W, vh: H, zoom: 1 };
  }
  const z = Math.min(1, sw / W, (sh - top) / H);
  const vw = Math.round(W * z);
  const vh = Math.round(H * z);
  return { vx: Math.round((sw - vw) / 2), vy: Math.round(top + (sh - top - vh) / 2), vw, vh, zoom: z };
}

// 控件位于安全区，背景继续延伸到屏幕四边。
export function fitCamera(scene, cam = null) {
  const apply = () => {
    const c = cam || scene.cameras.main;
    const { width, height } = scene.scale;
    const top = Math.max(0, Math.min(safeTop(scene), height * 0.12));
    const zoom = Math.min(width / W, (height - top) / H);
    scene.designHeight = (height + top) / zoom;
    c.setViewport(0, 0, width, height);
    c.setBackgroundColor(0x075d62);
    c.setZoom(zoom);
    c.centerOn(W / 2, H / 2 - top / (2 * zoom));
  };
  apply();
  scene.scale.on('resize', apply);
  scene.events.once('shutdown', () => scene.scale.off('resize', apply));
}

export function notice(scene,s,ms=1600,y=H-220,big=false,depth=900) {
  const t=text(scene,0,0,s,{
    fontSize: big ? '40px' : '25px', color:big?'#ffef99':'#fffdf2',fontStyle:'bold',
    stroke:'#122746',strokeThickness:big?7:4,align:'center',resolution:2,
    wordWrap:{width:W-126,useAdvancedWrap:true},
  }).setOrigin(.5);
  const w=t.width+56, h=t.height+28;
  const g=scene.add.graphics();
  g.fillStyle(0x11243f,.34).fillRoundedRect(-w/2,-h/2+5,w,h,h/2);
  g.fillStyle(0x064f54,.96).fillRoundedRect(-w/2,-h/2,w,h,h/2);
  g.lineStyle(3,0xffdf83).strokeRoundedRect(-w/2,-h/2,w,h,h/2);
  const tip=scene.add.container(W/2,y+10,[g,t]).setDepth(depth);
  scene.toHud?.(tip);
  scene.tweens.add({targets:tip,y,duration:160,ease:'Back.Out'});
  scene.tweens.add({targets:tip,alpha:0,delay:ms,duration:300,onComplete:()=>tip.destroy()});
  tip.once('destroy',()=>scene.tweens.killTweensOf(tip));
  return tip;
}

export function toast(scene,s,ms=1600,y=H-220) {
  scene.__toast?.destroy();
  const tip=notice(scene,s,ms,y);
  scene.__toast=tip;
  tip.once('destroy',()=>{ if (scene.__toast===tip) scene.__toast=null; });
  return tip;
}

// 捷报的光芒、纸花只在结算时生成，退出弹窗即清理。
function celebration(scene,x,y,depth,push) {
  const rays=push(scene.add.graphics().setPosition(x,y).setDepth(depth));
  const tau=Math.PI*2;
  for (let i=0;i<20;i++) {
    const a=i*tau/20, r=i%2?167:205;
    rays.fillStyle(i%2?0xffc836:0xfff2a4,i%2?.19:.28)
      .fillTriangle(0,0,Math.cos(a-.086)*r,Math.sin(a-.086)*r,Math.cos(a+.086)*r,Math.sin(a+.086)*r);
  }
  if (globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  scene.tweens.add({targets:rays,angle:360,duration:38000,repeat:-1});
  rays.once('destroy',()=>scene.tweens.killTweensOf(rays));
  const colors=[0xffd34d,0xff835a,0x5cecc6,0xfff8ac];
  for (let i=0;i<24;i++) {
    const side=i%2?1:-1;
    const flake=push(scene.add.rectangle(x+side*68,y+22,9+i%4,16+i%5,colors[(i+(i>>2))%4]).setDepth(depth));
    scene.tweens.add({targets:flake,x:x+side*(152+(i*43)%220),duration:1380,ease:'Cubic.Out',delay:16*i});
    scene.tweens.add({targets:flake,y:y-42-(i*23)%108,duration:270+i%5*40,ease:'Quad.Out',delay:16*i,onComplete:()=>{
      scene.tweens.add({targets:flake,y:y+600,duration:980,ease:'Quad.In'});
    }});
    scene.tweens.add({targets:flake,angle:side*(550+21*i),alpha:0,duration:1550,delay:16*i});
    flake.once('destroy',()=>scene.tweens.killTweensOf(flake));
  }
}
function crest(scene, x, y, win, depth) {
  const base=scene.add.graphics();
  const color=scene.colorOf(scene.world.player);
  for (const side of [-1,1]) {
    for(let i=0;i<3;i++){
      base.fillStyle(i===1?0xffbe2a:0xffef8a).fillTriangle(side*(55+i*12),-10+24*i,side*(104-i*8),-28+29*i,side*(69-i*7),9+23*i);
    }
  }
  base.fillStyle(0x302535).fillCircle(0,0,64);
  base.fillStyle(0xffce3d).fillCircle(0,0,61);
  base.fillStyle(0xfff6cb).fillCircle(0,0,57);
  base.fillStyle(0x10696e).fillCircle(0,0,52);
  const face=scene.add.image(0,0,mascot(scene,color,true,win?'happy':'alert')).setScale(50/69);
  const badge=scene.add.container(x,y,[base,face]).setDepth(depth);
  scene.tweens.add({targets:badge,scale:{from:.75,to:1},ease:'Back.Out',duration:310});
  badge.once('destroy',()=>scene.tweens.killTweensOf(badge));
  return badge;
}

// Text and buttons are laid out together so long notices remain inside the safe area.
export function showModal(scene, {
  title, tone='gold', lines=[], buttons=[], width=580, depth=200, stats=[], result=null, guide=false, switches=[],
  earnings=0, rewardDetail='',
}) {
  const objects=[];
  const push=obj=>{objects.push(obj);return obj;};
  const block=push(scene.add.rectangle(W/2,H/2,W*3,H*3,0x07162e,.62).setDepth(depth).setInteractive());
  block.on('pointerdown',(p,x,y,event)=>event.stopPropagation());
  block.on('pointerup',(p,x,y,event)=>event.stopPropagation());
  const g=push(scene.add.graphics().setDepth(depth+1));
  const x=(W-width)/2;
  const titleT=push(text(scene,W/2,0,title,{
    fontSize: '45px',fontStyle:'bold',color:'#fffcea',stroke:'#112840',strokeThickness:7,resolution:2,
  }).setOrigin(.5).setDepth(depth+2));
  if (titleT.width>width-190) titleT.setScale((width-190)/titleT.width);

  const items=buttons.map(b=>Array.isArray(b)?{label:b[0],onClick:b[1]}:b);
  const gap=15;
  const bh=items.length>4?77:84;
  const footerH=items.length*(bh+gap)-gap+40+(switches.length ? 110 : 0);
  const bodyStart=(stats.length?207:96)+(earnings>0 ? 105 : 0);
  const parts=lines.map((line,i)=>{
    const emphasis = line.startsWith('刀币') || line.startsWith('本关刀币');
    const detail=push(text(scene,guide?x+104:W/2,0,line,{
      fontSize:emphasis?'30px':'25px',fontStyle:'bold',align:guide?'left':'center',
      color:emphasis?'#a55312':'#30405a',lineSpacing:6,wordWrap:{width:width-(guide?144:82),useAdvancedWrap:true},
    }).setOrigin(guide?0:.5,0).setDepth(depth+2));
    if (guide) {
      const mark=push(text(scene,x+66,0,String(i+1),{
        fontSize:'25px',fontStyle:'bold',color:'#fffddb',
      }).setOrigin(.5).setDepth(depth+2));
      return {detail,mark};
    }
    return {detail};
  });
  const crestH=result?126:0;
  const rowGap=guide?28:12;
  const rawHeight=parts.reduce((sum,{detail})=>sum+detail.height+rowGap,0);
  const scale= Math.min(1, (H-128-crestH-bodyStart-footerH)/Math.max(1,rawHeight));
  const bodyH=parts.length?rawHeight*scale+19:0;
  const ph=bodyStart+bodyH+footerH;
  const top=Math.round((H-ph+crestH)/2);
  if(result==='win') celebration(scene,W/2,top-79,depth,push);
  if(result) push(crest(scene,W/2,top-79,result==='win',depth+1));
  dialogFrame(g,x,top,width,ph,tone);
  titleT.y=top+21;
  if (stats.length) {
    const sw=(width-66)/stats.length;
    g.fillStyle(0xffeabb).fillRoundedRect(x+33,top+89,width-66,95,23);
    for(const [i,[name,value]] of stats.entries()){
      const left=x+33+i*sw;
      if(i) g.lineStyle(2,0xe2c089).lineBetween(left,top+105,left,top+168);
      push(text(scene,left+sw/2,top+113,name,{fontSize:'21px',fontStyle:'bold',color:'#775331'}).setDepth(depth+2).setOrigin(.5));
      const v=push(text(scene,left+sw/2,top+153,String(value),{
        fontSize:'34px',fontStyle:'bold',color:'#065e60',resolution:2,
      }).setDepth(depth+2).setOrigin(.5));
      if(v.width>sw-12) v.setScale((sw-12)/v.width);
    }
  }
  if (earnings>0) {
    const cy=top+248;
    g.fillStyle(0x98522b).fillRoundedRect(x+32,cy-46,width-64,94,26);
    g.fillStyle(0xffd879).fillRoundedRect(x+35,cy-43,width-70,87,24);
    g.fillStyle(0xfff2af).fillRoundedRect(x+39,cy-39,width-78,34,18);
    const coin=push(scene.add.image(x+85,cy,'royal-items',4).setDisplaySize(76,76).setDepth(depth+2));
    scene.tweens.add({targets:coin,angle:{from:-40,to:8},ease:'Back.Out',duration:530});
    coin.once('destroy',()=>scene.tweens.killTweensOf(coin));
    const amount=push(text(scene,x+132,cy,'+'+earnings,{
      fontSize:'47px',fontStyle:'bold',color:'#fffdeb',stroke:'#99400a',strokeThickness:8,
    }).setDepth(depth+2).setOrigin(0,.5));
    amount.setScale(Math.min(1,155/amount.width));
    const rewardLabel=push(text(scene,x+width-59,cy-(rewardDetail?16:0),'获得刀币',{
      fontSize:'27px',fontStyle:'bold',color:'#793614',
    }).setDepth(depth+2).setOrigin(1,.5));
    if (rewardDetail) {
      const detail=push(text(scene,rewardLabel.x,cy+18,rewardDetail,{
        fontSize:'22px',fontStyle:'bold',color:'#983e13',
      }).setDepth(depth+2).setOrigin(1,.5));
      detail.setScale(Math.min(1,(width-344)/detail.width));
    }
  }
  let y=top+bodyStart;
  for (const {detail,mark} of parts) {
    detail.setScale(scale);
    detail.y=y;
    if(mark){
      mark.y=y+detail.displayHeight/2;
      g.fillStyle(0x087e75).fillCircle(mark.x,mark.y,20);
      g.lineStyle(3,0xffcc46).strokeCircle(mark.x,mark.y,21);
    }
    y+=detail.displayHeight+rowGap*scale;
  }
  y=top+ph-footerH;
  if (switches.length) {
    const sw=(width-82)/switches.length;
    switches.forEach(({label,enabled,toggle},i)=>{
      const variant=()=>enabled?'jade':'muted';
      const b=push(button(scene,x+41+(i+.5)*sw,y+42,sw-10,84,{
        label,sub:enabled?'已开启':'已关闭',fontSize:27,subSize:21,variant:variant(),
        onClick:()=>{
          enabled=!enabled;
          toggle(enabled);
          b.draw(variant());
          b.sub.setText(enabled?'已开启':'已关闭');
        }
      }).setDepth(depth+3));
    });
    y+=110;
  }
  const made=items.map(it=>{
    const variant=it.variant || (it.primary?'orange':it.ad?'jade':'teal');
    const btn=push(button(scene,W/2,y+bh/2,width-106,bh,{
      label:it.ad?'▶  '+it.label:it.label, fontSize:it.primary?33:28, onClick:it.onClick,variant,
    }).setDepth(depth+3));
    y+=bh+gap;
    return btn;
  });
  scene.toHud?.(objects);
  scene.tweens.add({targets:block,alpha:{from:0,to:1},duration:125});
  return {
    title: titleT,
    buttons: made,
    objs: objects,
    destroy() {
      scene.tweens.killTweensOf(block);
      for(const o of objects.splice(0)) o.destroy();
    },
  };
}

export function coinBadge(scene,x,y,amount,depth=50) {
  const g=scene.add.graphics().setDepth(depth);
  const coin=scene.add.image(0,y,'royal-items',4).setDisplaySize(52,52).setDepth(depth);
  const t=text(scene,x-18,y,'',{fontSize:'28px',fontStyle:'bold',color:'#fffed6',stroke:'#102843',strokeThickness:4}).setOrigin(1,.5).setDepth(depth);
  const setValue=n=>{
    t.setText('刀币 '+n);
    const cx=x-t.width-51;
    g.clear();
    g.fillStyle(0x154052,.95).fillRoundedRect(cx-26,y-26,x-cx+26,52,26);
    g.lineStyle(2,0xffdd83).strokeRoundedRect(cx-26,y-26,x-cx+26,52,26);
    coin.x=cx;
  };
  setValue(amount);
  return {setValue,text:t,g,coin};
}

// 仅显式开启的开发调试会话允许跳关。
export function attachUnlockCorner(scene, onUnlock) {
  if (!import.meta.env.DEV || new URLSearchParams(globalThis.location?.search || '').get('debug') !== '1') return;
  const zone = scene.add.zone(44, 30, 88, 60).setDepth(500).setInteractive({ useHandCursor: true });
  scene.toHud?.(zone);
  zone.on('pointerdown', (p, lx, ly, ev) => {
    ev?.stopPropagation?.();
    unlockAllStages();
    if (onUnlock) onUnlock();
    else toast(scene, '已解锁全部关卡');
  });
  return zone;
}
