import Phaser from 'phaser';
import { ALL_KINGDOMS, KINGDOM_GROUPS, kingdom,stageById } from '../data/levels.js';
import { SKINS, FLAGS, exclusiveFlagOf, lockText, owns } from '../data/cosmetics.js';
import { loadProfile, updateProfile, loadCleared, unifiedCount, hasPendingProgress } from '../save.js';
import { button, toast, showModal, creamPanel } from '../ui/widgets.js';
import { flagView } from '../ui/cosmetics.js';
import { header, label, mascot, sparkles, tap, tint } from '../ui/lobbyArt.js';
import { checkMark } from '../ui/campaignArt.js';
import { rewardedAvailable, showRewarded } from '../ui/ads.js';
import { cue } from '../audio.js';

const FALLBACK = { id: 'zhao', name: '赵', color: 0xe67e22 };
const flagGroups=KINGDOM_GROUPS.map(({short,nations})=>({
  name:short, flags:nations.map(k=>exclusiveFlagOf(k.id)),
}));

// 试穿、装备、消费分开，点格子能自由预览，也能看到距离解锁还差多少。
export class ShopScene extends Phaser.Scene {
  constructor() { super('Shop'); }

  init(data) {
    this.tab = data?.tab === 'flag' ? 'flag' : 'skin';
    this.back = data?.back || 'Menu';
    this.pick = data?.pick || null;
    this.returnTo = data?.returnTo;
    this.deployment = data?.deployment;
    this.sys.settings.data = {};
  }

  create() {
    this.coins=header(this,'府库',()=>this.scene.start(this.back,{pick:this.pick,back:this.returnTo,deployment:this.deployment}));
    this.animated=!globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const p=loadProfile();
    this.k=kingdom(this.pick) || (this.back==='Stage' ? kingdom(stageById(this.pick).level?.player) : kingdom(p.lastKingdom)) || FALLBACK;
    this.preview={skin:p.skin,flag:p.flag};
    this.refreshItems();
    this.gridObjs=[];
    this.previewObjs=[];
    this.modal=null;
    this.busy=false;
    // 同一册页的上半部展示试穿效果，切换分类时只移动页签下方的标记。
    const g=this.add.graphics();
    creamPanel(g,28,158,664,1040,28);
    g.fillStyle(0x123b48).fillRoundedRect(28,158,664,278,{tl:28,tr:28,bl:0,br:0});
    const cx=184,cy=297;
    g.fillStyle(0x28605e).fillCircle(cx,cy,122);
    g.lineStyle(2,0xf8d383,.54).strokeCircle(cx,cy,111);
    const rays=this.add.graphics().setPosition(cx,cy);
    for(let i=0;i<16;i++) {
      const a=i*Math.PI/8;
      rays.fillStyle(0xffdf92,.09).fillTriangle(0,0,110*Math.cos(a-.11),110*Math.sin(a-.11),
        110*Math.cos(a+.11),110*Math.sin(a+.11));
    }
    if(this.animated) {
      this.tweens.add({targets:rays,angle:360,duration:52000,repeat:-1});
    }
    for(const [x,y,w] of [[50,355,68],[240,390,61],[258,227,64],[58,253,50]]) {
      g.fillStyle(0xfde8af,.32).fillRoundedRect(x,y,w,5,2);
      g.fillRoundedRect(x+10,y-10,w*.54,5,2);
    }
    sparkles(this,[[79,230,12],[279,207,9],[299,352,13],[89,388,10]]);
    g.lineStyle(2,0xe5d8be).lineBetween(52,524,668,524);
    this.indicator=this.add.graphics().setPosition(this.tab==='skin'?197:523,523);
    this.indicator.fillStyle(0x107965).fillRoundedRect(-87,-4,174,7,3);
    this.tabBtns={};
    for(const [key,x,caption] of [['skin',197,'皮肤'],['flag',523,'国旗']]){
      const tab=this.add.container(x,480);
      const name=label(this,-35,0,caption,33,'#153743',null);
      const count=label(this,44,2,'',24,'#153743',null).setFontStyle('normal');
      tab.add([name,count]);
      this.tabBtns[key]={x,name,count,zone:tap(this,tab,x,480,316,86,()=>this.setTab(key))};
    }
    this.footer=label(this,360,1237,'',23);
    this.input.on('pointerup',p=>{
      if (this.busy || this.modal || p.wasCanceled) return;
      const cam=this.cameras.main;
      const start=cam.getWorldPoint(p.downX,p.downY);
      const end=cam.getWorldPoint(p.x,p.y);
      if (start.y<436 || start.y>1198 || start.x<28 || start.x>692) return;
      const dx=end.x-start.x;
      if (Math.abs(dx)<84 || Math.abs(dx)<1.6*Math.abs(end.y-start.y)) return;
      if (this.tab==='flag' && start.y>=946) {
        this.changeFlagGroup(this.flagGroup+(dx<0?1:-1));
        return;
      }
      const next=dx<0?'flag':'skin';
      if (next!==this.tab) { cue('tap'); this.setTab(next); }
    });
    this.setTab(this.tab);
  }

