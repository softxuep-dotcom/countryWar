import Phaser from 'phaser';
import { VERSION } from '../config.js';
import { KINGDOMS, kingdom, stageById } from '../data/levels.js';
import { loadCleared,loadCampaign,loadProfile,isStageUnlocked,clearedStageCount,nextPlayableStage } from '../save.js';
import { text,button,coinBadge,toast,attachUnlockCorner } from '../ui/widgets.js';
import { backdrop,crest,label,mascot,sparkles,tap } from '../ui/lobbyArt.js';
import { openSettings } from '../ui/settings.js';

export class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }
  init(data) { this.unlockedToast=!!data?.unlockedToast; }

  create() {
    const q=new URLSearchParams(globalThis.location?.search || '').get('play');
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
    const saved=save && kingdom(save.player);
    const done=clearedStageCount(cleared);
    const next=stageById(nextPlayableStage(cleared));
    const openShop=()=>this.scene.start('Shop',{back:'Menu'});
    const openStage=()=>this.scene.start('Stage');
    const unlocked=isStageUnlocked('stage4',cleared);
    const unified=KINGDOMS.filter(k=>cleared.has('unify:'+k.id)).length;

    button(this,99,104,132,75,{label:'设置',fontSize:29,variant:'teal',onClick:()=>openSettings(this)});
    coinBadge(this,686,104,p.coins);
    crest(this,360,272);
    const ribbon=this.add.graphics();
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
    label(this,360,395,'拖线出兵   一统天下',30,'#fff8d7','#8d2815');
    const main=saved || kingdom(p.lastKingdom) || kingdom('zhao');
    const illustrated=this.textures.exists('royal-items');
    const cast=(frame,x,y,size,angle)=>{
      const shadow=this.add.ellipse(0,size*.405,size*.7,size*.12,0x052847,.23);
      const ball=this.add.image(0,0,'royal-items',frame).setDisplaySize(size,size).setAngle(angle);
      return this.add.container(x,y,[shadow,ball]);
    };
    const left=illustrated ? cast(7,150,626,231,-12) : mascot(this,133,635,68,kingdom('yan'),{king:false,mood:'proud'});
    const right=illustrated ? cast(8,565,643,215,10) : mascot(this,585,635,68,kingdom('wei'),{king:false,mood:'stern'});
    const hero=illustrated && main.id==='zhao' && p.skin==='plain' && p.flag==='plain'
      ? cast(6,358,603,349,-4)
      : mascot(this,324,650,110,main,{skin:p.skin,flag:p.flag});
    for (const [i,o] of [left,hero,right].entries()) {
      this.tweens.add({targets:o,y:o.y-12,delay:i*190,duration:980+i*129,ease:'Sine.inOut',yoyo:true,repeat:-1});
    }
    tap(this,hero,350,630,467,282,openShop);
    sparkles(this,[[89,301,17],[609,193,22],[210,513,21],[555,701,14],[643,515,15],[162,716,13]]);

    let title='踏上征程', sub=done===4?'四关全通   重温战役':'第 '+next.num+' 关   '+next.name;
    let action=openStage;
    if(saved) {
      const stage=stageById(save.stageId || 'stage4');
      const foes=Object.entries(save.snap.factions || {}).filter(([id])=>id!==saved.id);
      const dead=foes.filter(([,state])=>!state[0]).length;
      const pct=Math.round(100*save.snap.cities.filter(([id])=>id===saved.id).length/save.snap.cities.length);
      title='继续征战';
      sub=stage.name+'   灭国 '+dead+'/'+foes.length+'   城池 '+pct+'%';
      action=()=>this.scene.start('Game',{stageId:stage.id,player:saved.id,resume:true});
    }
    button(this,360,864,528,142,{label:title,sub,fontSize:53,subSize:25,variant:'orange',onClick:action});
    if(saved) button(this,360,1004,446,83,{label:'重选关卡    '+done+'/4',fontSize:31,variant:'teal',onClick:openStage});
    const y=saved?1139:1055;
    button(this,228,y,329,114,{label:'列国争霸',sub:unlocked?'已一统 '+unified+'/7 国':'通关第 3 关解锁',fontSize:35,subSize:23,
      variant:unlocked?'jade':'muted',onClick:()=>unlocked?this.scene.start('Pick',{back:'Menu'}):toast(this,'通关「中原逐鹿」后解锁',1600,762)});
    button(this,537,y,242,114,{label:'府库',sub:'皮肤与国旗',fontSize:35,subSize:23,variant:'jade',onClick:openShop});
    text(this,360,1238,'v'+VERSION,{fontSize:'18px',color:'#fffde3',stroke:'#174842',strokeThickness:4}).setOrigin(.5);
    attachUnlockCorner(this,()=>this.scene.restart({unlockedToast:true}));
    if(this.unlockedToast) toast(this,'已解锁全部关卡');
  }
}
