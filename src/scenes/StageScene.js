import Phaser from 'phaser';
import { W,H,COINS } from '../config.js';
import { ALL_KINGDOMS,STAGES,stageById,kingdom } from '../data/levels.js';
import { skinDef,flagDef } from '../data/cosmetics.js';
import { loadCleared,loadBestTimes,loadCampaign,loadProfile,unifiedCount,isStageUnlocked,isStageCleared,nextPlayableStage } from '../save.js';
import { button,toast,attachUnlockCorner,creamPanel } from '../ui/widgets.js';
import { label,mascot,header,tap,deploy,tint } from '../ui/lobbyArt.js';
import { rewardedAvailable } from '../ui/ads.js';
import { mountains,checkMark,lock,campaignWarning } from '../ui/campaignArt.js';
import { clock } from '../challenge.js';

const lessons=['拖线合兵，攻下灵寿','升级城池，击退魏韩','火攻破城，五国混战','七雄任选，逐鹿天下'];
const ink='#153743', jade='#107965', muted='#526868';

export class StageScene extends Phaser.Scene {
  constructor(){super('Stage');}
  init(data){
    this.reopen=data?.pick;
    this.deployment=data?.deployment;
    this.unlockedToast=!!data?.unlockedToast;
    // Phaser 在下次无参进入时会复用上次的 data，详情页只应在换装返回时自动展开一次。
    this.sys.settings.data={};
  }

  create(){
    header(this,'征程',()=>this.scene.start('Menu'));
    this.sheet=null;
    const cleared=loadCleared(), best=loadBestTimes(), next=nextPlayableStage(cleared);
    const n=STAGES.filter(s=>isStageCleared(s.id,cleared)).length;
    label(this,47,198,'通关进度',27).setOrigin(0,.5);
    label(this,671,198,n+' / '+STAGES.length,29).setOrigin(1,.5);
    const route=this.add.graphics();
    for(const [i,s] of STAGES.entries()){
      const unlocked=isStageUnlocked(s.id,cleared), done=isStageCleared(s.id,cleared);
      const step=382/STAGES.length;
      route.fillStyle(done?0xffc353:0xfff7e6,done?1:.32).fillRoundedRect(190+step*i,191,step-8,14,5);
      const y=349+i*220;
      if(i) route.lineStyle(5,unlocked?0xffc353:0xd6e1dc,.75).lineBetween(132,y-132,132,y-88);
      this.makeCard(s,y,{unlocked,done,current:s.id===next&&!done,best:best[s.id]});
    }
    const hint=n<3?'前三关首次通关各得 '+COINS.stageFirst+' 刀币':'列国专属旗已收集  '+unifiedCount()+' / '+ALL_KINGDOMS.length;
    const reward=label(this,384,1180,hint,27);
    if (n<3) this.add.image(350-reward.width/2,1180,'royal-items',4).setDisplaySize(47,47);
    else reward.setX(360);
    attachUnlockCorner(this,()=>this.scene.restart({unlockedToast:true}));
    if(this.unlockedToast) toast(this,'已解锁全部关卡');
    if(['stage1','stage2','stage3'].includes(this.reopen)) this.openSheet(stageById(this.reopen),this.deployment);
  }

  makeCard(s,y,{unlocked,done,current,best}){
    const group=this.add.container(360,y);
    const bg=this.add.graphics();
    if (unlocked) {
      creamPanel(bg,-324,-94,648,188,23);
      if (current) bg.lineStyle(4,0xffc353).strokeRoundedRect(-323,-93,646,186,22);
    } else {
      bg.fillStyle(0x0b3038,.24).fillRoundedRect(-324,-89,648,188,23);
      bg.fillStyle(0xe2ebe6).fillRoundedRect(-324,-94,648,188,23);
    }
    const king=kingdom(['zhao','wei','yan','qin'][s.num-1]);
    mountains(bg,-228,3,67,tint(king));
    group.add(bg);
    const art=this.add.container(-228,0);
    if (s.num===2) {
      art.add([mascot(this,32,-5,36,kingdom('han'),{king:false}),mascot(this,-21,16,42,king)]);
    } else {
      if (s.num===3) art.add(this.add.image(36,-25,'royal-items',5).setDisplaySize(87,101));
      art.add(mascot(this,s.num===3?-21:0,13,50,king,{king:s.num!==3,mood:s.num===4?'stern':'happy'}));
    }
    if (!unlocked) art.setAlpha(.69);
    group.add(art);
    const words=(x,y,t,fs,col)=>label(this,x,y,t,fs,col,null).setOrigin(0,.5);
    group.add([
      words(-123,-54,'第 '+s.num+' 关   ·   '+s.factions.length+' 国',24,unlocked?jade:muted),
      words(-123,-4,s.name,40,unlocked?ink:'#435d62'),
      words(-123,52,lessons[s.num-1],26,muted).setFontStyle('normal'),
    ]);
    const sign=this.add.graphics();
    group.add(sign);
    if(done) {
      checkMark(sign,238,-24,21);
      group.add(label(this,238,27,best!=null?'最快 '+clock(best):'已通关',23,jade,null));
    } else if(!unlocked) {
      lock(sign,240,0);
    }
    const choose=()=>{
      if(!unlocked){toast(this,'通关「'+STAGES[s.num-2].name+'」后解锁',1600,198);return;}
      if(s.num===4) this.scene.start('Pick',{back:'Stage'});
      else this.openSheet(s);
    };
    tap(this,group,360,y,648,188,choose);
    if(unlocked&&!done) button(this,595,y,128,78,{
      label:s.num===4?'选国':'出战',variant:current?'orange':'jade',fontSize:30,onClick:choose,
    });
  }