  refreshItems() {
    const itemForShop=item=>item.ads && !rewardedAvailable() ? {...item,ads:0,price:item.coinPrice} : item;
    this.items={skin:SKINS.map(itemForShop),flag:FLAGS.map(itemForShop)};
  }

  ctx() {
    const p = loadProfile();
    const cleared=loadCleared();
    return { ...p, cleared, unified: unifiedCount(cleared) };
  }

  setTab(tab) {
    if (this.busy || this.modal || (this.tab===tab && this.gridObjs.length)) return;
    this.__toast?.destroy();
    if (tab !== this.tab) this.preview[this.tab]=loadProfile()[this.tab];
    if (tab==='flag') this.flagGroup=Math.max(0,flagGroups.findIndex(g=>g.flags.some(f=>f.id===this.preview.flag)));
    this.tab = tab;
    this.renderPreview();
    for (const [k, b] of Object.entries(this.tabBtns)) {
      b.name.setColor(k===tab?'#09695b':'#697976');
      b.count.setColor(k===tab?'#107965':'#697976');
      if(k===tab) {
        this.tweens.killTweensOf(this.indicator);
        if (this.animated && this.indicator.x!==b.x) this.tweens.add({targets:this.indicator,x:b.x,duration:185,ease:'Cubic.Out'});
        else this.indicator.x=b.x;
      }
    }
    this.renderGrid();
  }

