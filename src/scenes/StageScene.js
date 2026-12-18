import Phaser from 'phaser';
import { W,H } from '../config.js';
import { STAGES,stageById,kingdom } from '../data/levels.js';
import { skinDef,flagDef } from '../data/cosmetics.js';
import { loadCleared,loadBestTimes,loadCampaign,loadProfile,unifiedCount,isStageUnlocked,isStageCleared,nextPlayableStage } from '../save.js';
import { button,toast,attachUnlockCorner,creamPanel } from '../ui/widgets.js';
import { label,mascot,header,tap,deploy,tint } from '../ui/lobbyArt.js';

const fmtTime=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
const lessons=['拖线派兵，攻下中山国都城','升级城池，抵御魏、韩两国','学会火攻，双指缩放大地图','挑选一国，争夺天下'];

export class StageScene extends Phaser.Scene {
  constructor(){super('Stage');}
  init(data){
    this.reopen=data?.pick;
    this.unlockedToast=!!data?.unlockedToast;
  }
  create(){
    header(this,'征 程',()=>this.scene.start('Menu'));
    this.sheet=null;
    const cleared=loadCleared(), best=loadBestTimes(), next=nextPlayableStage(cleared);
    const n=STAGES.filter(s=>isStageCleared(s.id,cleared)).length;
    label(this,360,171,'已通关  '+n+' / '+STAGES.length,28);
    for(const s of STAGES){
      const unlocked=isStageUnlocked(s.id,cleared), done=isStageCleared(s.id,cleared);
      this.makeCard(s,314+(s.num-1)*236,{unlocked,done,current:s.id===next&&!done,best:best[s.id]});
    }
    label(this,360,1194,'每关首次通关可得 100 刀币',25,'#fff8bd');
    attachUnlockCorner(this,()=>this.scene.restart({unlockedToast:true}));
    if(this.unlockedToast) toast(this,'已解锁全部关卡');
    if(['stage1','stage2','stage3'].includes(this.reopen)) this.openSheet(stageById(this.reopen));
  }
  makeCard(s,y,{unlocked,done,current,best}){
    const cont=this.add.container(360,y);
    const bg=this.add.graphics();
    creamPanel(bg,-316,-102,632,204,34);
    if(current) bg.lineStyle(6,0xff9921).strokeRoundedRect(-308,-94,616,188,27);
    const tag=unlocked?(done?0x1c9465:0xee6226):0x58778b;
    bg.fillStyle(tag).fillRoundedRect(-142,-74,105,41,20);
    cont.add([bg,label(this,-90,-54,'第 '+s.num+' 关',22,'#fffee5',null)]);
    const king=[kingdom('zhao'),kingdom('wei'),kingdom('yan'),kingdom('qin')][s.num-1];
    const portrait=mascot(this,-224,1,48,king,{king:s.num===4,mood:unlocked?'happy':'wild'});
    cont.add(portrait);
    const countries=s.num===4?'一统 '+unifiedCount()+'/7 国':s.factions.map(f=>f.name).join(s.num===3?' ':' · ');
    cont.add(label(this,-225,65,countries,21,'#366064',null));
    cont.add(label(this,-14,-54,s.tag,22,'#5b6e6e',null).setOrigin(0,.5));
    cont.add(label(this,-142,3,s.name,39,'#103e4b',null).setOrigin(0,.5));
    const state=done?(best?'最快 '+fmtTime(best):'已通关'):!unlocked?'先过第 '+(s.num-1)+' 关':'出战  ›';
    cont.add(label(this,284,1,state,done||!unlocked?22:31,done?'#017553':!unlocked?'#567286':'#c94a14',null).setOrigin(1,.5));
    cont.add(label(this,-142,59,lessons[s.num-1],23,'#475957',null).setOrigin(0,.5));
    tap(this,cont,360,y,630,202,()=>{
      if(!unlocked){toast(this,'通关「'+STAGES[s.num-2].name+'」后解锁');return;}
      if(s.num===4) this.scene.start('Pick',{back:'Stage'});
      else this.openSheet(s);
    });
  }
  openSheet(s){
    this.sheet?.destroy();
    const p=loadProfile(),save=loadCampaign(),lvl=s.level;
    const objs=[],add=o=>{objs.push(o.setDepth(303));return o;};
    const top=353;
    const dim=this.add.rectangle(W/2,H/2,W*6,H*3,0x051c32,.63).setDepth(300).setInteractive();
    dim.on('pointerup',p=>{if(p.worldY<top-24)this.closeSheet();});
    const g=this.add.graphics().setDepth(301);
    creamPanel(g,24,top,672,892,48);
    objs.push(g,dim);
    add(label(this,360,426,'第 '+s.num+' 关   '+s.name,43,'#124152',null));
    add(button(this,627,424,78,70,{label:'×',fontSize:40,variant:'teal',onClick:()=>this.closeSheet()}));
    g.fillStyle(0xb6e2ce).fillRoundedRect(64,496,216,219,28);
    this.drawMiniPreview(g,lvl,74,502,196,202);
    const enemies=lvl.factions.filter(f=>f.id!==lvl.player).map(f=>f.name).join('、');
    for(const [i,str] of ['我方   '+kingdom(lvl.player).name+'国','对手   '+enemies,'攻下 '+(lvl.factions.length-1)+' 座敌国都城','共 '+lvl.cities.length+' 座城池',s.mapDesc].entries()){
      add(label(this,306,513+i*45,str,i===4?22:25,i===2?'#c74711':'#245259',null).setOrigin(0,.5));
    }
    add(label(this,360,772,s.newFeature,25,'#874017',null));
    add(mascot(this,118,874,36,kingdom(lvl.player),{skin:p.skin,flag:p.flag}));
    add(button(this,425,865,440,83,{label:skinDef(p.skin).name+' · '+flagDef(p.flag).name+'   换装 ›',fontSize:27,variant:'jade',
      onClick:()=>this.scene.start('Shop',{back:'Stage',pick:s.id})}));
    const warning=lvl.features.save && save && kingdom(save.player)?'新对局将覆盖「'+stageById(save.stageId).name+'」的存档':'';
    deploy(this,{y:1149,ad:lvl.features.ads,warning,objects:objs,depth:303,
      onStart:bonus=>this.scene.start('Game',{stageId:s.id,player:lvl.player,bonus})});
    this.sheet={destroy:()=>objs.forEach(o=>o.destroy())};
  }
  drawMiniPreview(g,lvl,x,y,w,h){
    const mw=lvl.mapSize?.w||W,mh=lvl.mapSize?.h||H,sc=Math.min(w/mw,h/mh);
    const pos=c=>[x+w/2+(c.x-mw/2)*sc,y+h/2+(c.y-mh/2)*sc];
    const byId=Object.fromEntries(lvl.cities.map(c=>[c.id,c]));
    g.lineStyle(4,0xfffbe3);
    for(const [a,b] of lvl.roads) g.lineBetween(...pos(byId[a]),...pos(byId[b]));
    for(const c of lvl.cities){
      const f=lvl.factions.find(f=>f.id===c.owner),r=c.type==='capital'?10:6;
      g.fillStyle(f?tint(f):0xdcd9c6).fillCircle(...pos(c),r);
      g.lineStyle(2,0x243451).strokeCircle(...pos(c),r);
    }
  }
  closeSheet(){this.sheet?.destroy();this.sheet=null;}
}