  openSheet(s,deployment={}){
    this.__toast?.destroy();
    this.sheet?.destroy();
    const p=loadProfile(),save=loadCampaign(),lvl=s.level;
    const objs=[],add=o=>{objs.push(o.setDepth(303));return o;};
    const write=(x,y,t,fs,col=ink)=>{
      const item=add(label(this,x,y,t,fs,col,null));
      return col===muted?item.setFontStyle('normal'):item;
    };
    const top=238;
    const dim=this.add.rectangle(W/2,H/2,W*6,H*3,0x092430,.74).setDepth(300).setInteractive();
    dim.on('pointerup',p=>{if(!p.wasCanceled && p.worldY<top)this.closeSheet();});
    const g=this.add.graphics().setDepth(301);
    creamPanel(g,34,top,652,986,24);
    objs.push(g,dim);
    write(72,301,'第 '+s.num+' 关',27,jade).setOrigin(0,.5);
    write(190,299,s.name,42).setOrigin(0,.5);
    add(button(this,611,301,80,76,{label:'×',fontSize:42,variant:'teal',onClick:()=>this.closeSheet()}));
    for (const y of [358,765,922]) g.lineStyle(2,0xdddbc9).lineBetween(69,y,651,y);

    this.drawMiniPreview(g,lvl,65,381,245,245,write);
    const enemies=lvl.factions.filter(f=>f.id!==lvl.player).map(f=>f.name);
    const home=lvl.cities.find(c=>c.type==='capital' && c.owner===lvl.player);
    const rows=[['我方',kingdom(lvl.player).name+'国 · '+home.name],['敌国',enemies.join('、')],['城池',lvl.cities.length+' 座']];
    for (const [i,[key,value]] of rows.entries()){
      write(340,421+i*54,key,27,muted).setOrigin(0,.5);
      write(424,421+i*54,value,29,i===0?jade:ink).setOrigin(0,.5);
    }
    write(340,585,lvl.scrollable?'拖动地图，双指缩放':s.mapDesc,26,muted).setOrigin(0,.5);
    const goal=s.num===1?'攻下中山国都城灵寿':'守住'+home.name+'，击败其余 '+enemies.length+' 国';
    write(360,670,goal,33);
    write(360,722,lvl.features.save?'火攻破城 · 大地图 · 自动存档':s.newFeature,26,jade);

    add(mascot(this,124,852,44,kingdom(lvl.player),{skin:p.skin,flag:p.flag}));
    write(252,818,'出战装扮',25,muted).setOrigin(0,.5);
    const appearance=write(252,865,skinDef(p.skin).name+' · '+flagDef(p.flag).name,25).setOrigin(0,.5);
    appearance.setScale(Math.min(1,244/appearance.width));
    add(button(this,578,844,143,80,{label:'换装',fontSize:29,variant:'jade',
      onClick:()=>this.scene.start('Shop',{back:'Stage',pick:s.id,deployment})}));

    const warning=lvl.features.save ? campaignWarning(save) : '';
    if (lvl.features.ads && !rewardedAvailable() && !deployment.reinforced) write(360,989,
      lvl.features.fire ? '开局可用火攻，先削弱敌军再出兵' : '开局有 '+lvl.startGold+' 金，点己方城池即可升级',26,muted);
    deploy(this,{y:1149,ad:lvl.features.ads,warning,deployment,objects:objs,depth:303,
      onStart:(bonus,rewardedThisGame)=>this.scene.start('Game',{stageId:s.id,player:lvl.player,bonus,rewardedThisGame})});
    this.sheet={destroy:()=>objs.forEach(o=>o.destroy())};
  }

  drawMiniPreview(g,lvl,x,y,w,h,write){
    const xs=lvl.cities.map(c=>c.x),ys=lvl.cities.map(c=>c.y);
    const sc=Math.min((w-49)/(Math.max(...xs)-Math.min(...xs)),(h-49)/(Math.max(...ys)-Math.min(...ys)));
    const cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2;
    const pos=c=>[x+w/2+(c.x-cx)*sc,y+h/2+(c.y-cy)*sc];
    const byId=Object.fromEntries(lvl.cities.map(c=>[c.id,c]));
    g.fillStyle(0xd1e6d8).fillRoundedRect(x,y,w,h,19);
    for (const river of lvl.land.rivers || []) {
      const path=river.map(([rx,ry])=>({
        x:Phaser.Math.Clamp(x+w/2+(rx-cx)*sc,x,x+w),
        y:Phaser.Math.Clamp(y+h/2+(ry-cy)*sc,y+19,y+h-19),
      }));
      g.lineStyle(6,0x86c9cf).strokePoints(path);
    }
    g.lineStyle(4,0xfff9eb);
    for(const [a,b] of lvl.roads) g.lineBetween(...pos(byId[a]),...pos(byId[b]));
    for(const c of lvl.cities){
      const f=lvl.factions.find(f=>f.id===c.owner);
      const [px,py]=pos(c);
      if(c.type==='capital') {
        const width=f.name.length===1?34:62;
        g.fillStyle(tint(f)).fillRoundedRect(px-width/2,py-17,width,34,8);
        g.lineStyle(2,0x254c52).strokeRoundedRect(px-width/2,py-17,width,34,8);
        write(px,py,f.name,24,f.id==='zhongshan'?'#fff7e6':ink);
      } else {
        g.fillStyle(f?tint(f):0xfffbef).fillCircle(px,py,7);
        g.lineStyle(2,0x254c52).strokeCircle(px,py,7);
      }
    }
  }
  closeSheet(){this.sheet?.destroy();this.sheet=null;}
}