  renderPreview() {
    this.previewObjs.forEach(o=>{this.tweens.killTweensOf(o);o.destroy();});
    const ctx=this.ctx();
    const item=this.items[this.tab].find(item=>item.id===this.preview[this.tab]) || this.items[this.tab][0];
    const equipped=ctx[this.tab]===item.id;
    const owned=owns(this.tab,item,ctx);
    const k=(!owned && kingdom(item.kingdom)) || this.k;
    const hero=this.tab==='skin' ? mascot(this,184,326,85,k,{skin:item.id})
      : flagView(this,122,392,item.shape==='long'?121:137,tint(k),item.id,k.name);
    if(this.animated) this.tweens.add({targets:hero,scale:{from:.85,to:1},duration:245,ease:'Back.Out'});
    let status=item.unify ? '已用 '+item.unify+' 个国家一统天下' : item.kingdom ? kingdom(item.kingdom).name+'国一统奖励'
      : this.tab==='skin' ? '城池与行军部队换装' : '都城与行军部队换旗';
    let action=equipped?'已装备':'立即装备',variant='orange',active=!equipped;
    if (!owned) {
      if (item.price) {
        const missing=item.price-ctx.coins;
        status=missing>0?'售价 '+item.price+' 刀币':'购买后自动装备';
        action=missing>0?'还差 '+missing+' 刀币':item.price+' 刀币购买';
        active=missing<=0;
      } else if (item.ads) {
        variant='jade';
        status='广告 '+(ctx.adProgress[item.id]||0)+' / '+item.ads+'  或  '+item.coinPrice+' 刀币';
        action='选择解锁方式';
      } else {
        active=false;
        status=item.kingdom?'用'+k.name+'国一统天下后解锁':'用 '+item.unify+' 个不同国家一统天下';
        action=item.kingdom?'尚未获得':'已一统 '+ctx.unified+' / '+item.unify+' 国';
      }
    }
    this.previewObjs=[
      hero,label(this,493,222,item.name,41,'#ffecba',null),
      label(this,493,277,status,24,'#dceee8',null),
    ];
    if(active) this.previewObjs.push(button(this,493,357,295,78,{
      label:action,fontSize:30,variant,onClick:()=>this.confirmItem(this.tab,item),
    }));
    else {
      const t=label(this,493,356,action,29,equipped?'#a4efc8':'#ffda90',null);
      this.previewObjs.push(t);
      if(equipped){
        t.x+=19;
        const tick=this.add.graphics();
        checkMark(tick,t.x-t.width/2-26,356,15);
        this.previewObjs.push(tick);
      } else if(item.unify) {
        const progress=this.add.graphics();
        for(let i=0;i<item.unify;i++) {
          progress.fillStyle(ctx.unified>i?0xffcd6c:0x41636c).fillRoundedRect(385+74*i,388,66,9,4);
        }
        this.previewObjs.push(progress);
      }
    }
  }

  renderGrid() {
    this.gridObjs.forEach((o) => o.destroy());
    this.gridObjs = [];
    this.highlights = new Map();
    const ctx = this.ctx();
    this.coins.setValue(ctx.coins);
    this.footer.setText(hasPendingProgress()?'本机存储异常，部分进度仅本次有效':
      this.tab==='flag'?'用不同国家一统天下，收集专属旗':'左右滑动切换分类，轻点藏品试穿');
    for(const [kind,items] of Object.entries(this.items)) {
      const n=items.filter(item=>owns(kind,item,ctx)).length;
      const {name,count}=this.tabBtns[kind];
      count.setText(n+' / '+items.length);
      name.x=-(count.width+16)/2;
      count.x=(name.width+16)/2;
    }
    const collection=this.items[this.tab].filter(item=>!item.kingdom);
    collection.forEach((item,i)=>this.cell(this.tab,item,ctx,i%3,Math.floor(i/3)));
    if(this.tab==='skin')return;
    this.gridObjs.push(label(this,57,981,'专属旗  '+ctx.unified+' / '+ALL_KINGDOMS.length,26,'#234952',null).setOrigin(0,.5));
    for (const [i,group] of flagGroups.entries()) {
      const x=348+i*127,active=i===this.flagGroup;
      const tab=this.add.container(x,981);
      const bg=this.add.graphics();
      if(active) bg.fillStyle(0x107965).fillRoundedRect(-52,24,104,5,2);
      tab.add([bg,label(this,0,0,group.name,27,active?'#09695b':'#617371',null)]);
      this.gridObjs.push(tab,tap(this,tab,x,981,122,74,()=>this.changeFlagGroup(i)));
    }
    const flags=flagGroups[this.flagGroup].flags;
    flags.forEach((item,i)=>this.smallCell(item,ctx,i,flags.length));
  }

  changeFlagGroup(index) {
    if (index===this.flagGroup || !flagGroups[index] || this.busy || this.modal) return;
    this.__toast?.destroy();
    this.flagGroup=index;
    const flags=flagGroups[index].flags;
    const equipped=loadProfile().flag;
    this.preview.flag=(flags.find(f=>f.id===equipped) || flags[0]).id;
    this.renderPreview();
    this.renderGrid();
  }

