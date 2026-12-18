import { Platform } from '../platform.js';
import { kingdom, stageById } from '../data/levels.js';
import { parseDuel, clock, duelTitle, duelQuery } from '../challenge.js';
import { button, showModal, toast } from './widgets.js';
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
      title:'好友战书',
      stats:[['战场', stage.name],['出战',k.name+'国'],['好友用时',clock(seconds)]],
      lines:[
        stageId==='stage4' ? k.name+'国故地 · '+k.home : '带领'+k.name+'国，攻破所有敌方都城',
        '拖动己方城池到敌城，松手出兵',
        '单局比拼用时，不覆盖主线存档',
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
  const canvas = drawBattleCard(scene,data);
  const key='duel-card';
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex=scene.textures.addCanvas(key,canvas);
  tex.refresh();
  const dim=scene.add.rectangle(360,640,3000,4200,0x061832,.91).setInteractive().setDepth(350);
  dim.on('pointerdown',(p,x,y,e)=>e.stopPropagation());
  dim.on('pointerup',(p,x,y,e)=>e.stopPropagation());
  const image=scene.add.image(360,461,key).setDisplaySize(660,528).setDepth(351);
  const nodes=[dim,image];
  scene.reportOpen = true;
  let busy=false;
  const dispose=()=>{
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
    const path = web ? undefined : await cardPath(canvas).catch(()=>null);
    if (!scene.reportOpen) return;
    const status = await Platform.share(duelTitle(data),duelQuery(data),path);
    busy=false;
    if (!scene.reportOpen) return;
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
  let y=812;
  const add=(label,variant,onClick)=>{
    nodes.push(button(scene,360,y,488,92,{label,fontSize:34,variant,onClick}).setDepth(352));
    y+=120;
  };
  if (Platform.supportsShare()) add(web && !navigator.share ? '复制好友挑战链接' : '向好友下战书','orange',share);
  if (web) add('保存战报图片','jade',save);
  add('返回结算','teal',dispose);
  scene.toHud(nodes);
  scene.tweens.add({targets:image,y:{from:490,to:461},alpha:{from:.3,to:1},duration:240,ease:'Cubic.Out'});
}
