import { Platform } from '../platform.js';
import { W, H } from '../config.js';
import { kingdom, stageById } from '../data/levels.js';
import { parseDuel, clock, duelTitle, duelQuery } from '../challenge.js';
import { button, showModal, text, toast } from './widgets.js';
import { titleRule } from './jade.js';
import { drawBattleCard } from './battleCard.js';

export function bindChallenges(game) {
  let lastCode;
  Platform.onChallenge(raw => {
    const duel = parseDuel(raw);
    if (!duel || raw===lastCode) return;
    lastCode=raw;
    game.registry.set('duel', duel);
    // 热启动时正在作战的玩家可以先打完，回到大厅再应战。
    game.events.emit('invitation');
  });
}

export function watchInvitations(scene) {
  const open = () => {
    const duel = scene.registry.get('duel');
    if (!duel || scene.invitation || scene.inSettings) return;
    scene.registry.remove('duel');
    const {stageId, player, seconds} = duel;
    const stage = stageById(stageId), k = kingdom(player);
    const close = () => { scene.invitation?.destroy(); scene.invitation = null; };
    scene.invitation = showModal(scene, {
      title:'好友战书', width:640,
      stats:[['战场', stage.name],['出战',k.name+'国'],['好友用时',clock(seconds)]],
      lines:[
        stageId==='stage4' ? k.name+'国故地 · '+k.home : '带领'+k.name+'国攻破所有敌方都城',
        '从己方城池拖向敌城，松手出兵',
        '仅比拼用时，单局体验出战国',
        '主线存档、解锁和刀币保持原样',
      ],
      buttons:[
        {label:'接下战书', primary:true, onClick:()=>{
          close();
          scene.scene.start('Game',{ stageId, player, duel });
        }},
        ['回到首页',close],
      ],
    });
  };
  scene.game.events.on('invitation',open);
  scene.events.once('shutdown',()=>{
    scene.game.events.off('invitation',open);
    scene.invitation = null;
  });
  open();
}

// 微信只向分享接口交付本机临时路径，不上传战报或其他玩家数据。
function cardPath(canvas) {
  const config = { fileType:'jpg',quality:.94 };
  try {
    if (canvas.toTempFilePathSync) return Promise.resolve(canvas.toTempFilePathSync(config));
    if (canvas.toTempFilePath) return new Promise(resolve => canvas.toTempFilePath({
      ...config,success:r=>resolve(r.tempFilePath),fail:()=>resolve(null),
    }));
  } catch { /* 低版本可只发文字和关卡参数 */ }
  return Promise.resolve(null);
}

export function showBattleCard(scene) {
  if (scene.reportOpen) return;
  const w=scene.world;
  const data = {stageId:scene.stageId,player:w.player,seconds:Math.max(1,Math.floor(w.time)),
    captured:w.stats.captured,lost:w.stats.lost};
  const web = Platform.portal === 'web';
  const canShare = Platform.supportsShare();
  const canvas = drawBattleCard(scene,data);
  const key='duel-card';
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex=scene.textures.addCanvas(key,canvas);
  tex.refresh();
  const dim=scene.add.rectangle(W/2,H/2,W*4,H*4,0x102e39,.96).setInteractive().setDepth(350);
  dim.on('pointerdown',(p,x,y,e)=>e.stopPropagation());
  dim.on('pointerup',(p,x,y,e)=>e.stopPropagation());
  const width=640, height=width*canvas.height/canvas.width;
  const headingH=90, gap=32, buttonH=94;
  const nextRow=canShare||web ? buttonH+16 : 0;
  const top=Math.round((H-height-headingH-gap-buttonH-nextRow)/2);
  const heading=text(scene,W/2,top+24,'我的战报',{
    fontSize:'43px',fontStyle:'bold',color:'#fff7e6',resolution:2,
  }).setOrigin(.5).setDepth(351);
  const frame=scene.add.graphics().setDepth(351);
  titleRule(frame,W/2,heading.y,heading.width/2+27,210,0xffc353);
  const y=top+headingH+height/2;
  frame.fillStyle(0x081d25,.58).fillRect((W-width)/2,y-height/2+8,width,height);
  const image=scene.add.image(W/2,y,key).setDisplaySize(width,height).setDepth(352);
  const nodes=[dim,frame,heading,image];
  scene.reportOpen = true;
  let busy=false, disposed=false;
  const dispose=()=>{
    if (disposed) return;
    disposed=true;
    scene.tweens.killTweensOf(image);
    scene.events.off('shutdown',dispose);
    scene.reportOpen=false;
    for (const node of nodes) node.destroy();
    if (scene.textures.exists(key)) scene.textures.remove(key);
  };
  scene.events.once('shutdown',dispose);
  const share=async()=>{
    if (busy) return;
    busy=true;
    let status;
    try {
      const path = web ? undefined : await cardPath(canvas).catch(()=>null);
      if (disposed) return;
      status = await Platform.share(duelTitle(data),duelQuery(data),path);
    } catch { status='failed'; }
    finally { busy=false; }
    if (disposed) return;
    if (status==='copied') toast(scene,'战书链接已复制',1600,135);
    if (status==='failed') toast(scene,'分享未完成，请稍后再试',1600,135);
  };
  const save=()=>{
    try {
      const a=document.createElement('a');
      a.download='列国-'+stageById(data.stageId).name+'-战报.png';
      a.href=canvas.toDataURL('image/png');
      a.click();
    } catch { toast(scene,'当前浏览器无法保存图片',1600,135); }
  };
  const firstY=y+height/2+gap+buttonH/2;
  const add=(x,cy,w,label,variant,onClick)=>{
    nodes.push(button(scene,x,cy,w,buttonH,{label,fontSize:w===width?34:30,variant,onClick}).setDepth(353));
  };
  if (canShare) {
    add(W/2,firstY,width,web && !navigator.share ? '复制好友挑战链接' : '向好友下战书','orange',share);
  }
  if (web && canShare) {
    const half=(width-20)/2, offset=(half+20)/2;
    add(W/2-offset,firstY+nextRow,half,'返回结算','teal',dispose);
    add(W/2+offset,firstY+nextRow,half,'保存战报图片','jade',save);
  } else {
    if (web) add(W/2,firstY,width,'保存战报图片','orange',save);
    add(W/2,firstY+nextRow,width,'返回结算','teal',dispose);
  }
  scene.toHud(nodes);
  if (!globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    scene.tweens.add({targets:image,y:{from:y+16,to:y},alpha:{from:.3,to:1},duration:210,ease:'Cubic.Out'});
  }
}
