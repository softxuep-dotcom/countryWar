import Phaser from 'phaser';
import { KINGDOM_GROUPS as pages,OTHER_KINGDOMS,ALL_KINGDOMS,kingdom,buildUnifyLevel } from '../data/levels.js';
import { exclusiveFlagOf } from '../data/cosmetics.js';
import { loadCleared,loadCampaign,loadProfile,updateProfile,unifiedCount,isKingdomUnlocked } from '../save.js';
import { button,creamPanel } from '../ui/widgets.js';
import { rewardedAvailable } from '../ui/ads.js';
import { header,label,mascot,tap,deploy,tint } from '../ui/lobbyArt.js';
import { flagView } from '../ui/cosmetics.js';
import { mountains,lock,campaignWarning } from '../ui/campaignArt.js';

const strategy={
  qin:'守稳函谷，再挥师东进',chu:'从江陵调兵，支援北线',yan:'守好下都，伺机攻灵寿',
  zhao:'先取灵寿，稳住东线',qi:'背海据守，向南取曲阜',wei:'火攻洛邑，先取周都',han:'先固新郑，再图洛邑',
};
const ink='#153743', jade='#107965', muted='#526868';
const difficulty={
  易:{name:'简单',level:1,color:jade},
  中:{name:'普通',level:2,color:'#855616'},
  难:{name:'困难',level:3,color:'#b54032'},
  极难:{name:'极难',level:4,color:'#8f3340'},
};

// 点击国家只切换预览，点击出征才会进入对局。
export class PickScene extends Phaser.Scene {
  constructor(){super('Pick');}
  init(data){
    this.back=data?.back || 'Menu';
    this.reopen=data?.pick;
    this.deployment=data?.deployment || {};
    this.sys.settings.data={};
  }
  create(){
    header(this,'列国争霸',()=>this.scene.start(this.back));
    this.profile=loadProfile();
    this.cleared=loadCleared();
    this.unified=unifiedCount(this.cleared);
    this.warning=campaignWarning(loadCampaign());
    this.current=null;
    this.preview=[];
    this.actions=[];
    this.tiles=[];
    this.page=-1;
    const bg=this.add.graphics();
    creamPanel(bg,34,171,652,288,23);
    bg.lineStyle(2,0xdddbc9).lineBetween(62,378,658,378);
    label(this,649,418,'专属旗  '+this.unified+' / '+ALL_KINGDOMS.length,24,muted,null).setOrigin(1,.5);

    bg.fillStyle(0x153743,.95).fillRoundedRect(34,480,652,74,20);
    this.tabs=pages.map(({title,nations},i)=>{
      const x=144+i*216;
      const tab=this.add.container(x,517);
      const mark=this.add.graphics().fillStyle(0xfff7e6).fillRoundedRect(-103,-31,206,62,15);
      const name=label(this,0,0,title,29,ink,null);
      tab.add([mark,name]);
      tap(this,tab,x,517,216,78,()=>this.showPage(i));
      const last=nations.find(k=>k.id===this.profile.lastKingdom && isKingdomUnlocked(k.id,this.cleared));
      return {mark,name,pick:last || (i===0 ? kingdom('zhao') : nations[0])};
    });
    // 每页记住上次预览；正常进入默认七雄，换装返回时恢复原国家（包括尚未解锁的国家）。
    const reopen=kingdom(this.reopen);
    const page=reopen ? pages.findIndex(p=>p.nations.includes(reopen)) : 0;
    if(reopen) this.tabs[page].pick=reopen;
    this.showPage(page);
    button(this,145,981,198,77,{label:'换装',fontSize:29,variant:'jade',onClick:()=>this.scene.start('Shop',{
      back:'Pick',pick:this.current.id,returnTo:this.back,deployment:this.deployment
    })});
  }

  showPage(index){
    if(this.page===index) return;
    this.page=index;
    this.tabs.forEach(({mark,name},i)=>{
      mark.setVisible(i===index);
      name.setColor(i===index?jade:'#fff7e6');
    });
    for(const {tile,zone} of this.tiles){
      zone.destroy();
      tile.destroy();
    }
    const {nations}=pages[index];
    this.tiles=nations.map((k,i)=>this.makeTile(k,i,nations.length));
    this.select(this.tabs[index].pick);
  }

  makeTile(k,i,count){
    const columns=Math.ceil(count/2), step=columns===4?166:222;
    const rowSize=i<columns?columns:count-columns;
    const x=360+(i%columns-(rowSize-1)/2)*step, y=i<columns?650:830;
    const w=step-16;
    const tile=this.add.container(x,y);
    const bg=this.add.graphics();
    const cleared=this.cleared.has('unify:'+k.id);
    const locked=!isKingdomUnlocked(k.id,this.cleared);
    const face=mascot(this,cleared && columns===4?-8:0,-35,33,k,{king:false});
    const name=label(this,0,20,k.name+'国',29,ink,null);
    const rank=difficulty[k.difficulty];
    const rating=label(this,27,54,rank.name,26,rank.color,null);
    tile.add([bg,face,name,rating]);
    const edge=w/2-25;
    if(cleared) {
      const seal=this.add.graphics();
      seal.fillStyle(0xb54032).fillRoundedRect(edge-15,-73,31,57,8);
      tile.add([seal,label(this,edge,-57,'一',22,'#fff7e6',null),label(this,edge,-33,'统',22,'#fff7e6',null)]);
    }
    const sign=locked ? this.add.graphics().setPosition(edge-3,-49).setScale(.72) : null;
    if(sign) tile.add(sign);
    const zone=tap(this,tile,x,y,w,160,()=>this.select(k));
    return {k,tile,zone,w,bg,name,rating,rank,face,sign};
  }

