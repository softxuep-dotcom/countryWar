import { FONT, W, H } from '../config.js';
import { unlockAllStages } from '../save.js';
import { buttonTexture, creamPanel, inks, titleRule } from './jade.js';
import { mascot } from './mascots.js';
import { cue } from '../audio.js';

export { creamPanel };

// 文字清晰度：微信包里 globalThis 是适配层的私有宿主，像素比挂在它的 window 上
export const RES = Math.min(2, globalThis.window?.devicePixelRatio || globalThis.devicePixelRatio || 1);

export function text(scene, x, y, str, style = {}) {
  return scene.add.text(x, y, str, {
    fontFamily: FONT,
    fontSize: '24px',
    color: '#ffffff',
    resolution: RES,
    ...style,
  });
}

// 圆角按钮：容器负责显示，透明 Zone 负责点击（避免容器命中区偏移的问题）
export function button(scene, x, y, w, h, opts) {
  const {
    label, sub = '', fill = 0x5a4330, color, fontSize = 27, subSize = 20, onClick,
  } = opts;
  const container = scene.add.container(x, y);
  const g = scene.add.image(0, 5, '__WHITE');
  const labelText = text(scene, 0, sub ? -subSize*.5-5 : 0, label, {
    fontSize: fontSize+'px', fontStyle:'bold', resolution:2,
  }).setOrigin(.5);
  const subText = text(scene, 0, fontSize*.5+5, sub, {
    fontSize: subSize+'px', resolution:2,
  }).setOrigin(.5);
  const draw = (f = fill) => {
    const variant = typeof f === 'string' ? f : opts.variant ||
      (f === 0x8b3a1a || f === 0x7a4a14 ? 'orange' : f === 0x3a3028 ? 'muted' : f === 0x4e6b2a ? 'jade' : 'teal');
    if (variant === 'bare' || variant === 'quietDanger') {
      g.setVisible(false);
      labelText.setColor(color || (variant==='quietDanger'?'#aa382d':'#214855'));
      return;
    }
    const palette = inks[variant] || inks.teal;
    labelText.setColor(color || palette.text);
    subText.setColor(palette.sub);
    g.setVisible(true).setTexture(buttonTexture(scene, w, h, variant)).setDisplaySize(w,h+10);
  };
  draw();
  for (const t of [labelText, subText]) if (t.width > w-24) t.setScale((w-24)/t.width);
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
    align:'center',resolution:2,
    wordWrap:{width:W-126,useAdvancedWrap:true},
  }).setOrigin(.5);
  const w=t.width+56, h=t.height+28;
  const g=scene.add.graphics();
  g.fillStyle(0x082632,.23).fillRoundedRect(-w/2,-h/2+5,w,h,17);
  g.fillStyle(0x123743,.97).fillRoundedRect(-w/2,-h/2,w,h,17);
  const tip=scene.add.container(W/2,y,[g,t]).setDepth(depth);
  scene.toHud?.(tip);
  scene.tweens.add({targets:tip,scale:{from:.94,to:1},duration:160,ease:'Back.Out'});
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
  base.fillStyle(win?0xf5b245:0x9bb5b2).fillCircle(0,0,62);
  base.fillStyle(0xfff8e9).fillCircle(0,0,57);
  const face=scene.add.image(0,0,mascot(scene,color,true,win?'happy':'alert',scene.skin)).setScale(50/69);
  const badge=scene.add.container(x,y,[base,face]).setDepth(depth);
  scene.tweens.add({targets:badge,scale:{from:.75,to:1},ease:'Back.Out',duration:310});
  badge.once('destroy',()=>scene.tweens.killTweensOf(badge));
  return badge;
}


// 确认框将取消放左侧，长主操作独占一行。返回数组保留调用者传入的顺序。
function actionRows(items) {
  if (items.length===2 && items.every(b=>!b.ad && b.label.length<=7)) {
    const reverse=items[0].variant==='danger' || (items[0].primary && !items[1].variant);
    return [{indices:reverse?[1,0]:[0,1],h:84}];
  }
  const short=b=>b && !b.primary && !b.ad && (!b.variant || b.variant==='jade') && b.label.length<=9;
  const rows=[];
  for (let i=0;i<items.length;i++) {
    const item=items[i], next=items[i+1];
    const pair=short(item) && short(next);
    rows.push({indices:pair?[i,i+1]:[i], h:item.primary?88:74});
    if(pair) i++;
  }
  return rows;
}

