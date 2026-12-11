import Phaser from 'phaser';
import { W, H, ADS } from '../config.js';
import { KINGDOMS, kingdom } from '../data/levels.js';
import { skinDef, flagDef, exclusiveFlagOf } from '../data/cosmetics.js';
import { loadCleared, loadCampaign, loadProfile, updateProfile } from '../save.js';
import { text, button, backdrop, kingdomBall, fitCamera, toast } from '../ui/widgets.js';
import { ballView } from '../ui/cosmetics.js';
import { rewardedAvailable, showRewarded } from '../ui/ads.js';

const DIFF_COLORS = { 易: '#2e7d32', 中: '#b9770e', 难: '#c0392b', 极难: '#6e1f16' };

// 选国：七国各一张卡（对应今天的省份、难度、一统奖励）。点卡片弹出“出征确认”。
export class PickScene extends Phaser.Scene {
  constructor() { super('Pick'); }

  // data.pick：从府库换装回来时，直接重新打开这个国的出征确认；data.back：返回页
  init(data) {
    this.reopen = data?.pick || null;
    this.back = data?.back || 'Menu';
  }

  create() {
    fitCamera(this);
    backdrop(this);
    this.sheet = null;
    text(this, W / 2, 104, '选择你的国家', { fontSize: '52px', fontStyle: 'bold', color: '#f3e3b5' }).setOrigin(0.5);
    text(this, W / 2, 162, '选你老家对应的国，与其余十七国争天下', { fontSize: '26px', color: '#e0c58a' }).setOrigin(0.5);

    const cleared = loadCleared();
    KINGDOMS.forEach((k, i) => this.makeCard(k, 270 + i * 124, cleared.has(`unify:${k.id}`)));

    text(this, W / 2, 1150, '老家不在七国之内？挑个顺眼的就行', { fontSize: '20px', color: '#a8957a' }).setOrigin(0.5);
    button(this, W / 2, 1218, 220, 64, { label: '返回', fontSize: 26, onClick: () => this.scene.start(this.back) });
    if (kingdom(this.reopen)) this.openSheet(kingdom(this.reopen));
  }

  makeCard(k, y, done) {
    const cw = 640;
    const ch = 110;
    const x0 = (W - cw) / 2;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35).fillRoundedRect(x0 + 3, y - ch / 2 + 5, cw, ch, 16);
    g.fillStyle(0xefe2c2, 1).fillRoundedRect(x0, y - ch / 2, cw, ch, 16);
    g.lineStyle(3, done ? 0xb8860b : 0x8b6a3e, 1).strokeRoundedRect(x0, y - ch / 2, cw, ch, 16);
    kingdomBall(this, x0 + 66, y - 3, 38, k.color, k.name);
    text(this, x0 + 128, y - 30, `${k.name}国`, { fontSize: '32px', fontStyle: 'bold', color: '#2b1d10' }).setOrigin(0, 0.5);
    text(this, x0 + 128, y + 6, `今 ${k.home}`, { fontSize: '21px', color: '#5a4330' }).setOrigin(0, 0.5);
    const reward = exclusiveFlagOf(k.id);
    text(this, x0 + 128, y + 36, done ? '已一统' : `一统可得：${reward ? reward.name : ''}`, {
      fontSize: '18px', fontStyle: done ? 'bold' : 'normal', color: done ? '#c0392b' : '#8b6a3e',
    }).setOrigin(0, 0.5);
    text(this, x0 + cw - 22, y - 24, k.difficulty, {
      fontSize: '22px', fontStyle: 'bold', color: '#fdf6e3', backgroundColor: DIFF_COLORS[k.difficulty] || '#555',
      padding: { x: 12, y: 4 },
    }).setOrigin(1, 0.5);
    const zone = this.add.zone(W / 2, y, cw, ch).setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => this.openSheet(k));
  }

  // 出征确认（从下往上的半屏面板）：预览、难度、换装、② 看广告开局加兵、出征
  openSheet(k) {
    this.sheet?.destroy();
    const objs = [];
    const depth = 300;
    const p = loadProfile();
    const save = loadCampaign();
    let bonus = 0;
    const top = H - 600;
    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.55).setDepth(depth).setInteractive();
    dim.on('pointerdown', (pointer) => { if (pointer.worldY < top) this.closeSheet(); });
    objs.push(dim);
    const g = this.add.graphics().setDepth(depth + 1);
    g.fillStyle(0xefe2c2, 1).fillRoundedRect(0, top, W, H - top + 30, 28);
    g.lineStyle(4, 0xb8860b, 1).strokeRoundedRect(0, top, W, H - top + 30, 28);
    g.fillStyle(0x8b6a3e, 0.6).fillRoundedRect(W / 2 - 40, top + 14, 80, 8, 4);
    objs.push(g);
    const ball = ballView(this, W / 2 - 16, top + 140, 66, k.color, k.name, p.skin, p.flag).setDepth(depth + 2);
    objs.push(ball);
    objs.push(text(this, W / 2, top + 250, `${k.name}国 · 难度 ${k.difficulty}`, {
      fontSize: '34px', fontStyle: 'bold', color: '#2b1d10',
    }).setOrigin(0.5).setDepth(depth + 2));
    const dress = text(this, W / 2, top + 296, `${skinDef(p.skin).name} · ${flagDef(p.flag).name} · 换装 ›`, {
      fontSize: '23px', color: '#8b5a00',
    }).setOrigin(0.5).setDepth(depth + 2).setInteractive({ useHandCursor: true });
    dress.on('pointerdown', () => this.scene.start('Shop', { back: 'Pick', pick: k.id }));
    objs.push(dress);

    let y = top + 380;
    if (rewardedAvailable()) {
      const adBtn = button(this, W / 2, y, 500, 76, {
        label: `▶ 看广告：都城 +${ADS.startBonus} 兵`, fontSize: 28, fill: 0x8b3a1a, stroke: 0xffd54a,
        onClick: async () => {
          if (bonus) return;
          const ok = await showRewarded(this, 'start');
          if (!this.sheet) return;
          if (!ok) { toast(this, '没看完广告，没有奖励'); return; }
          bonus = ADS.startBonus;
          adBtn.label.setText(`已加兵：都城 +${bonus}`);
          adBtn.draw(0x4e6b2a, 0xc5e1a5);
        },
      }).setDepth(depth + 2);
      objs.push(adBtn);
      y += 70;
    }
    if (save && kingdom(save.player)) {
      objs.push(text(this, W / 2, y, `开新局会覆盖当前进度（${kingdom(save.player).name}国）`, {
        fontSize: '21px', color: '#b23a2a',
      }).setOrigin(0.5).setDepth(depth + 2));
    }
    objs.push(button(this, W / 2, H - 90, 500, 92, {
      label: '出征', fontSize: 40, fill: 0x7a4a14, stroke: 0xffd54a,
      onClick: () => {
        updateProfile((q) => { q.lastKingdom = k.id; });
        this.scene.start('Game', { stageId: 'stage4', player: k.id, bonus });
      },
    }).setDepth(depth + 2));
    this.sheet = { destroy: () => objs.forEach((o) => o.destroy()) };
  }

  closeSheet() {
    this.sheet?.destroy();
    this.sheet = null;
  }
}
