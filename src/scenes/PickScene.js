import Phaser from 'phaser';
import { W } from '../config.js';
import { KINGDOMS, kingdom } from '../data/levels.js';
import { loadCleared, loadCampaign } from '../save.js';
import { text, button, backdrop, kingdomBall } from '../ui/widgets.js';

const DIFF_COLORS = { 易: '#2e7d32', 中: '#b9770e', 难: '#c0392b', 极难: '#6e1f16' };

// 选国：七国各一张卡，标出大致对应的今天省份（“选你老家”）和难度
export class PickScene extends Phaser.Scene {
  constructor() { super('Pick'); }

  create() {
    backdrop(this);
    text(this, W / 2, 104, '选择你的国家', { fontSize: '52px', fontStyle: 'bold', color: '#f3e3b5' }).setOrigin(0.5);
    text(this, W / 2, 162, '选你老家对应的国，灭掉其余六国', { fontSize: '26px', color: '#e0c58a' }).setOrigin(0.5);

    const save = loadCampaign();
    const saved = save && kingdom(save.player);
    if (saved) {
      text(this, W / 2, 204, `开新局会覆盖当前进度（${saved.name}国）`, { fontSize: '20px', color: '#ff8a65' }).setOrigin(0.5);
    }

    const cleared = loadCleared();
    KINGDOMS.forEach((k, i) => this.makeCard(k, 290 + i * 124, cleared.has(`unify:${k.id}`)));

    text(this, W / 2, 1160, '老家不在七国之内？挑个顺眼的就行', { fontSize: '20px', color: '#a8957a' }).setOrigin(0.5);
    button(this, W / 2, 1222, 220, 64, { label: '返回', fontSize: 26, onClick: () => this.scene.start('Menu') });
  }

  makeCard(k, y, done) {
    const cw = 640;
    const ch = 108;
    const x0 = (W - cw) / 2;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35).fillRoundedRect(x0 + 3, y - ch / 2 + 5, cw, ch, 16);
    g.fillStyle(0xefe2c2, 1).fillRoundedRect(x0, y - ch / 2, cw, ch, 16);
    g.lineStyle(3, 0x8b6a3e, 1).strokeRoundedRect(x0, y - ch / 2, cw, ch, 16);
    kingdomBall(this, x0 + 66, y - 3, 38, k.color, k.name);
    text(this, x0 + 128, y - 36, `${k.name}国`, { fontSize: '32px', fontStyle: 'bold', color: '#2b1d10' });
    text(this, x0 + 128, y + 10, `今 ${k.home}`, { fontSize: '21px', color: '#5a4330' });
    text(this, x0 + cw - 22, y - 22, k.difficulty, {
      fontSize: '22px', fontStyle: 'bold', color: '#fdf6e3', backgroundColor: DIFF_COLORS[k.difficulty] || '#555',
      padding: { x: 12, y: 4 },
    }).setOrigin(1, 0.5);
    if (done) {
      text(this, x0 + cw - 22, y + 22, '已一统', { fontSize: '20px', fontStyle: 'bold', color: '#c0392b' }).setOrigin(1, 0.5);
    }
    const zone = this.add.zone(W / 2, y, cw, ch).setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => this.scene.start('Game', { mode: 'unify', player: k.id }));
  }
}
