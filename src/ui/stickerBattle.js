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
  const key=art(scene,'flag'+color,68,76,c=>{
    const pennant=[[10,13],[28,4,39,21,63,12],[53,29],[62,45],[40,54,26,35,8,45]];
    path(c,pennant,gold,milk,9);
    path(c,pennant,'#ffdc6e',ink,3);
    path(c,[[11,16],[30,9,41,25,57,17],[49,29],[57,43],[41,48,25,32,10,41]],css(color));
    path(c,[[11,17],[27,10,39,24,56,18],[50,22],[37,27,24,16,11,23]],'#ffffff60');
    path(c,[[10,36],[25,30,39,46,53,39],[57,43],[37,48,26,32,10,41]],'#26143859');
    for(const [col,w] of [[milk,10],[ink,6],[gold,2]]) path(c,[[11,8],[5,70]],null,col,w);
    path(c,[[11,2],[17,9],[10,16],[5,9]],'#ffd351',ink,2.5);
    oval(c,10,8,2,2,milk);
  });
  const flag=scene.add.image(65,-9,key).setDisplaySize(68,76);
  const label=scene.add.text(61,-19,name,{fontSize:name.length>1?'15px':'21px',fontStyle:'bold',color:milk,stroke:ink,strokeThickness:3,resolution:2}).setOrigin(.5);
  return scene.add.container(0,0,[flag,label]);
}

// 战场上的文字用平整的底色承托，避开描边和高光。
const paper = '#fff7e6', ochre = '#4b2d16', amber = '#ffc353', sea = '#153743', green = '#107965', red = '#bd4638';