function toggleControl(scene,x,y,w,{label,enabled,toggle}) {
  const b=button(scene,x,y,w,106,{
    label,variant:'bare',fontSize:25,onClick:()=>{
      enabled=!enabled;
      toggle(enabled);
      paint(true);
    },
  });
  b.label.y=-29;
  const rail=scene.add.graphics();
  const dot=scene.add.circle(0,20,18,0xfffdf6);
  b.container.add([rail,dot]);
  function paint(animate) {
    rail.clear().fillStyle(enabled?0x107965:0x94a3a0).fillRoundedRect(-44,-3,88,46,23);
    const target=enabled?21:-21;
    scene.tweens.killTweensOf(dot);
    if(animate) scene.tweens.add({targets:dot,x:target,duration:130,ease:'Sine.Out'});
    else dot.x=target;
  }
  dot.once('destroy',()=>scene.tweens.killTweensOf(dot));
  paint(false);
  return b;
}

export function showModal(scene, {
  title, tone='gold', lines=[], buttons=[], width=580, depth=200, stats=[], result=null, guide=false, switches=[],
  earnings=0, rewardDetail='', unlocks=[],
}) {
  const objects=[];
  const push=obj=>{objects.push(obj);return obj;};
  const block=push(scene.add.rectangle(W/2,H/2,W*6,H*4,0x061f2c,.71).setDepth(depth).setInteractive());
  for(const event of ['pointerdown','pointerup']) block.on(event,(p,x,y,ev)=>ev.stopPropagation());
  const g=push(scene.add.graphics().setDepth(depth+1));
  const x=(W-width)/2, left=x+34, inner=width-68;
  const caption=(cx,cy,txt,sz,color,style={})=>push(text(scene,cx,cy,txt,{
    fontSize:sz+'px',fontStyle:'bold',color,resolution:2,...style,
  }).setOrigin(.5).setDepth(depth+2));
  const titleT=caption(W/2,0,title,42,tone==='red'?'#a5352a':'#143c48');
  titleT.setScale(Math.min(1,(inner-65)/titleT.width));
  const items=buttons.map(b=>Array.isArray(b)?{label:b[0],onClick:b[1]}:b);
  const rows=actionRows(items);
  const footerH=rows.reduce((sum,row)=>sum+row.h+18,0)+20+(switches.length?135:0);
  const rewardsY=116+(stats.length?108:0)+(earnings>0?100:0);
  const bodyStart=rewardsY+unlocks.length*104;
  const parts=lines.map((line,i)=>{
    const detail=caption(guide?left+56:W/2,0,line,25,'#33525a',{
      fontStyle:'normal',align:guide?'left':'center',lineSpacing:7,
      wordWrap:{width:inner-(guide?62:4),useAdvancedWrap:true},
    }).setOrigin(guide?0:.5,0);
    const mark=guide?caption(left+20,0,String(i+1),23,'#fffaf0'):null;
    return {detail,mark};
  });
  const crestH=result?106:0;
  const rowGap=guide?27:12;
  const rawHeight=parts.reduce((sum,{detail})=>sum+detail.height+rowGap,0);
  const scale=Math.min(1,(H-118-crestH-bodyStart-footerH)/Math.max(1,rawHeight));
  const bodyH=parts.length?rawHeight*scale+17:5;
  const ph=bodyStart+bodyH+footerH;
  const top=Math.round((H-ph+crestH)/2);
  if(result==='win') celebration(scene,W/2,top-43,depth,push);
  if(result) push(crest(scene,W/2,top-43,result==='win',depth+2));
  creamPanel(g,x,top,width,ph,30);
  titleT.y=top+61;
  titleRule(g,W/2,titleT.y,titleT.displayWidth/2+27,inner/2-14);
  if (stats.length) {
    const sw=inner/stats.length;
    g.fillStyle(0xe8eee4).fillRoundedRect(left,top+104,inner,96,17);
    for(const [i,[name,value]] of stats.entries()){
      const sx=left+i*sw;
      if(i) g.lineStyle(2,0xc4d5c9).lineBetween(sx,top+122,sx,top+182);
      caption(sx+sw/2,top+131,name,21,'#526865');
      const v=caption(sx+sw/2,top+170,String(value),33,'#115e54');
      if(v.width>sw-12) v.setScale((sw-12)/v.width);
    }
  }
  if (earnings>0) {
    const cy=top+rewardsY-68;
    g.fillStyle(0xffe6ac).fillRoundedRect(left,cy-44,inner,88,17);
    const coin=push(scene.add.image(left+51,cy,'royal-items',4).setDisplaySize(69,69).setDepth(depth+2));
    scene.tweens.add({targets:coin,angle:{from:-40,to:8},ease:'Back.Out',duration:530});
    coin.once('destroy',()=>scene.tweens.killTweensOf(coin));
    const amount=caption(left+94,cy,'+'+earnings,43,'#793c19').setOrigin(0,.5);
    amount.setScale(Math.min(1,148/amount.width));
    caption(left+inner-24,cy-(rewardDetail?16:0),'获得刀币',26,'#653816').setOrigin(1,.5);
    if (rewardDetail) {
      const detail=caption(left+inner-24,cy+18,rewardDetail,21,'#885328').setOrigin(1,.5);
      detail.setScale(Math.min(1,(inner-278)/detail.width));
    }
  }
  unlocks.forEach(({title,note,icon,equipped,equip},i)=>{
    const cy=top+rewardsY+104*i+34;
    g.fillStyle(0x183d49).fillRoundedRect(left,cy-46,inner,92,17);
    push(scene.add.container(left+58,cy,[icon()]).setDepth(depth+2));
    caption(left+118,cy-18,note,21,'#bddbd0').setOrigin(0,.5);
    caption(left+118,cy+15,title,28,'#ffdc8b').setOrigin(0,.5);
    const worn=caption(left+inner-86,cy,'已装备',25,'#acf3ce').setVisible(equipped);
    if(equipped) return;
    const wear=push(button(scene,left+inner-86,cy-2,134,64,{
      label:'装备',fontSize:26,variant:'teal',
      onClick:()=>{
        if(!equip()) return;
        wear.zone.disableInteractive();
        wear.container.setVisible(false);
        worn.setVisible(true);
      },
    }).setDepth(depth+3));
  });
  let y=top+bodyStart;
  for (const {detail,mark} of parts) {
    detail.setScale(scale);
    detail.y=y;
    if(mark){
      mark.y=y+detail.displayHeight/2;
      g.fillStyle(0x107965).fillCircle(mark.x,mark.y,19);
    }
    y+=detail.displayHeight+rowGap*scale;
  }
  y=top+ph-footerH;
  if (switches.length) {
    const sw=inner/switches.length;
    g.lineStyle(2,0xe7dbc1).lineBetween(left,y-8,left+inner,y-8);
    switches.forEach((swItem,i)=>{
      push(toggleControl(scene,left+(i+.5)*sw,y+51,sw,swItem).setDepth(depth+3));
    });
    y+=135;
  }
  const made=[];
  for(const {indices,h} of rows) {
    const w=(inner+16)/indices.length-16;
    indices.forEach((index,col)=>{
      const it=items[index];
      const variant=it.variant || (it.primary?'orange':it.ad?'jade':'teal');
      const btn=push(button(scene,left+w/2+(w+16)*col,y+h/2,w,h,{
        label:it.ad?'▶  '+it.label:it.label, fontSize:it.primary && indices.length===1?32:27, onClick:it.onClick,variant,
      }).setDepth(depth+3));
      made[index]=btn;
    });
    y+=h+18;
  }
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
  const coin=scene.add.image(0,y,'royal-items',4).setDisplaySize(47,47).setDepth(depth);
  const t=text(scene,x-20,y,'',{fontSize:'29px',fontStyle:'bold',color:'#fff8e6',resolution:2}).setOrigin(1,.5).setDepth(depth);
  const setValue=n=>{
    t.setText('刀币  '+n).setScale(1);
    if(t.width>125) t.setScale(125/t.width);
    const cx=x-t.displayWidth-51;
    g.clear().fillStyle(0x103543,.9).fillRoundedRect(cx-32,y-31,x-cx+32,62,18);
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
