import { mascot } from './mascots.js';
import { text } from './widgets.js';
const ink = '#141534', milk = '#fffdf4', gold = '#ffcf27';
const tau = Math.PI*2;
const css = n => '#' + n.toString(16).padStart(6,'0');

function paint(c, fill, line, width) {
  if (fill) { c.fillStyle=fill; c.fill(); }
  if (line) { c.strokeStyle=line; c.lineWidth=width; c.stroke(); }
}
function oval(c,x,y,rx,ry,fill,line,width=2) {
  c.beginPath(); c.ellipse(x,y,rx,ry,0,0,tau); paint(c,fill,line,width);
}
function path(c,points,fill,line,width=2) {
  c.beginPath();
  for (const p of points) {
    if (p.length===6) c.bezierCurveTo(...p);
    else if (p.length===4) c.quadraticCurveTo(...p);
    else if (p===points[0]) c.moveTo(...p);
    else c.lineTo(...p);
  }
  if (fill) c.closePath();
  paint(c,fill,line,width);
}
function pill(c,x,y,w,h,fill,line,width=2) {
  const r=h/2;
  c.beginPath(); c.arc(x+w-r,y+r,r,-Math.PI/2,Math.PI/2);
  c.arc(x+r,y+r,r,Math.PI/2,Math.PI*1.5); c.closePath();
  paint(c,fill,line,width);
}
function grad(c,y,h,...colors) {
  const v=c.createLinearGradient(0,y,0,y+h);
  colors.forEach((color,i)=>v.addColorStop(i/(colors.length-1),color));
  return v;
}
// Bake curved artwork once per variant. This also works with the Canvas renderer.
function art(scene,key,w,h,draw,scale=2) {
  key='jade-'+key;
  if (!scene.textures.exists(key)) {
    const t=scene.textures.createCanvas(key,w*scale,h*scale);
    const c=t.getContext();
    c.scale(scale,scale); c.lineJoin='round'; c.lineCap='round';
    draw(c); t.refresh();
  }
  return key;
}

export function stickerFace(scene,capital,mood) {
  return art(scene,(capital?'king':'city')+mood,112,112,c=>{
    c.translate(56,56);
    const r=capital?34:24;
    c.scale(r/32,r/32);
    const light=c.createRadialGradient(-9,-13,1,-4,-6,37);
    light.addColorStop(0,'rgba(255,255,229,.54)'); light.addColorStop(.64,'rgba(255,255,255,.06)');
    light.addColorStop(1,'rgba(64,2,68,.27)');
    oval(c,0,0,32,32,light,ink,4);
    path(c,[[-27,4],[-20,34,18,39,29,4],[16,25,-16,24,-27,4]],'rgba(96,9,65,.23)');
    for(const s of [-1,1]) {
      oval(c,18*s,4,6,3.5,'rgba(255,79,118,.79)');
      const x=12*s;
      if(mood==='wild') path(c,[[x-4,0],[x,5,x+4,0]],null,ink,3);
      else if(mood==='stern') path(c,[[x+s*5,-10],[x-s*4,-5]],null,ink,4);
      else if(mood==='alert'||capital) path(c,[[x+s*4,-10],[x-s*5,-5],[x+s*4,-3]],null,ink,3.8);
      else if(mood==='happy') path(c,[[x-4,-3],[x,-11,x+4,-3]],null,ink,3.6);
      else { oval(c,x,-4,3.4,4,ink); oval(c,x-1,-5.6,1,1,milk); }
    }
    if(mood==='alert'||mood==='happy'||(capital && mood!=='stern')) {
      c.save(); c.translate(0,9); if(mood==='alert') c.scale(1,-1);
      path(c,[[-8,-6],[0,-4,8,-6],[10,15,-9,15,-8,-6]],'#7f2040',ink,2.5);
      path(c,[[-5,4],[0,0,6,4],[3,10,-3,10,-5,4]],'#ff7290'); c.restore();
    } else path(c,[[-5,2],[0,10,5,2]],null,ink,2.5);
    if(capital) {
      c.rotate(-.14);
      const hat=[[-21,-21],[-24,-34],[-31,-34],[-33,-40],[-9,-49,24,-43,29,-39],[27,-34],[20,-34],[18,-21],[0,-26,-21,-21]];
      path(c,hat,ink,milk,9); path(c,hat,'#292545',ink,4);
      path(c,[[-30,-39],[-6,-47,27,-39]],null,gold,3);
      path(c,[[-21,-21],[-7,-24,15,-21]],null,'#ffb400',3);
      for(const x of [-5,4,13,22]) {
        path(c,[[x,-37],[x,-19]],null,ink,5);
        for(const y of [-36,-30,-24,-18]) oval(c,x,y,2.5,2.8,gold,ink,1);
      }
      path(c,[[-19,-32],[-10,-35],[-10,-29],[-18,-27]],'#55516b');
    } else {
      c.rotate(-.13);
      const tie=[[17,-21],[34,-40,37,-27],[38,-21,31,-18],[45,-8,38,-4],[32,0,21,-10]];
      const band=[[-30,-11],[-22,-35,18,-37,30,-12],[30,-6],[14,-19,-13,-19,-30,-5]];
      for(const [line,width] of [[milk,11],[ink,3.5]]) {
        path(c,tie,'#fff2c8',line,width);
        path(c,band,grad(c,-28,20,milk,milk,'#ffd584'),line,width);
      }
      path(c,[[27,-16],[33,-13,35,-10]],null,'#efa849',2);
      oval(c,-15,-20,6,2,milk);
    }
  });
}

