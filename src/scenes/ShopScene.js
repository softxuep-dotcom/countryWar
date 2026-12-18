import Phaser from 'phaser';
import { kingdom } from '../data/levels.js';
import { SKINS, FLAGS, skinDef, flagDef, lockText, owns } from '../data/cosmetics.js';
import { loadProfile, updateProfile, loadCleared, unifiedCount } from '../save.js';
import { button, toast, showModal, creamPanel } from '../ui/widgets.js';
import { flagView } from '../ui/cosmetics.js';
import { header, label, mascot, tap, tint } from '../ui/lobbyArt.js';
import { rewardedAvailable, showRewarded } from '../ui/ads.js';

const FALLBACK = { id: 'zhao', name: '赵', color: 0xe67e22 };

// 府库：上面是预览（上次所用国的颜色），下面分“皮肤 / 国旗”两页。
// 点格子先预览；已拥有就装备，能买就弹确认，看广告的累计进度，其余提示解锁条件。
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
    this.k=kingdom(this.pick) || (this.back==='Stage' ? kingdom('zhao') : kingdom(p.lastKingdom)) || FALLBACK;
    this.preview={skin:p.skin,flag:p.flag};
    this.gridObjs=[];
    this.previewObjs=[];
    this.modal=null;
    this.busy=false;
    this.tabBtns={
      skin:button(this,199,484,295,80,{label:'皮肤',fontSize:32,onClick:()=>this.setTab('skin')}),
      flag:button(this,521,484,295,80,{label:'国旗',fontSize:32,onClick:()=>this.setTab('flag')}),
    };
    label(this,360,1200,'轻触试穿，已拥有的装扮可直接穿戴',24);
    this.renderPreview();
    this.setTab(this.tab);
  }

  ctx() {
    const p = loadProfile();
    return { ...p, cleared: loadCleared(), unified: unifiedCount() };
  }

  setTab(tab) {
    this.tab = tab;
    for (const [k, b] of Object.entries(this.tabBtns)) {
      b.draw(k===tab?'orange':'teal');
    }
    this.renderGrid();
  }

  renderPreview() {
    this.previewObjs.forEach((o) => o.destroy());
    const { skin, flag } = this.preview;
    const p = loadProfile();
    const tryOn = skin !== p.skin || flag !== p.flag;
    const name=skinDef(skin).name+' · '+flagDef(flag).name;
    this.previewObjs=[
      mascot(this,307,284,75,this.k,{skin,flag}),
      label(this,360,397,name+(tryOn?'  试穿':''),30,tryOn?'#ffe672':'#fffbee')
    ];
  }

  renderGrid() {
    this.gridObjs.forEach((o) => o.destroy());
    this.gridObjs = [];
    const ctx = this.ctx();
    this.coins.setValue(ctx.coins);
    if (this.tab === 'skin') {
      SKINS.forEach((item, i) => this.cell('skin', item, ctx, i % 3, Math.floor(i / 3)));
      return;
    }
    const generic = FLAGS.filter((f) => !f.kingdom);
    generic.forEach((item, i) => this.cell('flag', item, ctx, i % 3, Math.floor(i / 3)));
    this.gridObjs.push(label(this,360,964,'一统天下，解锁对应的专属旗',25));
    FLAGS.filter(f=>f.kingdom).forEach((item,i)=>this.smallCell(item,ctx,i));
  }

  cell(kind,item,ctx,col,row) {
    const x=142+218*col,y=648+190*row;
    const owned=owns(kind,item,ctx);
    const equipped=ctx[kind]===item.id;
    const tile=this.add.container(x,y);
    const g=this.add.graphics();
    creamPanel(g,-101,-85,202,170,30);
    if(equipped) {
      g.fillStyle(0xb1f8cd).fillRoundedRect(-88,-72,176,141,16);
      g.fillStyle(0x008361).fillCircle(72,-56,16);
      g.lineStyle(4,0xffffff).lineBetween(64,-56,70,-50).lineBetween(70,-50,80,-62);
    }
    const sample=kind==='skin' ? mascot(this,0,-26,31,this.k,{king:false,skin:item.id,mood:'proud'})
      : flagView(this,-24,10,item.shape==='long'?43:52,tint(this.k),item.id,this.k.name);
    const status=equipped?'已装备':owned?'已拥有':lockText(item,ctx);
    tile.add([g,sample,label(this,0,22,item.name,25,'#133550',null),
      label(this,0,51,status,21,equipped?'#006451':owned?'#336557':'#984415',null)]);
    this.gridObjs.push(tile,tap(this,tile,x,y,202,170,()=>this.onTap(kind,item)));
  }

  smallCell(item,ctx,i) {
    const x=69+i*97,y=1080;
    const k=kingdom(item.kingdom),owned=owns('flag',item,ctx);
    const tile=this.add.container(x,y);
    const g=this.add.graphics();
    g.fillStyle(ctx.flag===item.id?0xffcb37:owned?0xffefa5:0x164f62,.97).fillRoundedRect(-45,-70,90,140,20);
    g.lineStyle(3,owned?0xffedb3:0x8ad6ba).strokeRoundedRect(-45,-70,90,140,20);
    tile.add([g,flagView(this,-22,14,46,tint(k),item.id,k.name),
      label(this,0,44,k.name,24,owned?'#21344a':'#fffadb',null)]);
    this.gridObjs.push(tile,tap(this,tile,x,y,90,140,()=>this.onTap('flag',item)));
  }

  equip(kind, item) {
    updateProfile((p) => { p[kind] = item.id; });
    this.preview[kind] = item.id;
    this.renderPreview();
    this.renderGrid();
  }

  async onTap(kind, item) {
    if (this.modal || this.busy) return;
    const ctx = this.ctx();
    this.preview[kind] = item.id;
    this.renderPreview();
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
      else { this.renderGrid(); toast(this, `${item.name}：看广告 ${p.adProgress[item.id]}/${item.ads}`); }
      return;
    }
    if (item.unify) { toast(this, `一统任意 ${item.unify} 个国家后解锁（已 ${ctx.unified} 个）`); return; }
    if (item.kingdom) toast(this, `${item.name}：用${kingdom(item.kingdom).name}国一统天下后解锁`);
  }
}
