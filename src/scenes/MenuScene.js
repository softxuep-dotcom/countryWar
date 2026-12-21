import Phaser from 'phaser';
import { menuIcon } from '../ui/menuIcons.js';
import { ALL_KINGDOMS, kingdom, stageById } from '../data/levels.js';
import { dailyOrder,loadCleared,loadCampaign,loadProfile,isStageUnlocked,clearedStageCount,nextPlayableStage,unifiedCount,isKingdomUnlocked } from '../save.js';
import { creamPanel,button,coinBadge,toast,attachUnlockCorner } from '../ui/widgets.js';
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
      if(q==='shop') { this.scene.start('Shop',{back:'Menu'});return; }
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
    const unified=unifiedCount(cleared);
    const playable=ALL_KINGDOMS.filter(k=>isKingdomUnlocked(k.id,cleared)).length;

    const settings=button(this,101,84,140,64,{label:'设置',fontSize:27,variant:'ink',onClick:()=>openSettings(this)});
    settings.container.add(menuIcon(this,'gear').setX(-39));
    settings.label.x=19;
    coinBadge(this,689,84,p.coins);
    crest(this,360,235);
    const silk=this.add.graphics();
    for(const side of [-1,1]) {
      const ends=[[161,353],[228,353],[209,381],[228,405],[161,405]].map(([dx,y])=>({x:360+side*dx,y}));
      silk.fillStyle(0x10343f).fillPoints(ends,true);
      silk.fillStyle(0x092637).fillTriangle(360+side*161,405,360+side*161,378,360+side*188,390);
      silk.lineStyle(3,0xf2bf66).lineBetween(360+side*202,363,360+side*192,380);
    }
    silk.fillStyle(0x184953).fillRoundedRect(172,330,376,60,9);
    for(const x of [193,527])silk.fillStyle(0xffcf7f).fillPoints([{x:x-5,y:360},{x,y:352},{x:x+5,y:360},{x,y:368}],true);
    label(this,360,360,'拖线出兵   一统天下',30,'#fff6d5',null);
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
      hero.addAt(flagView(this,p.skin==='plain'?112:143,-65,long?72:89,tint(main),p.flag,main.name),0);
    }
    const animated=!globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if(animated) for (const [i,o] of [left,hero,right].entries()) {
      this.tweens.add({targets:o,y:o.y-12,delay:i*190,duration:980+i*129,ease:'Sine.inOut',yoyo:true,repeat:-1});
    }
    tap(this,hero,350,580,467,282,openShop);
    sparkles(this,[[76,264,17],[626,174,22],[196,457,21],[553,690,14],[647,462,15],[158,686,13]]);
    this.showOrder(dailyOrder());

    let title=done===4?'再战天下':done?'继续闯关':'踏上征程';
    let sub=done===4?'列国专属旗   '+unified+' / '+ALL_KINGDOMS.length:'第 '+next.num+' 关   '+next.name;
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
    const launch=button(this,360,947,604,132,{label:title,sub,fontSize:51,subSize:25,variant:'orange',onClick:action});
    const trim=this.add.graphics();
    for(const side of [-1,1]) {
      for(const [dx,dy] of [[177,0],[215,-11],[200,11]]) {
        trim.fillStyle(0xb26320,.41).fillRoundedRect(side*dx-24,dy-2,48,4,2);
      }
      const x=side*151;
      trim.fillStyle(0xb26320,.76).fillPoints([{x:x-6,y:0},{x,y:-10},{x:x+6,y:0},{x,y:10}],true);
    }
    trim.y=launch.label.y;
    launch.container.add(trim);

    const rail=this.add.graphics();
    creamPanel(rail,44,1048,632,179,24);
    for(const x of [254,466])rail.lineStyle(2,0xe1d5bd).lineBetween(x,1073,x,1202);
    const goPick=()=>unlocked?this.scene.start('Pick',{back:'Menu'}):toast(this,'通关「中原逐鹿」后解锁',1600,762);
    const entries=[
      ['map','选关','已通关 '+done+' / 4',openStage],
      ['city','列国争霸',unlocked?'可选 '+playable+' / '+ALL_KINGDOMS.length+' 国':'第 3 关后解锁',goPick],
      ['chest','府库','皮肤与国旗',openShop],
    ];
    entries.forEach(([icon,caption,hint,action],i)=>{
      const x=150+i*210;
      const group=this.add.container(x,1138,[
        menuIcon(this,icon).setY(-42),
        label(this,0,15,caption,31,'#153743',null),
        label(this,0,57,hint,22,'#546963',null).setFontStyle('normal'),
      ]);
      tap(this,group,x,1138,208,178,action);
    });
    attachUnlockCorner(this,()=>this.scene.restart({unlockedToast:true}));
    if(this.unlockedToast) toast(this,'已解锁全部关卡');
    watchInvitations(this);
  }

  showOrder({count,goal,reward,done}) {
    const g=this.add.graphics();
    g.fillStyle(0x102e3b,.22).fillRoundedRect(58,752,604,104,21);
    g.fillStyle(0x123b48,.98).fillRoundedRect(58,746,604,104,21);
    const tag=this.add.graphics().setPosition(119,798).setAngle(-8);
    tag.fillStyle(done?0x107965:0xbd4638).fillRoundedRect(-31,-31,62,62,10);
    tag.lineStyle(2,0xffefcb).strokeRoundedRect(-26,-26,52,52,7);
    label(this,119,798,done?'赏':'令',37,'#fff3d6',null).setAngle(-8);
    label(this,172,779,'今日军令',27,'#ffda90',null).setOrigin(0,.5);
    label(this,305,779,'攻占 '+goal+' 座城',25,'#fff8e6',null).setOrigin(0,.5);
    const step=250/goal;
    for(let i=0;i<goal;i++) {
      g.fillStyle(i<count?0x6cddb3:0x42636c).fillRoundedRect(172+i*step,814,step-7,12,5);
    }
    label(this,459,819,count+' / '+goal,22,'#e3f1e8',null);
    g.lineStyle(2,0x51747a).lineBetween(505,766,505,830);
    this.add.image(547,797,'royal-items',4).setDisplaySize(49,49);
    label(this,604,780,'+'+reward,29,'#ffda90',null);
    label(this,604,817,done?'已领取':'刀币',21,done?'#a4efc8':'#fff5d1',null);
  }
}
