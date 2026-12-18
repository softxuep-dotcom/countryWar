import Phaser from 'phaser';
import { VERSION } from '../config.js';
import { KINGDOMS, kingdom, stageById } from '../data/levels.js';
import { dailyOrder,loadCleared,loadCampaign,loadProfile,isStageUnlocked,clearedStageCount,nextPlayableStage } from '../save.js';
import { text,button,coinBadge,toast,attachUnlockCorner } from '../ui/widgets.js';
import { backdrop,crest,label,mascot,sparkles,tap,tint } from '../ui/lobbyArt.js';
import { flagDef } from '../data/cosmetics.js';
import { flagView } from '../ui/cosmetics.js';
import { openSettings } from '../ui/settings.js';
import { watchInvitations } from '../ui/duel.js';
import { setMusicScene } from '../audio.js';

export class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }
  init(data) { this.unlockedToast=!!data?.unlockedToast; }

  create() {
    setMusicScene('menu');
    this.inSettings=false;
    const q=import.meta.env.DEV && !this.registry.get('duel') && new URLSearchParams(globalThis.location?.search || '').get('play');
    if(q && !this.registry.get('jumped')) {
      this.registry.set('jumped',true);
      if(q==='stage') { this.scene.start('Stage');return; }
      if(['stage1','stage2','stage3','tutorial'].includes(q)) {
        this.scene.start('Game',{stageId:q==='tutorial'?'stage1':q,player:'zhao'});return;
      }
      if(kingdom(q)) { this.scene.start('Game',{stageId:'stage4',player:q});return; }
    }
    backdrop(this);
    const p=loadProfile();
    const cleared=loadCleared();
    const save=loadCampaign();
    const saved=Array.isArray(save?.snap?.cities) && kingdom(save.player);
    const done=clearedStageCount(cleared);
    const next=stageById(nextPlayableStage(cleared));
    const openShop=()=>this.scene.start('Shop',{back:'Menu'});
    const openStage=()=>this.scene.start('Stage');
    const unlocked=isStageUnlocked('stage4',cleared);
    const unified=KINGDOMS.filter(k=>cleared.has('unify:'+k.id)).length;

    button(this,99,84,132,75,{label:'设置',fontSize:29,variant:'teal',onClick:()=>openSettings(this)});
    coinBadge(this,686,84,p.coins);
    crest(this,360,238);
    const ribbon=this.add.graphics().setY(-34);
    for(const side of [-1,1]) {
      const points=[[137,388],[218,388],[204,428],[143,438],[159,410]].map(([dx,y])=>({x:360+side*dx,y}));
      ribbon.fillStyle(0xce3b22).fillPoints(points,true);
      ribbon.lineStyle(5,0x792d1a).strokePoints(points,true,true);
      ribbon.lineStyle(2,0xffd06c).strokePoints(points,true,true);
    }
    ribbon.fillStyle(0x86341c).fillRoundedRect(183,371,354,60,28);
    ribbon.fillStyle(0xe94b29).fillRoundedRect(183,366,354,58,28);
    ribbon.fillStyle(0xff7951).fillRoundedRect(190,370,340,22,14);
    ribbon.lineStyle(4,0xffe684).strokeRoundedRect(183,366,354,58,28);
    label(this,360,361,'拖线出兵   一统天下',30,'#fff8d7','#8d2815');
    const main=saved || kingdom(p.lastKingdom) || kingdom('zhao');
    const illustrated=this.textures.exists('royal-items');
    const cast=(frame,x,y,size,angle)=>{
      this.add.ellipse(x,y+size*.405,size*.69,size*.12,0x052847,.22);
      const ball=this.add.image(0,0,'royal-items',frame).setDisplaySize(size,size).setAngle(angle);
      return this.add.container(x,y,[ball]);
    };
    const left=illustrated ? cast(7,144,586,231,-12) : mascot(this,133,595,68,kingdom('yan'),{king:false,mood:'proud'});
    const right=illustrated ? cast(8,578,612,215,10) : mascot(this,585,607,68,kingdom('wei'),{king:false,mood:'stern'});
    const plain=illustrated && main.id==='zhao' && p.skin==='plain' && p.flag==='plain';
    const hero=plain ? cast(6,358,578,338,-4) : mascot(this,344,607,108,main,{skin:p.skin});
    if(!plain) {
      const long=flagDef(p.flag).shape==='long';
      hero.addAt(flagView(this,108,-58,long?74:97,tint(main),p.flag,main.name),0);
    }
    for (const [i,o] of [left,hero,right].entries()) {
      this.tweens.add({targets:o,y:o.y-12,delay:i*190,duration:980+i*129,ease:'Sine.inOut',yoyo:true,repeat:-1});
    }
    tap(this,hero,350,580,467,282,openShop);
    sparkles(this,[[76,264,17],[626,174,22],[196,457,21],[553,690,14],[647,462,15],[158,686,13]]);
    this.showOrder(dailyOrder());

    let title=done===4?'再战天下':done?'继续闯关':'踏上征程';
    let sub=done===4?'七国专属旗   '+unified+'/7':'第 '+next.num+' 关   '+next.name;
    let action=()=>{
      if(next.num===4) return this.scene.start('Pick',{back:'Menu'});
      if(next.level.features.ads) return this.scene.start('Stage',{pick:next.id});
      this.scene.start('Game',{stageId:next.id,player:next.level.player});
    };
    if(saved) {
      const stage=stageById(save.stageId || 'stage4');
      const foes=Object.entries(save.snap.factions || {}).filter(([id])=>id!==saved.id);
      const dead=foes.filter(([,state])=>!state?.[0]).length;
      const pct=Math.round(100*save.snap.cities.filter(row=>row?.[0]===saved.id).length/Math.max(1,save.snap.cities.length));
      title='继续征战';
      sub=stage.name+'   灭国 '+dead+'/'+foes.length+'   城池 '+pct+'%';
      action=()=>this.scene.start('Game',{stageId:stage.id,player:saved.id,resume:true});
    }
    button(this,360,954,550,142,{label:title,sub,fontSize:53,subSize:25,variant:'orange',onClick:action});
    const y=1124;
    button(this,141,y,181,114,{label:'选关',sub:'通关 '+done+'/4',fontSize:34,subSize:23,variant:'teal',onClick:openStage});
    button(this,360,y,224,114,{label:'列国争霸',sub:unlocked?'已一统 '+unified+'/7 国':'过第 3 关解锁',fontSize:34,subSize:23,
      variant:unlocked?'jade':'muted',onClick:()=>unlocked?this.scene.start('Pick',{back:'Menu'}):toast(this,'通关「中原逐鹿」后解锁',1600,762)});
    button(this,579,y,181,114,{label:'府库',sub:'皮肤与国旗',fontSize:34,subSize:23,variant:'jade',onClick:openShop});
    text(this,360,1238,'v'+VERSION,{fontSize:'18px',color:'#fffde3',stroke:'#174842',strokeThickness:4}).setOrigin(.5);
    attachUnlockCorner(this,()=>this.scene.restart({unlockedToast:true}));
    if(this.unlockedToast) toast(this,'已解锁全部关卡');
    watchInvitations(this);
  }

  showOrder({count,goal,reward,done}) {
    const g=this.add.graphics();
    g.fillStyle(0x14353a,.25).fillRoundedRect(58,756,604,107,36);
    g.fillStyle(0x083e45).fillRoundedRect(58,748,604,107,36);
    g.lineStyle(4,0xffdf80).strokeRoundedRect(62,752,596,99,32);
    // A seal-shaped tag, three progress notches and a coin use the same palette as the HUD.
    const tag=this.add.graphics().setPosition(117,801).setAngle(-9);
    tag.fillStyle(done?0x04866d:0xd43a24).fillRoundedRect(-33,-33,66,66,12);
    tag.lineStyle(3,0xffeda6).strokeRoundedRect(-29,-29,58,58,9);
    label(this,117,801,done?'赏':'令',39,'#fff3c0',null).setAngle(-9);
    label(this,172,781,'今日军令',28,'#ffe67b',null).setOrigin(0,.5);
    label(this,305,781,'攻占 '+goal+' 座城',26,'#fffdec',null).setOrigin(0,.5);
    const step=250/goal;
    for(let i=0;i<goal;i++){
      const x=172+i*step;
      g.fillStyle(i<count?0x58de9b:0x2d6567).fillRoundedRect(x,815,step-7,17,7);
      if(i<count) g.fillStyle(0xadffb1).fillRoundedRect(x+3,816,step-13,5,2);
    }
    label(this,462,823,count+'/'+goal,24,'#ffffff',null);
    this.add.image(538,800,'royal-items',4).setDisplaySize(53,53);
    label(this,597,786,'+'+reward,31,'#ffe477',null);
    label(this,598,820,done?'已领取':'刀币',21,done?'#8effbe':'#fff5d1',null);
  }
}
