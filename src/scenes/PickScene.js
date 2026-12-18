import Phaser from 'phaser';
import { KINGDOMS,kingdom,buildUnifyLevel } from '../data/levels.js';
import { exclusiveFlagOf } from '../data/cosmetics.js';
import { loadCleared,loadCampaign,loadProfile,updateProfile } from '../save.js';
import { button,creamPanel } from '../ui/widgets.js';
import { rewardedAvailable } from '../ui/ads.js';
import { header,label,mascot,tap,deploy,tint } from '../ui/lobbyArt.js';
import { medallion,checkMark } from '../ui/campaignArt.js';

const strategy={
  qin:'守稳函谷，再挥师东进',chu:'从江陵调兵，支援北线',yan:'守好下都，伺机攻灵寿',
  zhao:'先取灵寿，稳住东线',qi:'背海据守，向南取曲阜',wei:'重兵守邺，防赵国南下',han:'先固新郑，再图洛邑',
};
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
    const collected=KINGDOMS.filter(k=>this.cleared.has('unify:'+k.id)).length;
    label(this,360,171,'为家乡出战     专属旗 '+collected+' / 7',27);
    const bg=this.add.graphics();
    creamPanel(bg,34,216,652,272,40);
    this.tiles=KINGDOMS.map((k,i)=>this.makeTile(k,i));
    this.select(kingdom(this.reopen)||kingdom(this.profile.lastKingdom)||kingdom('zhao'));

    const save=loadCampaign();
    const warning=save && kingdom(save.player)?'新对局将覆盖当前存档（'+kingdom(save.player).name+'国）':'';
    button(this,174,981,214,76,{label:'换装',fontSize:29,variant:'jade',onClick:()=>this.scene.start('Shop',{
      back:'Pick',pick:this.current.id,returnTo:this.back
    })});
    if(!rewardedAvailable()) label(this,488,981,'攻下 17 国都城，一统天下',25);
    deploy(this,{y:1155,ad:true,adX:486,adWidth:375,warning,onStart:bonus=>this.startBattle(bonus)});
  }
  startBattle(bonus){
    updateProfile(p=>{p.lastKingdom=this.current.id;});
    this.scene.start('Game',{stageId:'stage4',player:this.current.id,bonus});
  }
  makeTile(k,i){
    const x=(i<4?111:194)+(i%4)*166,y=i<4?607:820;
    const tile=this.add.container(x,y);
    const bg=this.add.graphics(), seal=this.add.graphics();
    const face=mascot(this,0,-28,45,k,{king:false,mood:i%2?'proud':'happy'});
    if(this.cleared.has('unify:'+k.id))checkMark(seal,51,-73,17);
    tile.add([bg,face,seal,label(this,0,59,k.name+'国',27,'#173649',null),
      label(this,0,88,k.difficulty,22,difficulty[k.difficulty],null)]);
    tap(this,tile,x,y,154,201,()=>this.select(k));
    return {k,bg};
  }
  select(k){
    if(this.current===k) return;
    this.current=k;
    for(const {k:f,bg} of this.tiles) {
      const on=f===k;
      bg.clear();
      bg.fillStyle(0x173745).fillRoundedRect(-55,15,110,96,20);
      bg.fillStyle(on?0xffdf5f:0xfff7d5).fillRoundedRect(-52,12,104,93,18);
      medallion(bg,0,-28,68,tint(f),on);
    }
    for(const obj of this.preview) {
      this.tweens.killTweensOf(obj);
      obj.destroy();
    }
    const cities=buildUnifyLevel(k.id).cities.filter(c=>c.owner===k.id);
    const capital=cities.find(c=>c.type==='capital');
    const troops=cities.reduce((sum,c)=>sum+c.troops,0);
    const flag=exclusiveFlagOf(k.id);
    const reward=(this.cleared.has('unify:'+k.id)?'已获得  ':'一统奖励  ')+flag.name;
    const ball=mascot(this,138,372,60,k,{skin:this.profile.skin,flag:this.profile.flag});
    this.tweens.add({targets:ball,y:358,duration:230,ease:'Back.Out'});
    const row=(y,str,col)=>label(this,303,y,str,25,col,null).setOrigin(0,.5);
    const home=row(301,k.home,'#237476');
    home.setScale(Math.min(.94,351/home.width));
    this.preview=[ball,home,label(this,346,257,k.name+'国',39,'#153e51',null),
      label(this,519,257,'难度  '+k.difficulty,27,difficulty[k.difficulty],null),
      row(343,'都城 '+capital.name+'    '+cities.length+' 城    '+troops+' 兵','#24545b'),
      row(387,strategy[k.id],'#25434c'),row(436,reward,'#a24209')];
  }
}