  cell(kind,item,ctx,col,row) {
    const x=154+206*col,y=kind==='flag'?640+203*row:647+209*row;
    const owned=owns(kind,item,ctx);
    const equipped=ctx[kind]===item.id;
    const tile=this.add.container(x,y);
    const g=this.add.graphics();
    const rare=!!item.unify;
    g.fillStyle(rare?0x243f55:0xf3e9d4).fillRoundedRect(-96,-98,192,196,19);
    const highlight=this.add.graphics().setVisible(this.preview[kind]===item.id);
    if(!rare) highlight.fillStyle(0xd9eee0).fillRoundedRect(-96,-98,192,196,19);
    highlight.lineStyle(4,rare?0xe7a438:0x107965).strokeRoundedRect(-96,-98,192,196,19);
    if(rare){
      for(const x of [-72,72]){
        g.fillStyle(0xffdc89).fillPoints([{x:x-6,y:-33},{x,y:-45},{x:x+6,y:-33},{x,y:-21}],true);
      }
    }
    this.highlights.set(item.id,highlight);
    const seal=this.add.graphics();
    if(equipped)checkMark(seal,70,-68,16);
    const sample=kind==='skin' ? mascot(this,0,-27,40,this.k,{skin:item.id})
      : flagView(this,-31,11,item.shape==='long'?58:67,tint(this.k),item.id,this.k.name);
    const price=!owned && item.price;
    const status=equipped?'已装备':owned?'已拥有':price?String(price):item.ads?'刀币或广告':lockText(item,ctx);
    tile.add([g,highlight,sample,seal,label(this,0,35,item.name,26,rare?'#ffe49d':'#183b47',null),
      label(this,price?15:0,69,status,22,rare?'#fff4dd':owned?'#0d705e':'#87521f',null)]);
    if(price)tile.add(this.add.image(-24,69,'royal-items',4).setDisplaySize(29,29));
    this.gridObjs.push(tile,tap(this,tile,x,y,192,196,()=>this.onTap(kind,item)));
  }

  smallCell(item,ctx,i,count) {
    const x=360+(i-(count-1)/2)*616/count,y=1090;
    const width=616/count-8;
    const k=kingdom(item.kingdom),owned=owns('flag',item,ctx);
    const tile=this.add.container(x,y);
    const g=this.add.graphics();
    g.fillStyle(owned?0xd9eee0:0xf3e9d4).fillRoundedRect(-width/2,-62,width,126,16);
    const highlight=this.add.graphics().setVisible(this.preview.flag===item.id);
    highlight.lineStyle(4,0x107965).strokeRoundedRect(-width/2,-62,width,126,16);
    this.highlights.set(item.id,highlight);
    if(ctx.flag===item.id)checkMark(g,27,-52,12);
    else if(owned)g.fillStyle(0x107965).fillCircle(26,-49,5);
    tile.add([g,highlight,flagView(this,-25,20,item.shape==='long'?47:52,tint(k),item.id,k.name),
      label(this,0,42,k.name,24,owned?'#0d705e':'#344f58',null)]);
    this.gridObjs.push(tile,tap(this,tile,x,y,width,126,()=>this.onTap('flag',item)));
  }

  equip(kind, item, price=0) {
    let insufficient=false;
    updateProfile(p=>{
      const list=p[kind==='skin'?'skins':'flags'];
      // 确认框停留期间，另一窗口可能已消费余额或购买了同一件商品。
      if(price && !list.includes(item.id)) {
        if (p.coins<price) { insufficient=true; return; }
        p.coins -= price;
        list.push(item.id);
      }
      p[kind]=item.id;
    });
    if (insufficient) {
      this.renderPreview();
      this.renderGrid();
      toast(this,'刀币余额已更新，本次未扣款');
      return false;
    }
    if(loadProfile()[kind]!==item.id) {
      toast(this,'保存失败，请检查本机存储空间');
      return false;
    }
    this.preview[kind] = item.id;
    this.renderPreview();
    this.renderGrid();
    cue(price?'reward':'select');
    return true;
  }

