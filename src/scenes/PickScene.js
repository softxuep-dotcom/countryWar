import Phaser from 'phaser';
import { KINGDOMS,kingdom,buildUnifyLevel } from '../data/levels.js';
import { exclusiveFlagOf } from '../data/cosmetics.js';
import { loadCleared,loadCampaign,loadProfile,updateProfile } from '../save.js';
import { button,creamPanel } from '../ui/widgets.js';
import { rewardedAvailable } from '../ui/ads.js';
import { header,label,mascot,tap,deploy,tint } from '../ui/lobbyArt.js';
import { flagView } from '../ui/cosmetics.js';
import { mountains,checkMark } from '../ui/campaignArt.js';

const strategy={
  qin:'守稳函谷，再挥师东进',chu:'从江陵调兵，支援北线',yan:'守好下都，伺机攻灵寿',
  zhao:'先取灵寿，稳住东线',qi:'背海据守，向南取曲阜',wei:'重兵守邺，防赵国南下',han:'先固新郑，再图洛邑',
};
const ink='#153743', jade='#107965', muted='#526868';
const difficulty={易:jade,中:'#916019',难:'#bd4638',极难:'#8f3340'};

// 点击国家只切换预览，点击出征才会进入对局。
export class PickScene extends Phaser.Scene {
  constructor(){super('Pick');}
  init(data){
    this.back=data?.back || 'Menu';
    this.reopen=data?.pick;
  }
  create(){
    header(this,'列国争霸',()=>this.scene.start(this.back));
    this.profile=loadProfile();
    this.cleared=loadCleared();
    this.current=null;
    this.preview=[];
    const collected=KINGDOMS.filter(k=>this.cleared.has('unify:'+k.id)).length;
    const bg=this.add.graphics();
    creamPanel(bg,34,176,652,321,23);
    bg.lineStyle(2,0xdddbc9).lineBetween(62,406,658,406);
    label(this,649,450,'专属旗  '+collected+' / '+KINGDOMS.length,24,muted,null).setOrigin(1,.5);
    this.tiles=KINGDOMS.map((k,i)=>this.makeTile(k,i));
    this.select(kingdom(this.reopen)||kingdom(this.profile.lastKingdom)||kingdom('zhao'));

    const save=loadCampaign();
    const warning=save?'新对局将覆盖当前存档（'+kingdom(save.player).name+'国）':'';
    button(this,145,981,198,77,{label:'换装',fontSize:29,variant:'jade',onClick:()=>this.scene.start('Shop',{
      back:'Pick',pick:this.current.id,returnTo:this.back
    })});
    if(!rewardedAvailable()) {
      label(this,471,960,'为家乡出战',28);
      label(this,471,1001,'守住都城，成为最后的赢家',24);
    }
    deploy(this,{y:1155,ad:true,adX:472,adWidth:400,warning,onStart:bonus=>this.startBattle(bonus)});
  }

  startBattle(bonus){
    updateProfile(p=>{p.lastKingdom=this.current.id;});
    this.scene.start('Game',{stageId:'stage4',player:this.current.id,bonus});
  }

  makeTile(k,i){
    const x=(i<4?111:194)+(i%4)*166,y=i<4?618:814;
    const tile=this.add.container(x,y);
    const bg=this.add.graphics(), seal=this.add.graphics();
    const face=mascot(this,0,-29,43,k,{king:false});
    if(this.cleared.has('unify:'+k.id))checkMark(seal,50,-62,16);
    const name=label(this,0,30,k.name+'国',28,ink,null);
    const rating=label(this,0,63,k.difficulty,23,difficulty[k.difficulty],null);
    tile.add([bg,face,seal,name,rating]);
    tap(this,tile,x,y,150,178,()=>this.select(k));
    return {k,bg,name,rating};
  }

  select(k){
    if(this.current===k) return;
    this.current=k;
    for(const {k:f,bg,name,rating} of this.tiles) {
      const on=f===k;
      bg.clear();
      bg.fillStyle(0x0b3038,.28).fillRoundedRect(-75,-83,150,178,20);
      bg.fillStyle(on?0x107965:0xfff7e6).fillRoundedRect(-75,-89,150,178,20);
      if(on) bg.lineStyle(4,0xffc353).strokeRoundedRect(-74,-88,148,176,19);
      name.setColor(on?'#fff7e6':ink);
      rating.setColor(on?'#ffe29e':difficulty[f.difficulty]);
    }
    for(const obj of this.preview) {
      this.tweens.killTweensOf(obj);
      obj.destroy();
    }
    const cities=buildUnifyLevel(k.id).cities.filter(c=>c.owner===k.id);
    const capital=cities.find(c=>c.type==='capital');
    const troops=cities.reduce((sum,c)=>sum+c.troops,0);
    const earned=this.cleared.has('unify:'+k.id);
    const flag=exclusiveFlagOf(k.id);
    const scenery=this.add.graphics();
    mountains(scenery,170,309,94,tint(k));
    const ball=mascot(this,136,316,63,k,{skin:this.profile.skin,flag:this.profile.flag});
    if(!globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.tweens.add({targets:ball,y:{from:328,to:316},duration:180,ease:'Cubic.Out'});
    }
    const row=(y,str,fs,col=ink)=>label(this,308,y,str,fs,col,null).setOrigin(0,.5);
    const home=row(274,k.home,25,muted).setFontStyle('normal');
    home.setScale(Math.min(1,343/home.width));
    this.preview=[
      scenery,ball,home,row(223,k.name+'国',43),
      label(this,645,227,'难度  '+k.difficulty,25,difficulty[k.difficulty],null).setOrigin(1,.5),
      row(325,'都城 '+capital.name+'    '+cities.length+' 城    '+troops+' 兵',26),
      row(370,strategy[k.id],25,jade),
      flagView(this,78,478,44,tint(k),flag.id,k.name),
      label(this,143,450,earned?'已获得':'一统奖励',24,earned?jade:muted,null).setOrigin(0,.5),
      label(this,265,450,flag.name,27,ink,null).setOrigin(0,.5),
    ];
  }
}
