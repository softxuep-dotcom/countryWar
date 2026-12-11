import Phaser from 'phaser';
import { W, VERSION } from '../config.js';
import { KINGDOMS, kingdom, stageById } from '../data/levels.js';
import { skinDef, flagDef } from '../data/cosmetics.js';
import {
  loadCleared, loadCampaign, loadProfile,
  isStageUnlocked, clearedStageCount, nextPlayableStage,
} from '../save.js';
import { text, button, backdrop, kingdomBall, fitCamera, coinBadge, toast, attachUnlockCorner } from '../ui/widgets.js';
import { ballView } from '../ui/cosmetics.js';
import { openSettings } from '../ui/settings.js';

// 还没玩过列国争霸时，首页形象位默认用赵的样子
const FALLBACK = { id: 'zhao', name: '赵', color: 0xe67e22 };

// 首页：顶栏（设置 / 刀币）、形象位（点了进府库）、继续卡、征程（关卡选择）、列国争霸、府库
export class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }

  init(data) { this.unlockedToast = !!data?.unlockedToast; }

  create() {
    fitCamera(this);
    // 调试：?play=stage1|stage2|stage3|qin 直接开局；?play=stage 直接进选关
    const q = new URLSearchParams(globalThis.location?.search || '').get('play');
    if (q && !this.registry.get('jumped')) {
      this.registry.set('jumped', true);
      if (q === 'stage') { this.scene.start('Stage'); return; }
      if (['stage1', 'stage2', 'stage3'].includes(q)) { this.scene.start('Game', { stageId: q, player: 'zhao' }); return; }
      if (q === 'tutorial') { this.scene.start('Game', { stageId: 'stage1', player: 'zhao' }); return; }
      if (kingdom(q)) { this.scene.start('Game', { stageId: 'stage4', player: q }); return; }
    }

    backdrop(this);
    const p = loadProfile();
    button(this, 110, 92, 140, 64, { label: '设置', fontSize: 26, onClick: () => openSettings(this) });
    coinBadge(this, W - 60, 92, p.coins);

    text(this, W / 2, 196, '列国', {
      fontSize: '96px', fontStyle: 'bold', color: '#f3e3b5', stroke: '#5a3a1a', strokeThickness: 8,
    }).setOrigin(0.5);
    text(this, W / 2, 278, '拖线出兵 · 灭都即灭国', { fontSize: '28px', color: '#e0c58a' }).setOrigin(0.5);

    // 形象位：上次所用国的颜色 + 当前皮肤和国旗，点了进府库
    const k = kingdom(p.lastKingdom) || FALLBACK;
    ballView(this, W / 2 - 18, 456, 72, k.color, k.name, p.skin, p.flag);
    text(this, W / 2, 568, `${skinDef(p.skin).name} · ${flagDef(p.flag).name} · 换装 ›`, {
      fontSize: '22px', color: '#e0c58a',
    }).setOrigin(0.5);
    this.add.zone(W / 2, 466, 320, 230).setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.scene.start('Shop', { back: 'Menu' }));

    const save = loadCampaign();
    const cleared = loadCleared();
    const doneCount = clearedStageCount(cleared);
    const nextId = nextPlayableStage(cleared);
    const nextStage = stageById(nextId);

    let y = 690;
    if (save && kingdom(save.player)) {
      this.makeContinueCard(save, y);
      y += 164;
    }

    // 主按钮：征程（进关卡选择）
    const mainLabel = save ? '征程' : doneCount >= 4 ? '征程 · 关卡选择' : `征程 · 第${nextStage.num}关`;
    const mainSub = save
      ? `关卡选择 · 已过 ${doneCount}/4 关`
      : doneCount >= 4
        ? '4 关已全通 · 重温任意关卡'
        : `${nextStage.name} · 已过 ${doneCount}/4 关`;
    button(this, W / 2, y, 560, 122, {
      label: mainLabel,
      sub: mainSub,
      fontSize: 42,
      fill: 0x8b3a1a,
      stroke: 0xffd54a,
      onClick: () => this.scene.start('Stage'),
    });
    y += 144;

    // 列国争霸快捷入口：通关第 3 关后解锁
    const unifyUnlocked = isStageUnlocked('stage4', cleared);
    const unified = KINGDOMS.filter((kk) => cleared.has(`unify:${kk.id}`)).length;
    button(this, W / 2, y, 560, 96, {
      label: unifyUnlocked ? '列国争霸' : '🔒 列国争霸',
      sub: unifyUnlocked
        ? (unified ? `选你老家对应的国 · 已用 ${unified}/7 国一统` : '选你老家对应的国 · 2 倍大地图')
        : '通关第3关解锁 · 选你老家对应的国',
      fontSize: 32,
      fill: unifyUnlocked ? 0x6b451c : 0x3b3127,
      stroke: unifyUnlocked ? 0xe0c58a : 0x6b5c4d,
      color: unifyUnlocked ? '#fff3d6' : '#a89a86',
      onClick: () => {
        if (!unifyUnlocked) {
          toast(this, '通关第 3 关「中原逐鹿」后解锁列国争霸');
          return;
        }
        this.scene.start('Pick', { back: 'Menu' });
      },
    });

    button(this, W / 2, 1146, 560, 86, {
      label: '府库 · 皮肤 国旗', fontSize: 30, onClick: () => this.scene.start('Shop', { back: 'Menu' }),
    });
    text(this, W / 2, 1228, `v${VERSION}`, { fontSize: '16px', color: '#6f5f48' }).setOrigin(0.5);
    attachUnlockCorner(this, () => this.scene.restart({ unlockedToast: true }));
    if (this.unlockedToast) toast(this, '已解锁全部关卡');
  }

  makeContinueCard(save, y) {
    const k = kingdom(save.player);
    const s = stageById(save.stageId || 'stage4');
    const snap = save.snap;
    const totalEnemies = Object.keys(snap.factions || {}).length - 1;
    const dead = Object.entries(snap.factions || {}).filter(([id, [alive]]) => id !== k.id && !alive).length;
    const mine = snap.cities.filter(([owner]) => owner === k.id).length;
    const pct = Math.round((mine / snap.cities.length) * 100);
    const cw = 560;
    const ch = 136;
    const x0 = (W - cw) / 2;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35).fillRoundedRect(x0 + 3, y - ch / 2 + 6, cw, ch, 18);
    g.fillStyle(0xefe2c2, 1).fillRoundedRect(x0, y - ch / 2, cw, ch, 18);
    g.lineStyle(4, 0xb8860b, 1).strokeRoundedRect(x0, y - ch / 2, cw, ch, 18);
    kingdomBall(this, x0 + 74, y - 4, 42, k.color, k.name);
    const cardTitle = s.id === 'stage4' ? `继续 · 列国争霸 · ${k.name}国` : `继续 · 第${s.num}关 ${s.name}`;
    text(this, x0 + 138, y - 36, cardTitle, { fontSize: '30px', fontStyle: 'bold', color: '#2b1d10' });
    text(this, x0 + 138, y + 12, `已灭 ${dead}/${totalEnemies} 国 · 天下 ${pct}%`, { fontSize: '23px', color: '#5a4330' });
    text(this, x0 + cw - 24, y, '▶', { fontSize: '38px', color: '#8b3a1a' }).setOrigin(1, 0.5);
    const zone = this.add.zone(W / 2, y, cw, ch).setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => this.scene.start('Game', { stageId: s.id, player: k.id, resume: true }));
  }
}
