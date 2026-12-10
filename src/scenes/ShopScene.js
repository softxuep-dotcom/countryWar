import Phaser from 'phaser';
import { W, H } from '../config.js';
import { kingdom } from '../data/levels.js';
import { SKINS, FLAGS, skinDef, flagDef, lockText, owns } from '../data/cosmetics.js';
import { loadProfile, updateProfile, loadCleared, unifiedCount } from '../save.js';
import { text, button, backdrop, fitCamera, toast, coinBadge, showModal } from '../ui/widgets.js';
import { ballView, flagView, drawSkin } from '../ui/cosmetics.js';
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
  }

  create() {
    fitCamera(this);
    backdrop(this);
    const p = loadProfile();
    this.k = kingdom(this.pick) || kingdom(p.lastKingdom) || FALLBACK;
    this.preview = { skin: p.skin, flag: p.flag };
    this.gridObjs = [];
    this.previewObjs = [];
    this.modal = null;

    button(this, 110, 92, 140, 64, {
      label: '返回', fontSize: 26, onClick: () => this.scene.start(this.back, { pick: this.pick }),
    });
    text(this, W / 2, 92, '府库', { fontSize: '44px', fontStyle: 'bold', color: '#f3e3b5' }).setOrigin(0.5);
    this.coins = coinBadge(this, W - 60, 92, p.coins);

    const g = this.add.graphics();
    g.fillStyle(0x2f241a, 1).fillRoundedRect(60, 150, W - 120, 280, 20);
    g.lineStyle(2, 0x5a4330, 1).strokeRoundedRect(60, 150, W - 120, 280, 20);

    this.tabBtns = {
      skin: button(this, W / 2 - 150, 480, 280, 72, { label: '皮肤', fontSize: 30, onClick: () => this.setTab('skin') }),
      flag: button(this, W / 2 + 150, 480, 280, 72, { label: '国旗', fontSize: 30, onClick: () => this.setTab('flag') }),
    };
    this.hint = text(this, W / 2, 1200, '只改外观，不影响数值', { fontSize: '20px', color: '#8d7a5c' }).setOrigin(0.5);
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
      b.draw(k === tab ? 0x8b3a1a : 0x5a4330, k === tab ? 0xffd54a : 0xe0c58a);
    }
    this.renderGrid();
  }

  renderPreview() {
    this.previewObjs.forEach((o) => o.destroy());
    const { skin, flag } = this.preview;
    const p = loadProfile();
    const tryOn = skin !== p.skin || flag !== p.flag;
    this.previewObjs = [
      ballView(this, W / 2 - 18, 280, 76, this.k.color, this.k.name, skin, flag),
      text(this, W / 2, 400, `${skinDef(skin).name} · ${flagDef(flag).name}${tryOn ? '（试穿）' : ''}`, {
        fontSize: '22px', color: tryOn ? '#ffd54a' : '#e0c58a',
      }).setOrigin(0.5),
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
    this.gridObjs.push(text(this, W / 2, 920, '七国专属旗 · 用该国一统天下解锁', {
      fontSize: '22px', fontStyle: 'bold', color: '#e0c58a',
    }).setOrigin(0.5));
    FLAGS.filter((f) => f.kingdom).forEach((item, i) => this.smallCell(item, ctx, i));
  }

  // 3 列的大格子
  cell(kind, item, ctx, col, row) {
    const cw = 200;
    const ch = 150;
    const x = (W - (cw * 3 + 16 * 2)) / 2 + col * (cw + 16) + cw / 2;
    const y = 545 + row * (ch + 16) + ch / 2;
    const owned = owns(kind, item, ctx);
    const equipped = (kind === 'skin' ? ctx.skin : ctx.flag) === item.id;
    const g = this.add.graphics();
    g.fillStyle(owned ? 0xefe2c2 : 0xb9ab8f, 1).fillRoundedRect(x - cw / 2, y - ch / 2, cw, ch, 14);
    g.lineStyle(equipped ? 5 : 2, equipped ? 0xffd54a : 0x8b6a3e, 1).strokeRoundedRect(x - cw / 2, y - ch / 2, cw, ch, 14);
    const objs = [g];
    if (kind === 'skin') {
      objs.push(this.add.circle(x, y - 28, 32, this.k.color).setStrokeStyle(2.5, 0xffffff, 0.95));
      const sg = this.add.graphics();
      drawSkin(sg, x, y - 28, 32, item.id);
      objs.push(sg);
    } else {
      objs.push(flagView(this, x - 22, y + 4, 50, this.k.color, item.id, this.k.name));
    }
    objs.push(text(this, x, y + 30, item.name, { fontSize: '22px', fontStyle: 'bold', color: '#2b1d10' }).setOrigin(0.5));
    const status = equipped ? '装备中' : owned ? '已拥有' : lockText(item, ctx);
    objs.push(text(this, x, y + 56, status, {
      fontSize: '18px', fontStyle: equipped ? 'bold' : 'normal', color: equipped ? '#8b5a00' : owned ? '#5a4330' : '#3b2a1a',
    }).setOrigin(0.5));
    const zone = this.add.zone(x, y, cw, ch).setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => this.onTap(kind, item));
    objs.push(zone);
    this.gridObjs.push(...objs);
  }

  // 七国专属旗：一行 7 个小格子
  smallCell(item, ctx, i) {
    const cw = 88;
    const ch = 140;
    const gap = 6;
    const x = (W - (cw * 7 + gap * 6)) / 2 + i * (cw + gap) + cw / 2;
    const y = 1040;
    const owned = owns('flag', item, ctx);
    const equipped = ctx.flag === item.id;
    const g = this.add.graphics();
    g.fillStyle(owned ? 0xefe2c2 : 0x6f6150, 1).fillRoundedRect(x - cw / 2, y - ch / 2, cw, ch, 12);
    g.lineStyle(equipped ? 4 : 2, equipped ? 0xffd54a : 0x8b6a3e, 1).strokeRoundedRect(x - cw / 2, y - ch / 2, cw, ch, 12);
    const k = kingdom(item.kingdom);
    const objs = [g, flagView(this, x - 16, y + 12, 36, owned ? this.k.color : 0x8d8170, item.id, owned ? this.k.name : '?')];
    objs.push(text(this, x, y + 40, k.name, { fontSize: '22px', fontStyle: 'bold', color: owned ? '#2b1d10' : '#e8dcc4' }).setOrigin(0.5));
    const zone = this.add.zone(x, y, cw, ch).setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => this.onTap('flag', item));
    objs.push(zone);
    this.gridObjs.push(...objs);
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
