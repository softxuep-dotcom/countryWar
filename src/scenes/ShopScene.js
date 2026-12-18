import Phaser from 'phaser';
import { kingdom,stageById } from '../data/levels.js';
import { SKINS, FLAGS, skinDef, flagDef, lockText, owns } from '../data/cosmetics.js';
import { loadProfile, updateProfile, loadCleared, unifiedCount } from '../save.js';
import { button, toast, showModal } from '../ui/widgets.js';
import { flagView } from '../ui/cosmetics.js';
import { header, label, mascot, sparkles, tap, tint } from '../ui/lobbyArt.js';
import { checkMark } from '../ui/campaignArt.js';
import { rewardedAvailable, showRewarded } from '../ui/ads.js';

const FALLBACK = { id: 'zhao', name: '赵', color: 0xe67e22 };

// 试穿、装备、消费分开，点格子能自由预览，也能看到距离解锁还差多少。
export class ShopScene extends Phaser.Scene {
  constructor() { super('Shop'); }

  init(data) {
    this.tab = data?.tab === 'flag' ? 'flag' : 'skin';
    this.back = data?.back || 'Menu';
    this.pick = data?.pick || null;
    this.returnTo = data?.returnTo;
  }

  create() {
    this.coins=header(this,'府 库',()=>this.scene.start(this.back,{pick:this.pick,back:this.returnTo}));
    const p=loadProfile();
    this.k=kingdom(this.pick) || (this.back==='Stage' ? kingdom(stageById(this.pick).level?.player) : kingdom(p.lastKingdom)) || FALLBACK;
    this.preview={skin:p.skin,flag:p.flag};
    // 广告位未配置时沿用刀币购买流程。只替换本次展示与结算的价格，不改全局定义及已看次数。
    const itemForShop=item=>item.ads&&!rewardedAvailable()
      ? {...item,ads:0,price:item.id==='pottery'?350:250} : item;
    this.items={skin:SKINS.map(itemForShop),flag:FLAGS.map(itemForShop)};
    this.gridObjs=[];
    this.previewObjs=[];
    this.modal=null;
    this.busy=false;
    const g=this.add.graphics();
    g.fillStyle(0x113d4e,.94).fillRoundedRect(265,164,413,251,41);
    g.lineStyle(4,0xffdd82).strokeRoundedRect(265,164,413,251,41);
    g.fillStyle(0xfff4d1).fillRoundedRect(32,552,656,574,33);
    g.lineStyle(5,0x713d24).strokeRoundedRect(32,552,656,574,33);
    g.lineStyle(5,0xffc74b).strokeRoundedRect(38,558,644,562,28);
    sparkles(this,[[57,214,14],[201,178,11],[238,388,16],[60,379,12]]);
    this.tabBtns={
      skin:button(this,199,484,295,80,{label:'皮肤',fontSize:32,onClick:()=>this.setTab('skin')}),
      flag:button(this,521,484,295,80,{label:'国旗',fontSize:32,onClick:()=>this.setTab('flag')}),
    };
    label(this,360,1200,'点选试穿，确认后才会装备',25);
    this.setTab(this.tab);
  }

  ctx() {
    const p = loadProfile();
    return { ...p, cleared: loadCleared(), unified: unifiedCount() };
  }

  setTab(tab) {
    if (this.busy || this.modal) return;
    if (tab !== this.tab) this.preview[this.tab]=loadProfile()[this.tab];
    this.tab = tab;
    this.renderPreview();
    for (const [k, b] of Object.entries(this.tabBtns)) {
      b.draw(k===tab?'orange':'teal');
    }
    this.renderGrid();
  }

  renderPreview() {
    this.previewObjs.forEach(o=>{this.tweens.killTweensOf(o);o.destroy();});
    const ctx=this.ctx();
    const { skin, flag } = this.preview;
    const item=this.items[this.tab].find(item=>item.id===this.preview[this.tab]) || this.items[this.tab][0];
    const equipped=ctx[this.tab]===item.id;
    const owned=owns(this.tab,item,ctx);
    const k=(!owned && kingdom(item.kingdom)) || this.k;
    const hero=mascot(this,138,308,75,k,{skin,flag});
    this.tweens.add({targets:hero,y:298,duration:220,ease:'Back.Out'});
    let status=skinDef(skin).name+' · '+flagDef(flag).name;
    let action=equipped?'已装备':'立即装备',variant='jade',active=!equipped;
    if (!owned) {
      if (item.price) {
        const missing=item.price-ctx.coins;
        status=missing>0?'还差 '+missing+' 刀币':'购买后自动装备';
        action=item.price+(missing>0?' 刀币':' 刀币购买');
        variant='orange';
        active=missing<=0;
      } else if (item.ads) {
        active=rewardedAvailable();
        status=active?'解锁进度  '+(ctx.adProgress[item.id]||0)+' / '+item.ads:'暂时没有可看的广告';
        action='看广告解锁';
      } else {
        active=false;
        status=item.kingdom?'用'+k.name+'国一统天下后解锁':'用 '+item.unify+' 个不同国家一统天下';
        action=item.kingdom?'尚未获得':'已一统 '+ctx.unified+' / '+item.unify+' 国';
      }
    }
    this.previewObjs=[
      hero,label(this,475,216,item.name,38,'#ffea8a',null),
      label(this,475,267,status,23,'#fff7db',null),
    ];
    if(active) this.previewObjs.push(button(this,475,345,304,83,{
      label:action,fontSize:30,variant,onClick:()=>this.confirmItem(this.tab,item),
    }));
    else this.previewObjs.push(label(this,475,349,action,31,equipped?'#84f9ba':'#fff4ba',null));
  }

