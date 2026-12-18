import Phaser from 'phaser';
import { KINGDOMS,kingdom } from '../data/levels.js';
import { exclusiveFlagOf } from '../data/cosmetics.js';
import { loadCleared,loadCampaign,loadProfile,updateProfile } from '../save.js';
import { button,creamPanel } from '../ui/widgets.js';
import { rewardedAvailable } from '../ui/ads.js';
import { header,label,mascot,tap,deploy,tint } from '../ui/lobbyArt.js';

const difficulty={易:'#057653',中:'#96510c',难:'#bd3a22',极难:'#902447'};

// A selection never starts the battle. The large lower action commits the current pick.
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
    label(this,360,163,'七雄任选其一，与十七国争天下',27);
    const bg=this.add.graphics();
    creamPanel(bg,34,208,652,258,40);
    this.tiles=KINGDOMS.map((k,i)=>this.makeTile(k,i));
    this.select(kingdom(this.reopen)||kingdom(this.profile.lastKingdom)||kingdom('zhao'));

    const save=loadCampaign();
    const warning=save && kingdom(save.player)?'新对局将覆盖当前存档（'+kingdom(save.player).name+'国）':'';
    button(this,174,981,214,76,{label:'换装',fontSize:29,variant:'jade',onClick:()=>this.scene.start('Shop',{
      back:'Pick',pick:this.current.id,returnTo:this.back
    })});
    if(!rewardedAvailable()) label(this,488,981,'占领所有敌国的都城',25);
    deploy(this,{y:1155,ad:true,adX:486,adWidth:375,warning,onStart:bonus=>this.startBattle(bonus)});
  }
  startBattle(bonus){
    updateProfile(p=>{p.lastKingdom=this.current.id;});
    this.scene.start('Game',{stageId:'stage4',player:this.current.id,bonus});
  }
  makeTile(k,i){
    const x=(i<4?111:194)+(i%4)*166,y=i<4?607:820;
    const tile=this.add.container(x,y);
    const bg=this.add.graphics();
    const face=mascot(this,-4,-33,39,k,{king:false,mood:i%2?'proud':'happy'});
    const check=this.add.graphics();
    check.fillStyle(0x008e68).fillCircle(54,-75,19);
    check.lineStyle(5,0xfffbde).lineBetween(45,-75,52,-68).lineBetween(52,-68,64,-81);
    tile.add([bg,face,label(this,0,31,k.name+'国',28,'#133b51',null),
      label(this,0,64,k.difficulty,23,difficulty[k.difficulty],null),check]);
    tap(this,tile,x,y,154,190,()=>this.select(k));
    return {k,tile,bg,check};
  }
  select(k){
    if(this.current===k) return;
    this.current=k;
    for(const {k:f,tile,bg,check} of this.tiles) {
      const on=f===k;
      bg.clear();
      if(on) bg.fillStyle(0xffef70).fillRoundedRect(-81,-104,162,208,37);
      creamPanel(bg,-76,-97,152,194,33);
      bg.fillStyle(tint(f),on ? .47 : .14).fillRoundedRect(-63,-84,126,165,21);
      check.setVisible(on);
      tile.setAlpha(on?1:.96);
    }
    for(const obj of this.preview) obj.destroy();
    const flag=exclusiveFlagOf(k.id);
    const reward=(this.cleared.has('unify:'+k.id)?'已获得  ':'一统奖励  ')+flag.name;
    const ball=mascot(this,145,365,63,k,{skin:this.profile.skin,flag:this.profile.flag});
    this.tweens.add({targets:ball,y:354,duration:230,ease:'Back.Out'});
    this.preview=[ball,label(this,329,272,k.name+'国',44,'#153e51',null),
      label(this,510,274,'难度  '+k.difficulty,27,difficulty[k.difficulty],null),
      label(this,282,341,k.home,24,'#31616c',null).setOrigin(0,.5),
      label(this,282,405,reward,24,'#9b490d',null).setOrigin(0,.5)];
  }
}