function box(c,x,y,w,h,r,color) {
  c.beginPath();
  c.moveTo(x+r,y);
  c.arcTo(x+w,y,x+w,y+h,r);
  c.arcTo(x+w,y+h,x,y+h,r);
  c.arcTo(x,y+h,x,y,r);
  c.arcTo(x,y,x+w,y,r);
  c.closePath();
  paint(c,color);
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


// A single cached shadow replaces the flat ellipse under each ball.
export function cityBase(scene,owned) {
  return art(scene,'foot-'+owned,124,64,c=>{
    for (const [r,alpha] of [[60,.07],[54,.1],[48,.15]]) {
      oval(c,62,36,r,r*.38,'rgba(68,29,44,'+alpha+')');
    }
    if (!owned) return;
    oval(c,62,32,48,18,grad(c,20,30,'#ffe294','#aa4f18','#ed9132'),'#593032',2);
    oval(c,62,26,48,17,grad(c,8,34,'#ffd037','#fff7c0','#ffc23b'),'#fffde9',2);
    oval(c,62,25,41,13,'#cc651e');
    for (const x of [19,105]) oval(c,x,29,2.5,2.5,milk);
  });
}

export function strengthPlate(scene,team) {
  return art(scene,'troops-'+team,68,40,c=>{
    const fill=team==='own' ? amber : team==='free' ? '#586b76' : sea;
    box(c,1,4,66,36,12,'rgba(54,33,22,.33)');
    box(c,1,0,66,37,12,paper);
    box(c,3,2,62,33,10,fill);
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
  const badges = {};
  for (const [mode,fill] of Object.entries({ attack:amber, reinforce:green, wait:'#305461', warning:red })) {
    badges[mode] = art(scene,'order-'+mode,174,74,c=>{
      box(c,0,0,174,74,18,fill);
      if (mode==='attack') {
        // 两把交叉的短剑
        for (const sign of [-1,1]) {
          c.save();
          c.translate(42,37);
          c.rotate(sign*.78);
          path(c,[[-4,6],[-4,-12],[0,-20],[4,-12],[4,6]],ochre);
          path(c,[[-9,8],[9,8]],null,ochre,4);
          path(c,[[0,9],[0,18]],null,ochre,5);
          c.restore();
        }
      } else if (mode==='reinforce') {
        path(c,[[42,16],[60,22],[60,47,42,58],[24,47,24,22],[42,16]],null,paper,4);
        path(c,[[42,28],[42,43]],null,paper,4);
        path(c,[[34,35],[50,35]],null,paper,4);
      }
    });
  }
  const caption=(x,y,size,color=paper)=>text(scene,x,y,'',{
    fontSize:size+'px',fontStyle:'bold',color,resolution:2,
  }).setOrigin(.5);
  const badge=scene.add.image(0,0,badges.wait).setDisplaySize(174,74);
  const left=scene.add.image(-286,0,'__WHITE'), right=scene.add.image(286,0,'__WHITE');
  const source=caption(-167,-17,24), count=caption(-167,16,28,amber);
  const target=caption(167,-17,24), defense=caption(167,16,28,amber);
  const action=caption(0,0,30), prompt=caption(216,0,27);
  const dock=scene.toHud(scene.add.container(360,0,[badge,left,right,source,count,target,defense,
    action,prompt]).setDepth(106).setVisible(false));
  const portrait=(image,c)=>{
    const v=scene.cityViews[c.id];
    const capital=scene.world.isCapital(c);
    if (image.texture!==v.face.texture) image.setTexture(v.face.texture.key);
    image.setScale(capital ? .46 : .61).setY(7);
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
        scene.tweens.add({targets:dock,alpha:{from:.65,to:1},duration:110,ease:'Sine.Out'});
      }
    },
    update(d,total,reachable,outside,travel=0) {
      const w=scene.world, a=w.cities[d.sources[0]], b=outside ? null : d.hover;
      const friend=b?.owner===w.player;
      const needed=b && !friend ? w.troopsNeeded(w.player,b,travel) : 0;
      const blocked=b && (!reachable || !total);
      const risk=b && !friend && total<needed;
      const mode=outside || blocked || risk ? 'warning' : !b ? 'wait' : friend ? 'reinforce' : 'attack';
      if (badge.texture.key!==badges[mode]) {
        badge.setTexture(badges[mode]);
        action.setColor(mode==='attack' ? ochre : paper);
      }
      portrait(left,a);
      const origins=d.sources.filter(id=>id!==b?.id && scene.sendCount(w.cities[id])>0 && (!b || d.paths.get(b.id)?.has(id))).length;
      source.setText(origins<=1 ? a.name : origins+' 城合兵');
      count.setText('出兵 '+total);
      action.setX(mode==='attack'||mode==='reinforce' ? 25 : 0).setText(
        outside ? '取消' : !b ? '选目标' : !reachable ? '不可达' :
        friend && !w.reinforcementRoom(b) ? '已满员' : !total ? '兵力不足' :
        friend ? '增援' : risk ? '强攻' : origins>1 ? '合攻' : '进攻');
      target.setVisible(!!b); defense.setVisible(!!b); right.setVisible(!!b);
      prompt.setVisible(!b);
      if (b) {
        portrait(right,b);
        target.setText(b.name);
        defense.setText(friend ? '可增援 '+w.reinforcementRoom(b) : needed ? '约需 '+needed : '已足够');
        defense.setScale(Math.min(1,136/defense.width));
        const color=risk?'#ffb299':amber;
        if (defense.style.color!==color) defense.setColor(color);
      } else prompt.setText(outside || d.moved ? '松手取消' : '拖向目标');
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
  const top=art(scene,'top'+(scene.duel?'-duel':scene.scrollable?'-map':''),720,113,c=>{
    c.fillStyle=sea;
    c.fillRect(0,0,720,96);
    c.fillStyle='rgba(24,39,41,.15)';
    c.fillRect(0,96,720,4);
    for (const x of [248,486]) path(c,[[x,21],[x,51]],null,'#40616a',2);
    if (!scene.duel && scene.scrollable) {
      path(c,[[450,31],[459,41],[468,31]],null,'#a9cec5',4);
    } else if (!scene.duel) {
      oval(c,301,36,14,14,null,'#a9cec5',3);
      path(c,[[301,28],[301,36],[307,39]],null,'#a9cec5',3);
    }
  });
  const base=art(scene,'base',720,190,c=>{
    c.fillStyle=sea;
    c.fillRect(0,72,720,118);
    c.fillStyle='rgba(24,39,41,.15)';
    c.fillRect(0,68,720,4);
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
  const king = add(59,54,mascot(scene,scene.colorOf(scene.world.player),true,'happy',scene.skin),111,111);
  const coin = scene.toHud(scene.add.image(549,36,'royal-items',4).setDisplaySize(51,51).setDepth(101));
  return {upper,lower,king,coin};
}

export function stickerAction(btn,action) {
  const {g,label,sub,container,w,h}=btn;
  const scene=g.scene;
  label.setFontSize(31);
  sub.setFontSize(23);
  if (action==='pause' || action==='speed') {
    const edge=scene.add.graphics().lineStyle(2,0xa5d2cf,.45);
    edge.strokeRoundedRect(-w/2+1,-h/2+1,w-2,h-2,20);
    container.add(edge);
  }
  if (action==='fire') {
    container.add(scene.add.image(-72,0,'royal-items',5).setDisplaySize(60,60));
    label.setX(29).setFontSize(29);
    sub.setPosition(29,18).setFontSize(20).setText('点此或空白取消').setVisible(false);
    btn.draw('orange');
  } else if (action==='objective') {
    const flag=art(scene,'goal',48,48,c=>{
      path(c,[[8,43],[8,5]],null,ochre,4);
      path(c,[[8,6],[40,6],[32,17],[40,28],[8,28]],ochre);
    });
    container.add(scene.add.image(-72,0,flag).setDisplaySize(46,46));
    label.setX(24);
    btn.draw('orange');
  } else if (action==='ratio') {
    const icon=scene.add.graphics();
    container.add(icon);
    btn.draw('jade');
    sub.setText('出兵').setPosition(19,-17);
    label.setPosition(19,15);
    btn.setAssault=on=>{
      icon.clear().lineStyle(5,on?0xffc353:0xfff7e6);
      for (const y of (on ? [-15,0,15] : [-8,8])) {
        icon.strokePoints([{x:-62,y:y+5},{x:-49,y:y-5},{x:-36,y:y+5}]);
      }
      label.setColor(on ? amber : paper);
    };
    btn.setAssault(false);
  } else if (action==='pause') {
    const icon=scene.add.graphics().fillStyle(0xfff7e6);
    for (const x of [-15,5]) icon.fillRoundedRect(x,-17,10,34,3);
    container.add(icon);
    btn.draw('ink');
    label.setVisible(false);
  } else if (action==='speed') {
    btn.draw('ink');
    label.setPosition(0,-14).setFontSize(30);
    sub.setPosition(0,17);
  }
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

// 单行战报，仅在达成目标时创建，始终给地图留出触摸区域。
export function victoryRibbon(scene,headline,detail,earned) {
  const key=art(scene,'dispatch-'+earned,504,94,c=>{
    box(c,2,8,500,82,20,'rgba(15,32,42,.2)');
    box(c,2,2,500,82,20,sea);
    box(c,330,14,156,58,14,earned?amber:'#28515a');
  });
  const title=text(scene,-46,0,headline,{fontStyle:'bold',fontSize:'28px',color:paper,resolution:2}).setOrigin(.5);
  if (title.width>230) title.setScale(230/title.width);
  const value=text(scene,156,0,detail,{fontStyle:'bold',fontSize:'26px',
    color:earned?ochre:paper,resolution:2}).setOrigin(.5);
  if (value.width>140) value.setScale(140/value.width);
  const emblem=scene.add.image(-205,6,mascot(scene,scene.colorOf(scene.world.player),true,'happy',scene.skin)).setScale(.38);
  const y=scene.hudTop+62;
  const banner=scene.toHud(scene.add.container(360,y,[
    scene.add.image(0,4,key).setDisplaySize(504,94),emblem,title,value
  ]).setDepth(127).setScale(.82));
  scene.tweens.add({targets:banner,scale:1,duration:220,ease:'Back.Out'});
  scene.tweens.add({targets:banner,alpha:0,delay:earned?2180:1430,duration:200,onComplete:()=>banner.destroy()});
  banner.once('destroy',()=>{
    scene.tweens.killTweensOf(banner);
    if (scene.victoryNotice===banner) scene.victoryNotice=null;
  });
  return banner;
}
