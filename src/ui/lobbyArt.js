import { W, H, ADS } from '../config.js';
import { text, button, fitCamera, coinBadge, toast, showModal } from './widgets.js';
import { stickerFace, royalFlag } from './stickerBattle.js';
import { mascot as paintedBall } from './mascots.js';
import { titleRule } from './jade.js';
import { flagView } from './cosmetics.js';
import { loadProfile } from '../save.js';
import { cue } from '../audio.js';
import { rewardedAvailable, showRewarded } from './ads.js';

import { tint } from '../data/themes.js';
export { tint };
const ink = '#0e303d';

export function label(scene,x,y,value,size,fill='#fffef4',outline=ink) {
  return text(scene,x,y,value,{fontSize:size+'px',fontStyle:'bold',color:fill,resolution:2,
    shadow:outline ? {offsetY:2,color:outline,blur:5,fill:true} : undefined
  }).setOrigin(.5);
}

// Whole-card touch targets use release-to-commit. A drag away cancels the tap.
export function tap(scene, target, x,y,w,h, action) {
  const zone=scene.add.zone(x,y,w,h).setInteractive({useHandCursor:true});
  const scale=target.scaleX;
  let pressed=null;
  function reset() {
    pressed=null;
    target.setScale(scale);
  }
  zone.on('pointerdown',p=>{
    pressed=p.id;
    target.setScale(scale*.962);
  }).on('pointerout',p=>{ if(pressed===p.id) reset(); }).on('pointerup',p=>{
    if(pressed !== p.id) return;
    reset();
    const moved=Math.hypot(p.x-p.downX,p.y-p.downY)/scene.cameras.main.zoom;
    if(!p.wasCanceled && moved<30) { cue('tap'); action(); }
  });
  return zone;
}

export function mascot(scene,x,y,r,k,{skin='plain',flag=null,king=true,mood='happy'}={}) {
  const cont=scene.add.container(x,y);
  const color=tint(k), scale=r/(king?34:24);
  cont.add(scene.add.ellipse(1,r*.9,r*1.97,r*.39,0x14233f,.21));
  const painted=scene.textures.exists('royal-items');
  const face=painted ? paintedBall(scene,color,king,mood,skin) : stickerFace(scene,king,mood);
  if(!painted) cont.add(scene.add.circle(0,0,r,color).setStrokeStyle(r*.27,0xfffff7));
  const extent=(painted ? scene.textures.getFrame(face).width/2 : 112)*scale;
  cont.add(scene.add.image(0,0,face).setDisplaySize(extent,extent));
  if(flag) cont.add(flag==='plain' ? royalFlag(scene,color,k.name).setScale(scale*.83)
    : flagView(scene,r*.96,r*.46,r*1.14,color,flag,k.name));
  return cont;
}

export function backdrop(scene, dim=false) {
  fitCamera(scene);
  if(scene.textures.exists('royal-landscape')) {
    const landscape=scene.add.image(W/2,H/2,'royal-landscape');
    const fit=()=>{
      const zoom=Math.max(1,(scene.designHeight || H)/H,scene.scale.width/(scene.cameras.main.zoom*W));
      landscape.setDisplaySize(W*zoom,H*zoom);
    };
    fit();
    scene.scale.on('resize',fit);
    scene.events.once('shutdown',()=>scene.scale.off('resize',fit));
  } else {
    const g=scene.add.graphics();
    g.fillStyle(0x72dbff).fillRect(0,0,W,H);
    for(let i=0;i<7;i++) g.fillStyle(i%2?0x65d498:0x55bf93).fillCircle(i*146-70,H+100,670-i%3*75);
  }
  if(dim) scene.add.rectangle(W/2,H/2,W*6,H*3,0x0a3344,.53);
}

export function header(scene,title,back) {
  backdrop(scene,true);
  const backButton=button(scene,94,102,130,72,{label:'返回',variant:'ink',fontSize:27,onClick:back});
  backButton.label.x=13;
  const arrow=scene.add.graphics();
  arrow.lineStyle(4,0xfff8e9).beginPath().moveTo(-33,-13).lineTo(-46,0).lineTo(-33,13).strokePath();
  backButton.container.add(arrow);
  const heading=label(scene,W/2,101,title.replace(/\s/g,''),45,'#fff8e5');
  titleRule(scene.add.graphics(),W/2,101,heading.width/2+20,109,0xffd07b);
  return coinBadge(scene,690,102,loadProfile().coins);
}

export function sparkles(scene,positions) {
  const animate=!globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  for(const [x,y,r] of positions) {
    const s=scene.add.graphics().setPosition(x,y);
    const points=Array.from({length:8},(_,i)=>({x:Math.cos(i*Math.PI/4)*r*(i%2 ? .33 : .84),y:Math.sin(i*Math.PI/4)*r*(i%2 ? .33 : 1.25)}));
    s.fillStyle(0xfff988).fillPoints(points,true).lineStyle(2.5,0xffffff).strokePoints(points,true,true);
    if(animate) scene.tweens.add({targets:s,scale:.46,alpha:.33,duration:740+x%391,yoyo:true,repeat:-1,ease:'Sine.inOut'});
  }
}