export function royalFlag(scene,color,name) {
  const key=art(scene,'flag'+color,58,70,c=>{
    const pennant=[[8,10],[25,9,54,24],[32,37,8,40]];
    path(c,pennant,css(color),milk,8);
    path(c,pennant,css(color),ink,3);
    path(c,[[11,12],[25,13,44,23]],null,'rgba(255,255,255,.65)',2);
    for(const [col,w] of [[milk,10],[ink,6],[gold,2]]) path(c,[[9,7],[5,64]],null,col,w);
    oval(c,9,7,4,4,gold,ink);
  });
  const flag=scene.add.image(62,-6,key).setDisplaySize(58,70);
  const label=scene.add.text(56,-17,name,{fontSize:name.length>1?'11px':'17px',fontStyle:'bold',color:milk,stroke:ink,strokeThickness:3,resolution:2}).setOrigin(.5);
  return scene.add.container(0,0,[flag,label]);
}

function jewel(c,x,y,w,h,colors) {
  pill(c,x,y+7,w,h,'#743005','#492508',3);
  pill(c,x,y+3,w,h,'#cf7707');
  pill(c,x,y,w,h,grad(c,y,h,'#fffcad','#ffae0c','#ffff94','#ffac05'),'#61330b',2);
  pill(c,x+3,y+2,w-6,h-6,null,milk,2);
  pill(c,x+8,y+7,w-16,h-15,grad(c,y+8,h-15,...colors),'#773803',2);
  pill(c,x+17,y+10,w-34,h*.34,grad(c,y+10,h*.34,'rgba(255,255,255,.53)','rgba(255,255,255,0)'));
  path(c,[[x+22,y+h*.37],[x+27,y+15,x+42,y+14]],null,milk,4);
  path(c,[[x+39,y+h-14],[x+w-39,y+h-14]],null,'rgba(255,248,137,.74)',2.5);
}
function curl(c,x,y,r,color) {
  c.beginPath();
  for(let i=0;i<48;i++){
    const t=i/47, a=t*5.6+1.5;
    const px=x+Math.cos(a)*r*(1-t*.86),py=y+Math.sin(a)*r*(1-t*.86);
    if(!i)c.moveTo(px,py);else c.lineTo(px,py);
  }
  paint(c,null,color,r*.17);
}
const jade=['#62ff97','#08bb70','#008654','#08c86e'];

export function strengthPlate(scene,owned) {
  return art(scene,'troops-'+owned,68,38,c=>{
    pill(c,2,5,64,31,'#32203883');
    pill(c,2,1,64,32,owned?'#fff5a8':'#fff7e4','#201a31',2.5);
    pill(c,4,3,60,28,owned ? grad(c,2,28,'#ffbd23','#f7760c','#e04907') :
      grad(c,2,28,'#4c5173','#25294c','#181a39'));
    path(c,[[13,7],[21,4,47,4,55,7]],null,'#ffffff50',2);
  });
}