  select(k){
    if(this.current===k) return;
    const wasPlayable=this.current && isKingdomUnlocked(this.current.id,this.cleared);
    this.current=k;
    this.tabs[this.page].pick=k;
    for(const {k:f,w,bg,name,rating,rank,face,sign} of this.tiles) {
      const on=f===k;
      bg.clear();
      bg.fillStyle(0x0b3038,.28).fillRoundedRect(-w/2,-74,w,160,20);
      bg.fillStyle(on?0x107965:sign?0xe2ebe6:0xfff7e6).fillRoundedRect(-w/2,-80,w,160,20);
      if(on) bg.lineStyle(4,0xffc353).strokeRoundedRect(1-w/2,-79,w-2,158,19);
      if(sign) {
        lock(sign.clear(),0,0,on);
        face.setAlpha(on?1:.78);
      }
      name.setColor(on?'#fff7e6':ink);
      rating.setColor(on?'#ffe29e':rank.color);
      for (let i=0;i<4;i++) {
        const h=8+5*i;
        bg.fillStyle(on?0xffe29e:0x153743,i<rank.level?1:.16).fillRoundedRect(-53+i*11,64-h,7,h,2);
      }
    }
    this.renderPreview(k);
    if(!wasPlayable || !isKingdomUnlocked(k.id,this.cleared)) this.renderActions(k);
  }

  renderPreview(k){
    for(const obj of this.preview) {
      this.tweens.killTweensOf(obj);
      obj.destroy();
    }
    const opening=buildUnifyLevel(k.id);
    const cities=opening.cities.filter(c=>c.owner===k.id);
    const capital=cities.find(c=>c.type==='capital');
    const troops=cities.reduce((sum,c)=>sum+c.troops,0);
    const earned=this.cleared.has('unify:'+k.id);
    const rank=difficulty[k.difficulty];
    const flag=exclusiveFlagOf(k.id);
    const scenery=this.add.graphics();
    mountains(scenery,170,293,91,tint(k));
    const ball=mascot(this,136,296,61,k,{skin:this.profile.skin,flag:this.profile.flag});
    if(!globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.tweens.add({targets:ball,y:{from:308,to:296},duration:180,ease:'Cubic.Out'});
    }
    const row=(y,str,fs,col=ink)=>label(this,308,y,str,fs,col,null).setOrigin(0,.5);
    const home=row(261,k.home,25,muted).setFontStyle('normal');
    home.setScale(Math.min(1,343/home.width));
    this.preview=[
      scenery,ball,home,row(215,k.name+'国',43),
      label(this,645,219,'难度  '+rank.name,27,rank.color,null).setOrigin(1,.5),
      row(305,'都城 '+capital.name+'  '+cities.length+'城  '+troops+'兵  '+opening.startGold+'金',25),
      row(347,k.strategy || strategy[k.id],25,jade),
      flagView(this,78,446,44,tint(k),flag.id,k.name),
      label(this,143,418,earned?'已一统':'一统奖励',25,earned?jade:muted,null).setOrigin(0,.5),
      label(this,265,418,flag.name,27,ink,null).setOrigin(0,.5),
    ];
  }

  renderActions(k){
    for(const obj of this.actions) obj.destroy();
    this.actions=[];
    // 锁定预览不创建广告或出征触区。切回已解锁国家时仍使用本次准备的援兵。
    if(!isKingdomUnlocked(k.id,this.cleared)){
      const n=k.unlockAt;
      const progress=this.add.graphics();
      const step=360/n;
      for(let i=0;i<n;i++){
        progress.fillStyle(i<this.unified?0xffc353:0x153743,i<this.unified?1:.7).fillRoundedRect(296+step*i,993,step-8,14,6);
      }
      const locked=button(this,360,1155,512,106,{label:k.name+'国尚未解锁',fontSize:34,
        sub:n===1?'任选一国，一统天下后解锁':'用 '+n+' 个不同国家一统天下后解锁',subSize:24,variant:'muted'});
      locked.zone.disableInteractive();
      this.actions.push(progress,label(this,472,960,'已一统  '+this.unified+' / '+n+' 国',28),locked);
      return;
    }
    const deployment=this.deployment;
    if(!rewardedAvailable() && !deployment.reinforced) {
      const next=OTHER_KINGDOMS.filter(k=>k.unlockAt===this.unified+1 && !this.cleared.has('unify:'+k.id));
      let title='为家乡出战',hint='守住都城，成为最后的赢家';
      if(next.length) {
        title=this.unified ? '用尚未一统的国家取胜' : '首次一统天下';
        hint='解锁'+next.map(k=>k.name).join('、');
      }
      this.actions.push(label(this,471,960,title,28),label(this,471,1001,hint,25));
    }
    deploy(this,{y:1155,ad:true,adX:472,adWidth:400,warning:this.warning,deployment,objects:this.actions,
      onStart:(bonus,rewardedThisGame)=>this.startBattle(bonus,rewardedThisGame)});
  }

  startBattle(bonus,rewardedThisGame){
    if(!isKingdomUnlocked(this.current.id)) return;
    updateProfile(p=>{p.lastKingdom=this.current.id;});
    this.scene.start('Game',{stageId:'stage4',player:this.current.id,bonus,rewardedThisGame});
  }
}