  onTap(kind, item) {
    if (this.modal || this.busy) return;
    this.__toast?.destroy();
    if(this.preview[kind]===item.id)return;
    // 试穿只切换两格的选中态，不重复创建整页的文字纹理与触摸区域。
    this.highlights.get(this.preview[kind])?.setVisible(false);
    this.preview[kind] = item.id;
    this.highlights.get(item.id).setVisible(true);
    this.renderPreview();
  }

  async confirmItem(kind,item) {
    if(this.busy || this.modal)return;
    const ctx=this.ctx();
    if (owns(kind, item, ctx)) {
      if(this.equip(kind, item)) toast(this, `已装备：${item.name}`);
      return;
    }
    const listKey = kind === 'skin' ? 'skins' : 'flags';
    if (item.price) {
      if (ctx.coins < item.price) { toast(this, `刀币不够：${item.name}要 ${item.price}，还差 ${item.price - ctx.coins}`); return; }
      this.modal = showModal(this, {
        title: `购买${item.name}`,
        tone: 'plain',
        lines: [`花费 ${item.price} 刀币，购买后剩余 ${ctx.coins-item.price} 刀币`],
        buttons: [
          { label: '购买并装备', primary: true, onClick: () => {
            this.modal.destroy();
            this.modal = null;
            if(this.equip(kind, item, item.price)) toast(this, `获得：${item.name}`);
          } },
          ['取消', () => { this.modal.destroy(); this.modal = null; }],
        ],
      });
      return;
    }
    if (item.ads) {
      const close=()=>{ this.modal.destroy(); this.modal=null; };
      const buttons=[
        { label:'购买并装备 · '+item.coinPrice+' 刀币',primary:true,onClick:()=>{
          close();
          if(this.equip(kind,item,item.coinPrice)) toast(this,'已装备 '+item.name);
        }},
        ['取消',close],
      ];
      if (ctx.coins<item.coinPrice) buttons.shift();
      if (rewardedAvailable()) buttons.splice(-1,0,{label:'观看一次广告',ad:true,onClick:()=>{
        close();
        this.watchForItem(kind,item,listKey);
      }});
      this.modal=showModal(this,{
        title:item.name,
        lines:[ctx.coins<item.coinPrice?'购买还差 '+(item.coinPrice-ctx.coins)+' 刀币':'购买后剩余 '+(ctx.coins-item.coinPrice)+' 刀币',
          rewardedAvailable()?'再看 '+(item.ads-(ctx.adProgress[item.id]||0))+' 次广告也可解锁':'广告暂时不可用'],
        buttons,
      });
    }
  }

  async watchForItem(kind,item,listKey) {
    if (this.busy) return;
    const items = this.items;
    this.busy = true;
    if (this.deployment) this.deployment.rewardedThisGame=true;
    const ok = await showRewarded(this, 'shop');
    if (!this.scene.isActive() || this.items!==items) return;
    this.busy = false;
    if (!ok) {
      if (!rewardedAvailable()) {
        this.refreshItems();
        this.renderPreview();
        this.renderGrid();
      }
      toast(this,'广告未完成，已保留原进度');
      return;
    }
    const p = updateProfile((q) => {
      q.adProgress[item.id] = Math.min(item.ads,(q.adProgress[item.id] || 0) + 1);
      if (q.adProgress[item.id] >= item.ads && !q[listKey].includes(item.id)) q[listKey].push(item.id);
    });
    if (p[listKey].includes(item.id)) {
      if(this.equip(kind, item)) toast(this, '已解锁 '+item.name);
    } else {
      this.renderPreview();
      this.renderGrid();
      toast(this, `${item.name} · 广告进度 ${p.adProgress[item.id]}/${item.ads}`);
    }
  }
}