  renderGrid() {
    this.gridObjs.forEach((o) => o.destroy());
    this.gridObjs = [];
    const ctx = this.ctx();
    this.coins.setValue(ctx.coins);
    for(const [kind,items] of Object.entries(this.items)) {
      const n=items.filter(item=>owns(kind,item,ctx)).length;
      this.tabBtns[kind].label.setText((kind==='skin'?'皮肤  ':'国旗  ')+n+'/'+items.length);
    }
    const collection=this.items[this.tab].filter(item=>!item.kingdom);
    collection.forEach((item,i)=>this.cell(this.tab,item,ctx,i%3,Math.floor(i/3)));
    if(this.tab==='skin')return;
    this.gridObjs.push(label(this,360,949,'七国专属旗    '+ctx.unified+' / 7',24,'#793911',null));
    FLAGS.filter(f=>f.kingdom).forEach((item,i)=>this.smallCell(item,ctx,i));
  }

  cell(kind,item,ctx,col,row) {
    const x=158+202*col,y=655+181*row;
    const owned=owns(kind,item,ctx);
    const equipped=ctx[kind]===item.id;
    const tile=this.add.container(x,y);
    const g=this.add.graphics();
    const selected=this.preview[kind]===item.id;
    g.fillStyle(selected?0xffde70:0xf2e6c8).fillRoundedRect(-95,-85,190,168,22);
    g.lineStyle(selected?5:2,selected?0xe97912:0xeed3a1).strokeRoundedRect(-95,-85,190,168,22);
    if(equipped)checkMark(g,68,-59,16);
    const sample=kind==='skin' ? mascot(this,0,-32,33,this.k,{king:false,skin:item.id,mood:'proud'})
      : flagView(this,-24,10,item.shape==='long'?43:52,tint(this.k),item.id,this.k.name);
    const status=equipped?'已装备':owned?'已拥有':lockText(item,ctx);
    tile.add([g,sample,label(this,0,22,item.name,25,'#133550',null),
      label(this,0,51,status,21,equipped?'#006451':owned?'#336557':'#984415',null)]);
    this.gridObjs.push(tile,tap(this,tile,x,y,190,168,()=>this.onTap(kind,item)));
  }

  smallCell(item,ctx,i) {
    const x=96+i*88,y=1038;
    const k=kingdom(item.kingdom),owned=owns('flag',item,ctx);
    const tile=this.add.container(x,y);
    const g=this.add.graphics();
    const selected=this.preview.flag===item.id;
    g.fillStyle(selected?0xffdf6d:owned?0xb6f2d2:0x154b61).fillRoundedRect(-40,-62,80,126,16);
    if(ctx.flag===item.id)checkMark(g,25,39,12);
    if(selected)g.lineStyle(4,0xe97912).strokeRoundedRect(-40,-62,80,126,16);
    tile.add([g,flagView(this,-22,14,46,tint(k),item.id,k.name),
      label(this,0,42,k.name,24,owned||selected?'#21344a':'#fffadb',null)]);
    this.gridObjs.push(tile,tap(this,tile,x,y,80,126,()=>this.onTap('flag',item)));
  }

  equip(kind, item) {
    updateProfile((p) => { p[kind] = item.id; });
    this.preview[kind] = item.id;
    this.renderPreview();
    this.renderGrid();
  }

  onTap(kind, item) {
    if (this.modal || this.busy) return;
    if(this.preview[kind]===item.id)return;
    this.preview[kind] = item.id;
    this.renderPreview();
    this.renderGrid();
  }

  async confirmItem(kind,item) {
    if(this.busy || this.modal)return;
    const ctx=this.ctx();
    if (owns(kind, item, ctx)) {
      this.equip(kind, item);
      toast(this, `已装备：${item.name}`);
      return;
    }
    const listKey = kind === 'skin' ? 'skins' : 'flags';
    if (item.price) {
      if (ctx.coins < item.price) { toast(this, `刀币不够：${item.name}要 ${item.price}，还差 ${item.price - ctx.coins}`); return; }
      this.modal = showModal(this, {
        title: `购买${item.name}`,
        tone: 'plain',
        lines: [`花 ${item.price} 刀币（现有 ${ctx.coins}）`],
        buttons: [
          { label: '购买并装备', primary: true, onClick: () => {
            this.modal.destroy();
            this.modal = null;
            updateProfile((p) => { p.coins -= item.price; p[listKey].push(item.id); });
            this.equip(kind, item);
            toast(this, `获得：${item.name}`);
          } },
          ['取消', () => { this.modal.destroy(); this.modal = null; }],
        ],
      });
      return;
    }
    if (item.ads) {
      if (!rewardedAvailable()) { toast(this, '暂时没有可看的广告'); return; }
      this.busy = true;
      const ok = await showRewarded(this, 'shop');
      this.busy = false;
      if (!ok) { toast(this, '没看完广告，不计进度'); return; }
      const p = updateProfile((q) => {
        q.adProgress[item.id] = (q.adProgress[item.id] || 0) + 1;
        if (q.adProgress[item.id] >= item.ads) q[listKey].push(item.id);
      });
      if (p[listKey].includes(item.id)) { this.equip(kind, item); toast(this, `解锁：${item.name}`); }
      else { this.renderPreview(); this.renderGrid(); toast(this, `${item.name}：看广告 ${p.adProgress[item.id]}/${item.ads}`); }
      return;
    }
  }
}