// A tiny reaction sits beside the headband, clear of the name and troop plate.
export function reaction(scene,help) {
  return art(scene,help?'heart':'sweat',44,44,c=>{
    const points=help ?
      [[22,37],[16,32,3,24,4,14],[5,4,16,3,22,12],[28,3,39,5,40,15],[41,24,28,33,22,37]] :
      [[26,5],[20,13,7,20,10,31],[15,45,36,38,33,25],[32,19,28,12,26,5]];
    path(c,points,milk,milk,8);
    path(c,points,help ? grad(c,8,28,'#ff9caa','#ff486e','#de134c') :
      grad(c,7,29,'#d7ffff','#54eaff','#299fff'),ink,3.5);
    oval(c,help?12:17,help?14:26,3.4,4,milk);
  });
}

// Replace the controls during a drag. No floating labels under the thumb.
export function orderDock(scene,controls) {
  const base=art(scene,'orders',660,112,c=>{
    jewel(c,2,2,656,98,['#34e4b4','#00a694','#007773','#00b598']);
    for (const x of [16,421]) pill(c,x,14,223,74,'#055c5a','#83edbe',3);
    for (const x of [56,604]) oval(c,x,51,40,40,'#ffedac','#8e4316',3);
    for(const r of [26,14,4]) oval(c,604,51,r,r,r===4?'#d89329':null,'#d89329',4);
  },1.5);
  const crests={};
  for(const [key,colors] of Object.entries({
    attack:['#ffdc33','#ff8e00','#ef4700','#ffa413'],
    reinforce:jade, wait:['#7bd6ff','#258db2','#125078','#3988ae'],
    warning:['#ff9982','#fb4344','#b5203a','#de4750']
  })) {
    crests[key]=art(scene,'order-'+key,190,100,c=>{
      jewel(c,2,1,186,87,colors);
      if (key==='attack') {
        for(const flip of [-1,1]) {
          c.save(); c.translate(50,45); c.rotate(flip*.76);
          path(c,[[-6,10],[-6,-20],[0,-32],[6,-20],[6,10]],milk,ink,4);
          path(c,[[1,7],[1,-22],[4,-19],[4,7]],'#81ccff');
          for(const [col,w] of [[ink,12],['#88431a',6]]) path(c,[[0,11],[0,26]],null,col,w);
          for(const [col,w] of [[ink,11],[gold,5]]) path(c,[[-12,12],[12,12]],null,col,w);
          oval(c,0,26,4,4,gold,ink,2);
          c.restore();
        }
      } else if (key==='reinforce') {
        path(c,[[50,17],[73,25],[73,59,50,71],[27,59,27,25]],'#008462',ink,5);
        for (const [col,w] of [[gold,4],[milk,2]]) path(c,[[50,19],[71,26],[71,58,50,68],[29,58,29,26],[50,19]],null,col,w);
        path(c,[[50,32],[50,53]],null,milk,8); path(c,[[40,42],[60,42]],null,milk,8);
      }
    },1.5);
  }
  const add=(x,y,key,width,height)=>scene.add.image(x,y,key).setDisplaySize(width,height);
  const caption=(x,y,size,color=milk)=>text(scene,x,y,'',{fontSize:size+'px',fontStyle:'bold',
    color,resolution:2,stroke:'#11233a',strokeThickness:4}).setOrigin(.5);
  const frame=add(0,4,base,660,112), badge=add(0,3,crests.wait,190,100);
  const left=add(-274,0,'__WHITE',1,1),right=add(274,0,'__WHITE',1,1);
  const source=caption(-169,-17,24), count=caption(-169,15,27,'#ffe676');
  const target=caption(169,-17,24), defense=caption(169,15,27,'#ffe676');
  const action=caption(0,-3,29), prompt=caption(162,0,25);
  const dock=scene.toHud(scene.add.container(360,0,[frame,badge,left,right,source,count,target,defense,
    action,prompt]).setDepth(106).setVisible(false));
  const portrait=(image,c)=>{
    const v=scene.cityViews[c.id];
    const capital=scene.world.isCapital(c);
    image.setTexture(v.face.texture.key).setScale(capital ? .48 : .65).setY(capital ? 4 : 0);
  };
  return {
    dock,
    show(active) {
      if(dock.visible===active) return;
      dock.setVisible(active);
      for(const btn of controls) {
        btn.container.setVisible(!active);
        if (active) btn.zone.disableInteractive(); else btn.zone.setInteractive();
      }
      const cd=scene.skillButtons.fire?.cdG;
      if(cd) cd.setVisible(!active);
      if(active) {
        scene.tweens.killTweensOf(dock);
        scene.tweens.add({targets:dock,scale:{from:.92,to:1},duration:155,ease:'Back.Out'});
      }
    },
    update(d,total,reachable,outside) {
      const w=scene.world, a=w.cities[d.sources[0]], b=outside ? null : d.hover;
      const friend=b?.owner===w.player;
      const guarded=b && !friend ? Math.floor(b.troops*w.defOf(b)+1e-6) : 0;
      const blocked=b && (!reachable || !total);
      const risk=b && !friend && total<=guarded;
      const mode=outside || blocked || risk ? 'warning' : !b ? 'wait' : friend ? 'reinforce' : 'attack';
      badge.setTexture(crests[mode]);
      portrait(left,a);
      const origins=d.sources.filter(id=>id!==b?.id && (!b || d.paths.get(b.id)?.has(id))).length;
      source.setText(origins<=1 ? a.name : origins+' 城合兵');
      count.setText('出兵 '+total);
      action.setX(mode==='attack'||mode==='reinforce' ? 25 : 0).setText(
        outside ? '取消' : !b ? '选目标' : !reachable ? '不可达' : !total ? '兵力不足' :
        friend ? '增援' : risk ? '强攻' : '进攻');
      target.setVisible(!!b); defense.setVisible(!!b); right.setVisible(!!b);
      prompt.setVisible(!b);
      if (b) {
        portrait(right,b);
        target.setText(b.name);
        defense.setText(friend ? '驻兵 '+Math.floor(b.troops) : '城防 '+guarded);
      } else prompt.setText(outside || d.moved ? '松手取消' : '拖向邻城');
    }
  };
}
// The map is shorter than the viewport at full zoom-out on tall phones.
// Anchor both cloud banks to the map so they follow a pinch or pan.
export function mapClouds(scene,w,h) {
  const mist=art(scene,'horizon',960,320,c=>{
    c.fillStyle=grad(c,0,320,'#86d6f6','#9ce8ff','#d9f7ff','#fff9de','#fff9de00');
    c.fillRect(0,0,960,320);
    for (let layer=0;layer<2;layer++) {
      c.globalAlpha=layer ? .94 : .45;
      for(let i=-1;i<=13;i++){
        const x=i*79+layer*36, r=39+19*(1+Math.sin(i*12.7+i*i));
        const y=247+layer*18-r*.29;
        oval(c,x,y,r*1.4,r*.63,grad(c,y-r*.65,r*1.4,'#fffef5','#fff7d8','#fff0c000'));
        if (i%3===1) curl(c,x-7,y-4,r*.37,'rgba(243,191,104,.37)');
      }
    }
  },1);
  const height=w/3;
  for (const bottom of [false,true]) {
    const y=bottom ? h+height*.23 : -height*.23;
    scene.toWorld(scene.add.image(w/2,y,mist).setFlipY(bottom).setDisplaySize(w*1.01,height).setDepth(.5));
  }
}