// Original lettering. Layer the silhouette first so the two glyphs share one die-cut border.
export function crest(scene,x,y) {
  const key='lobby-crest';
  if(!scene.textures.exists(key)) {
    const tex=scene.textures.createCanvas(key,1100,560);
    const c=tex.getContext();
    c.scale(2,2);c.translate(0,9);
    c.lineCap='round';c.lineJoin='round';
    const gold=c.createLinearGradient(0,-94,0,95);
    for(const [i,col] of [[0,'#fffada'],[.52,'#ffe388'],[1,'#ffb539']])gold.addColorStop(i,col);
    function glyph(l) {
      c.save();c.translate(l?159:389,124);c.rotate(l?-.102:.092);
      const paths=l ? [
        [[-95,-77],[-2,-82]], [[-46,-70],[-68,-13],[-99,17]],
        [[-57,-32],[-9,-34],[-11,18,-48,55,-89,80]], [[-66,9],[-48,32]],
        [[33,-58],[31,30]], [[89,-84],[87,69],[81,82,51,76]]
      ] : [
        [[-88,79],[-88,-75],[-72,-84],[90,-80],[92,76],[-88,77]],
        [[-46,-42],[46,-42]],[[0,-38],[0,35]],[[-37,-5],[39,-5]],
        [[-45,38],[50,38]],[[42,15],[47,20]]
      ];
      paths.forEach((pts,i)=>{
        c.beginPath();
        for(const p of pts) {
          if(p.length===6)c.bezierCurveTo(...p);
          else if(p.length===4)c.quadraticCurveTo(...p);
          else if(p===pts[0])c.moveTo(...p);else c.lineTo(...p);
        }
        c.lineWidth=(l?(i===3?18:29):(i===0?28:i===5?11:19))+extra;
        c.stroke();
      });
      c.restore();
    }
    let extra;
    for(const [dy,expand,col] of [[5,42,'#fff8dd'],[9,28,'#133442'],[1,28,'#133442'],[5,9,'#9c431d'],[0,0,gold]]) {
      extra=expand;c.save();c.translate(0,dy);c.strokeStyle=col;glyph(true);glyph(false);c.restore();
    }
    tex.refresh();
  }
  return scene.add.image(x,y,key).setDisplaySize(538,274);
}

// 援兵只沿着本次备战和换装页面传递。取消覆盖保留援兵，正式出征时消耗。
export function deploy(scene,{y,ad,adX=W/2,adWidth=482,warning,onStart,objects=[],depth=0,deployment={}}) {
  let busy=false;
  const start=()=>{
    const bonus=ad && deployment.reinforced ? ADS.startBonus : 0;
    deployment.reinforced=false;
    onStart(bonus,!!deployment.rewardedThisGame);
  };
  const add=o=>{objects.push(o.setDepth(depth));return o;};
  if(ad && (deployment.reinforced || rewardedAvailable())) {
    const showReinforced=()=>{
      b.label.setText('都城已增援 +'+ADS.startBonus);
      b.draw('jade');
    };
    const b=add(button(scene,adX,y-174,adWidth,74,{label:'看广告领 '+ADS.startBonus+' 名援兵',fontSize:28,variant:'teal',
      onClick:async()=>{
        if(busy||deployment.reinforced) return;
        busy=true;
        deployment.rewardedThisGame=true;
        const ok=await showRewarded(scene,'start');
        busy=false;
        if(!b.label.scene) return;
        if(!ok){
          if(!rewardedAvailable()){
            b.label.setText('暂无法增援，可直接出征');
            b.draw('muted');
            b.zone.disableInteractive();
          } else toast(scene,'广告未完成，仍可直接出征');
          return;
        }
        deployment.reinforced=true;
        showReinforced();
      }}));
    if(deployment.reinforced) showReinforced();
  } else if(!ad) {
    add(label(scene,W/2,y-148,'从我方城池拖向敌城，松手派兵',27,'#225967',null));
  }
  if(warning) add(label(scene,W/2,y-90,warning,25,depth?'#ad392c':'#fff3cc',depth?null:ink));
  add(button(scene,W/2,y,512,106,{label:'出征',fontSize:46,variant:'orange',onClick:()=>{
    if (busy) return;
    busy=true;
    if (!warning) return start();
    const modal=showModal(scene,{
      title:'开始新战役？',tone:'red',depth:450,
      lines:[warning,'之前的战役进度将无法恢复。'],
      buttons:[
        {label:'保留存档',primary:true,onClick:()=>{busy=false;modal.destroy();}},
        {label:'确认覆盖并出征',variant:'danger',onClick:start},
      ],
    });
  }}));
}
