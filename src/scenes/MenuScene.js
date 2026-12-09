import Phaser from 'phaser';
import { W } from '../config.js';
import { KINGDOMS, kingdom } from '../data/levels.js';
import { loadCleared, loadCampaign } from '../save.js';
import { text, button, backdrop, kingdomBall } from '../ui/widgets.js';

// 主菜单：继续一统（有存档时）/ 一统天下（去选国）/ 新手教学
export class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }

  create() {
    // 调试：?play=qin 直接开一局秦的一统；?play=tutorial 直接进教学
    const q = new URLSearchParams(globalThis.location?.search || '').get('play');
    if (q && !this.registry.get('jumped')) {
      this.registry.set('jumped', true);
      if (q === 'tutorial') { this.scene.start('Game', { mode: 'tutorial' }); return; }
      if (kingdom(q)) { this.scene.start('Game', { mode: 'unify', player: q }); return; }
    }

    backdrop(this);
    text(this, W / 2, 150, '列国', {
      fontSize: '112px', fontStyle: 'bold', color: '#f3e3b5', stroke: '#5a3a1a', strokeThickness: 8,
    }).setOrigin(0.5);
    text(this, W / 2, 252, '拖线出兵 · 灭都即灭国', { fontSize: '30px', color: '#e0c58a' }).setOrigin(0.5);
    text(this, W / 2, 296, '原型 v0.2（暂名）', { fontSize: '20px', color: '#8d7a5c' }).setOrigin(0.5);

    const save = loadCampaign();
    const cleared = loadCleared();
    let y = 500;
    if (save && kingdom(save.player)) {
      this.makeContinueCard(save, y);
      y += 200;
    }

    const unified = KINGDOMS.filter((k) => cleared.has(`unify:${k.id}`)).length;
    button(this, W / 2, y, 560, 130, {
      label: '一统天下',
      sub: save ? '重新选国开新局' : unified ? `选你老家对应的国 · 已用 ${unified}/7 国一统` : '选你老家对应的国',
      fontSize: 46,
      fill: 0x8b3a1a,
      stroke: 0xffd54a,
      onClick: () => this.scene.start('Pick'),
    });
    y += 160;
    button(this, W / 2, y, 560, 96, {
      label: '新手教学 · 三家分晋',
      sub: cleared.has('tutorial') ? '已完成' : '第一次玩，推荐先来这里',
      fontSize: 30,
      onClick: () => this.scene.start('Game', { mode: 'tutorial' }),
    });

    text(this, W / 2, 1160, [
      '按住己方城拖到目标城出兵，每次派出一半兵力',
      '攻下敌国都城即灭国；灭掉六国即一统，己方都城失守即败',
    ].join('\n'), { fontSize: '19px', color: '#a8957a', align: 'center', lineSpacing: 8 }).setOrigin(0.5);
  }

  makeContinueCard(save, y) {
    const k = kingdom(save.player);
    const snap = save.snap;
    const dead = Object.entries(snap.factions || {}).filter(([id, [alive]]) => id !== k.id && !alive).length;
    const mine = snap.cities.filter(([owner]) => owner === k.id).length;
    const pct = Math.round((mine / snap.cities.length) * 100);
    const cw = 560;
    const ch = 150;
    const x0 = (W - cw) / 2;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35).fillRoundedRect(x0 + 3, y - ch / 2 + 6, cw, ch, 18);
    g.fillStyle(0xefe2c2, 1).fillRoundedRect(x0, y - ch / 2, cw, ch, 18);
    g.lineStyle(4, 0xb8860b, 1).strokeRoundedRect(x0, y - ch / 2, cw, ch, 18);
    kingdomBall(this, x0 + 80, y - 4, 46, k.color, k.name);
    text(this, x0 + 150, y - 40, `继续一统 · ${k.name}国`, { fontSize: '34px', fontStyle: 'bold', color: '#2b1d10' });
    text(this, x0 + 150, y + 12, `已灭 ${dead}/6 国 · 天下 ${pct}%`, { fontSize: '24px', color: '#5a4330' });
    text(this, x0 + cw - 24, y, '▶', { fontSize: '40px', color: '#8b3a1a' }).setOrigin(1, 0.5);
    const zone = this.add.zone(W / 2, y, cw, ch).setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => this.scene.start('Game', { mode: 'unify', player: k.id, resume: true }));
  }
}