export function stickerFrame(scene,height) {
  // Quiet jade rails leave the battlefield and the orange action in focus.
  const top=art(scene,'top',720,113,c=>{
    c.fillStyle=grad(c,0,100,'#10575a','#0b4149','#072e3d');
    c.fillRect(0,0,720,98);
    c.fillStyle='#ffc975';c.fillRect(0,94,720,4);
    c.fillStyle='#14304640';c.fillRect(0,98,720,6);
    for (const x of [237,483]) {
      path(c,[[x,20],[x,52]],null,'#76bab182',2);
      path(c,[[x,28],[x+6,36],[x,44],[x-6,36]],'#efc979');
    }
    pill(c,506,12,184,52,'#082e39','#3c797a',2);
    pill(c,115,69,548,16,'#092b36','#669b92',2);
  });
  const base=art(scene,'base',720,190,c=>{
    c.fillStyle=grad(c,68,122,'#15505a','#0b3c48','#072e3d');
    c.fillRect(0,68,720,122);
    c.fillStyle='#ffda89';c.fillRect(0,68,720,4);
    for (const side of [0,720]){
      c.save();c.translate(side,0);if(side)c.scale(-1,1);
      for(const [x,y,r] of [[0,122,68],[45,160,44],[105,199,43]]){
        oval(c,x,y,r,r,grad(c,y-r,r*2,'#30968c','#0c4d55'),'#7ad5bb',2);
        curl(c,x,y-6,r*.65,'#8de4c788');
      }
      c.restore();
    }
  });
  const add=(x,y,k,w,h)=>scene.toHud(scene.add.image(x,y,k).setDisplaySize(w,h).setDepth(100));
  const upper = add(360,56.5,top,720,113);
  if (globalThis.__LIEGUO_MINIGAME__) {
    const sky=art(scene,'sky',720,320,c=>{
      const img=scene.textures.get('royal-landscape').getSourceImage();
      c.drawImage(img,0,0,img.width,img.height*.2,0,0,720,320);
    },1);
    upper.safeSky=add(360,0,sky,720,320).setDepth(99).setOrigin(.5,1);
  }
  const lower = add(360,height-95,base,720,190);
  const king = add(65,60,mascot(scene,scene.colorOf(scene.world.player),true,'happy'),122,122);
  const coin = scene.toHud(scene.add.image(528,39,'royal-items',4).setDisplaySize(62,62).setDepth(101));
  return {upper,lower,king,coin};
}
export function stickerAction(btn,action) {
  const {g,label,sub,w,h,container}=btn;
  const fire=action==='fire';
  const bake=on=>art(g.scene,action+on,w,h+12,c=>{
    if(fire) jewel(c,2,1,w-4,h-1,on?['#ffda39','#ff8215','#f93706','#ffaa00']:['#ffae23','#ff6627','#df3007','#ff8a00']);
    else {
      const primary=action==='objective';
      pill(c,2,7,w-4,h-1,'#041e2e');
      pill(c,2,2,w-4,h-3,primary ? grad(c,2,h,'#3ed6b0','#079b88','#057568') :
        grad(c,2,h,'#267381','#15535f','#164452'),primary?'#ffdf8e':'#63aca9',3);
      pill(c,8,8,w-16,h-18,null,'#e5fff029',2);
    }
    if(action==='pause'){
      for(const x of [w/2-23,w/2+6]){
        c.save();c.translate(x,h/2+22);c.rotate(-Math.PI/2);pill(c,0,0,44,17,'#fff7b7',ink,4);c.restore();
      }
    }
  });
  g.setVisible(false);
  const sprite=g.scene.add.image(0,4,bake(false)).setDisplaySize(w,h+12);
  container.addAt(sprite,0);
  if(fire) {
    const flame=g.scene.add.image(-w/2+52,-5,'royal-items',5).setDisplaySize(84,92).setAngle(-16);
    container.add(flame);
  }
  btn.draw=fill=>sprite.setTexture(bake(fire && fill===0x8b3a1a));
  sub.setVisible(false);
  label.setPosition(fire?34:0,0).setFontSize(fire?36:42).setColor('#fffbe1').setStroke(fire?'#76240e':'#102d29',7);
  if(action==='pause')label.setVisible(false);
}

export function guideHand(scene) {
  return art(scene,'hand',84,100,c=>{
    c.translate(6,6);
    const hand=[[18,49],[18,9],[18,-1,34,-1,34,9],[34,32],
      [37,24,49,25,49,35],[53,29,63,32,63,41],[70,36,77,42,76,51],
      [74,66,66,73,65,82],[29,82],[24,70,9,64,3,51],[-2,40,8,36,18,49]];
    path(c,hand,'#fffce8','#13243c',6);
    path(c,[[22,59],[37,71,59,70,71,54],[68,67,63,68,61,78],[31,78]],'#ffd2a3');
    pill(c,24,76,46,15,gold,ink,4);
  });
}
