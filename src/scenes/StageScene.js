import Phaser from 'phaser';
import { W,H,COINS } from '../config.js';
import { STAGES,stageById,kingdom } from '../data/levels.js';
import { skinDef,flagDef } from '../data/cosmetics.js';
import { loadCleared,loadBestTimes,loadCampaign,loadProfile,unifiedCount,isStageUnlocked,isStageCleared,nextPlayableStage } from '../save.js';
import { button,toast,attachUnlockCorner,creamPanel } from '../ui/widgets.js';
import { label,mascot,header,tap,deploy,tint } from '../ui/lobbyArt.js';
import { rewardedAvailable } from '../ui/ads.js';
import { medallion,checkMark } from '../ui/campaignArt.js';

const fmtTime=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
const lessons=['拖线合兵，攻下灵寿','升级城池，击退魏韩','火攻破城，五国混战','七雄任选，逐鹿天下'];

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
    label(this,360,178,'已通关  '+n+' / '+STAGES.length,27);
    const route=this.add.graphics();
    const points=STAGES.map((s,i)=>({x:i%2===0?129:179,y:328+i*229}));
    for (let i=1;i<points.length;i++) {
      const a=points[i-1],b=points[i];
      route.lineStyle(20,0x173449,.7).lineBetween(a.x,a.y,b.x,b.y);
      route.lineStyle(11,isStageUnlocked(STAGES[i].id,cleared)?0xffc23d:0x67969b).lineBetween(a.x,a.y,b.x,b.y);
      for(let j=4;j<=6;j++)route.fillStyle(0xfff9ce).fillCircle(a.x+(b.x-a.x)*j/10,a.y+(b.y-a.y)*j/10,4);
    }
    for(const [i,s] of STAGES.entries()){
      const unlocked=isStageUnlocked(s.id,cleared), done=isStageCleared(s.id,cleared);
      this.makeCard(s,points[i],{unlocked,done,current:s.id===next&&!done,best:best[s.id]});
    }
    const hint=n<3?'前三关首通各得 '+COINS.stageFirst+' 刀币':'七国专属旗  '+unifiedCount()+' / 7';
    const badge=this.add.graphics();
    badge.fillStyle(0x11434a,.94).fillRoundedRect(152,1162,416,64,32);
    badge.lineStyle(3,0xffdf85).strokeRoundedRect(152,1162,416,64,32);
    this.add.image(201,1194,'royal-items',4).setDisplaySize(46,46);
    label(this,385,1194,hint,25,'#fff4b4',null);
    attachUnlockCorner(this,()=>this.scene.restart({unlockedToast:true}));
    if(this.unlockedToast) toast(this,'已解锁全部关卡');
    if(['stage1','stage2','stage3'].includes(this.reopen)) this.openSheet(stageById(this.reopen));
  }
  makeCard(s,{x,y},{unlocked,done,current,best}){
    const group=this.add.container(360,y);
    const bg=this.add.graphics(), left=x-360, start=left+101;
    const right=310;
    const king=kingdom(['zhao','wei','yan','qin'][s.num-1]);
    const panel=(dy,color,alpha=1)=>bg.fillStyle(color,alpha).fillRoundedRect(left,-83+dy,right-left,166,28);
    panel(9,0x0c2737,.32);
    panel(4,current?0xb76316:0x113345);
    panel(0,current?0xfff6db:done?0x0e5555:0x153d51,.97);
    bg.lineStyle(4,current?0xffb51c:done?0xffeaa0:0x83b8ba).strokeRoundedRect(left,-83,right-left,166,28);
    medallion(bg,left,0,84,tint(king),current);
    const portrait=mascot(this,left,s.num===4?9:0,s.num===4?51:56,king,{king:s.num===4,mood:unlocked?'happy':'wild'});
    if(!unlocked)portrait.setAlpha(.81);
    const words=(x,y,t,fs,col)=>label(this,x,y,t,fs,col,null).setOrigin(0,.5);
    const head='第 '+s.num+' 关    '+s.factions.length+' 国';
    group.add([bg,portrait,words(start,-51,head,22,current?'#984315':'#ffd992'),
      words(start,-5,s.name,38,current?'#173e4c':'#fff9dc'),
      words(start,49,lessons[s.num-1],24,current?'#436064':'#dfefef')]);
    const sign=this.add.graphics();
    group.add(sign);
    if(done) {
      checkMark(sign,258,-26,21);
      const mark=best!=null?'最快 '+fmtTime(best):'已通关';
      group.add(label(this,290,18,mark,21,'#a4ffcd',null).setOrigin(1,.5));
    } else if(unlocked) {
      sign.fillStyle(0xdc5617).fillRoundedRect(174,-36,110,72,28);
      sign.fillStyle(0xff8726).fillRoundedRect(174,-40,110,70,28);
      group.add(label(this,229,-5,s.num===4?'选国':'出战',29,'#fff9d6','#ad421c'));
    } else {
      sign.lineStyle(7,0xadc7ca).beginPath().arc(255,-16,14,Math.PI,2*Math.PI).strokePath();
      sign.fillStyle(0xadc7ca).fillRoundedRect(231,-16,48,38,8);
      sign.fillStyle(0x204155).fillCircle(255,0,6).fillRoundedRect(252,0,6,11,3);
    }
    tap(this,group,360,y,640,185,()=>{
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
    if (lvl.features.ads && !rewardedAvailable()) add(label(this,360,987,'开局可用火攻，先削弱敌军再出兵',26,'#225967',null));
    deploy(this,{y:1149,ad:lvl.features.ads,warning,objects:objs,depth:303,
      onStart:bonus=>this.scene.start('Game',{stageId:s.id,player:lvl.player,bonus})});
    this.sheet={destroy:()=>objs.forEach(o=>o.destroy())};
  }
  drawMiniPreview(g,lvl,x,y,w,h){
    const xs=lvl.cities.map(c=>c.x),ys=lvl.cities.map(c=>c.y);
    const sc=Math.min((w-24)/(Math.max(...xs)-Math.min(...xs)),(h-24)/(Math.max(...ys)-Math.min(...ys)));
    const cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2;
    const pos=c=>[x+w/2+(c.x-cx)*sc,y+h/2+(c.y-cy)*sc];
    const byId=Object.fromEntries(lvl.cities.map(c=>[c.id,c]));
    g.lineStyle(4,0xfffbe3);
    for(const [a,b] of lvl.roads) g.lineBetween(...pos(byId[a]),...pos(byId[b]));
    for(const c of lvl.cities){
      const f=lvl.factions.find(f=>f.id===c.owner),r=c.type==='capital'?10:6;
      if(c.type==='capital') g.fillStyle(0xffe14a).fillCircle(...pos(c),14);
      g.fillStyle(f?tint(f):0xdcd9c6).fillCircle(...pos(c),r);
      g.lineStyle(2,0x243451).strokeCircle(...pos(c),r);
    }
  }
  closeSheet(){this.sheet?.destroy();this.sheet=null;}
}
