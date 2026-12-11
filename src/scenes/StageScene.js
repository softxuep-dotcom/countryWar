import Phaser from 'phaser';
import { W, H, ADS } from '../config.js';
import { STAGES, stageById, kingdom } from '../data/levels.js';
import { skinDef, flagDef } from '../data/cosmetics.js';
import {
  loadCleared, loadBestTimes, loadCampaign, loadProfile, unifiedCount,
  isStageUnlocked, isStageCleared, nextPlayableStage,
} from '../save.js';
import { text, button, backdrop, fitCamera, toast, coinBadge, attachUnlockCorner } from '../ui/widgets.js';
import { ballView } from '../ui/cosmetics.js';
import { rewardedAvailable, showRewarded } from '../ui/ads.js';

const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// 关卡选择（征程）：4 关逐级解锁，点第 1–3 关弹“关前确认”半屏面板，点第 4 关进选国。
export class StageScene extends Phaser.Scene {
  constructor() { super('Stage'); }

  // data.pick：从府库换装回来时，重新打开对应关卡的关前确认
  init(data) {
    this.reopen = data?.pick || null;
    this.unlockedToast = !!data?.unlockedToast;
  }

  create() {
    fitCamera(this);
    backdrop(this);
    this.sheet = null;
    const p = loadProfile();
    const cleared = loadCleared();
    const best = loadBestTimes();
    const curId = nextPlayableStage(cleared);

    button(this, 110, 92, 140, 64, { label: '‹ 返回', fontSize: 26, onClick: () => this.scene.start('Menu') });
    text(this, W / 2, 92, '征程', { fontSize: '46px', fontStyle: 'bold', color: '#f3e3b5' }).setOrigin(0.5);
    coinBadge(this, W - 60, 92, p.coins);
    text(this, W / 2, 158, '一关一关解锁 · 最后列国争霸', { fontSize: '23px', color: '#e0c58a' }).setOrigin(0.5);

    let y = 278;
    for (const s of STAGES) {
      const unlocked = isStageUnlocked(s.id, cleared);
      const done = isStageCleared(s.id, cleared);
      const current = unlocked && s.id === curId && !done;
      const ch = s.id === 'stage4' ? 210 : 186;
      this.makeCard(s, y, ch, { unlocked, done, current, bestSec: best[s.id] });
      y += ch + 26;
    }

    text(this, W / 2, 1196, '首次通关 +100 刀币 · 重玩只得灭国刀币', { fontSize: '20px', color: '#a8957a' }).setOrigin(0.5);
    attachUnlockCorner(this, () => this.scene.restart({ unlockedToast: true }));
    if (this.unlockedToast) toast(this, '已解锁全部关卡');

    if (this.reopen && ['stage1', 'stage2', 'stage3'].includes(this.reopen)) {
      this.openSheet(stageById(this.reopen));
    }
  }

  makeCard(s, y, ch, { unlocked, done, current, bestSec }) {
    const cw = 640;
    const x0 = (W - cw) / 2;
    const top = y - ch / 2;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35).fillRoundedRect(x0 + 3, top + 6, cw, ch, 18);
    g.fillStyle(unlocked ? (current ? 0xf7ecd0 : 0xefe2c2) : 0x3b3127, 1).fillRoundedRect(x0, top, cw, ch, 18);
    g.lineStyle(current ? 5 : 3, current ? 0xc0392b : done ? 0xb8860b : unlocked ? 0x8b6a3e : 0x6b5c4d, 1)
      .strokeRoundedRect(x0, top, cw, ch, 18);

    // 序号圆徽
    const numCol = current ? 0xb5452c : unlocked ? 0x2f2a25 : 0x6f655b;
    this.add.circle(x0 + 54, top + 58, 32, numCol).setStrokeStyle(3, 0xffffff, 0.9);
    text(this, x0 + 54, top + 58, String(s.num), { fontSize: '32px', fontStyle: 'bold', color: '#fff3d6' }).setOrigin(0.5);

    // 标题 + 标签
    const titleCol = unlocked ? '#2b1d10' : '#b8aa96';
    const titleT = text(this, x0 + 104, top + 24, s.name, { fontSize: '32px', fontStyle: 'bold', color: titleCol });
    text(this, titleT.x + titleT.width + 14, top + 30, s.tag, {
      fontSize: '18px', fontStyle: 'bold', color: unlocked ? '#4a3826' : '#c9bca8',
      backgroundColor: unlocked ? '#d9cba8' : '#52463a', padding: { x: 10, y: 4 },
    });

    // 参战国色点
    let fx = x0 + 108;
    const fy = top + 84;
    for (let i = 0; i < s.factions.length; i++) {
      const f = s.factions[i];
      this.add.circle(fx, fy, 9, f.color).setStrokeStyle(1.5, 0xffffff, 0.9);
      if (s.factions.length <= 5) {
        const label = text(this, fx + 15, fy, i === 0 ? `${f.name} vs` : f.name, {
          fontSize: '20px', color: unlocked ? '#4a3826' : '#a89a86',
        }).setOrigin(0, 0.5);
        fx += label.width + 32;
      } else {
        fx += Math.min(28, 400 / s.factions.length);
      }
    }

    // 新玩法说明
    text(this, x0 + 104, top + 114, `新玩法：${s.newFeature}`, {
      fontSize: '20px', color: unlocked ? '#6b553b' : '#968876',
    });

    if (s.id === 'stage4') {
      text(this, x0 + 104, top + 152, `已一统 ${unifiedCount()}/7 国`, {
        fontSize: '20px', fontStyle: 'bold', color: unlocked ? '#8b5a00' : '#968876',
      });
    }

    // 右侧状态
    if (!unlocked) {
      text(this, x0 + cw - 24, top + 36, `🔒 ${s.unlockHint}`, {
        fontSize: '20px', fontStyle: 'bold', color: '#c9bca8',
      }).setOrigin(1, 0.5);
    } else if (done) {
      text(this, x0 + cw - 24, top + 36, '✓ 已通关', {
        fontSize: '22px', fontStyle: 'bold', color: '#2e7d32',
      }).setOrigin(1, 0.5);
      if (bestSec) {
        text(this, x0 + cw - 24, top + 68, `最快 ${fmtTime(bestSec)}`, {
          fontSize: '18px', color: '#6b553b',
        }).setOrigin(1, 0.5);
      }
    } else if (current) {
      text(this, x0 + cw - 24, top + 36, '当前', {
        fontSize: '20px', fontStyle: 'bold', color: '#fff3d6',
        backgroundColor: '#b5452c', padding: { x: 10, y: 4 },
      }).setOrigin(1, 0.5);
    }

    const zone = this.add.zone(W / 2, y, cw, ch).setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => {
      if (!unlocked) {
        toast(this, `请先通关第 ${s.num - 1} 关`);
        return;
      }
      if (s.id === 'stage4') {
        this.scene.start('Pick', { back: 'Stage' });
        return;
      }
      this.openSheet(s);
    });
  }

  // 关前确认（半屏面板）：缩略地图、对手、新玩法、换装、看广告加兵、出征
  openSheet(s) {
    this.sheet?.destroy();
    const objs = [];
    const depth = 300;
    const p = loadProfile();
    const save = loadCampaign();
    const lvl = s.level;
    const features = lvl.features;
    let bonus = 0;

    const top = H - 760;
    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.55).setDepth(depth).setInteractive();
    dim.on('pointerdown', (pointer) => { if (pointer.worldY < top) this.closeSheet(); });
    objs.push(dim);

    const g = this.add.graphics().setDepth(depth + 1);
    g.fillStyle(0xefe2c2, 1).fillRoundedRect(0, top, W, H - top + 30, 28);
    g.lineStyle(4, 0xb8860b, 1).strokeRoundedRect(0, top, W, H - top + 30, 28);
    g.fillStyle(0x8b6a3e, 0.6).fillRoundedRect(W / 2 - 48, top + 16, 96, 8, 4);
    objs.push(g);

    objs.push(text(this, W / 2, top + 64, `第${s.num}关 · ${s.name}`, {
      fontSize: '40px', fontStyle: 'bold', color: '#2b1d10',
    }).setOrigin(0.5).setDepth(depth + 2));

    // 左：缩略地图预览
    const mx = 48;
    const my = top + 114;
    const mw = 230;
    const mh = 200;
    const mg = this.add.graphics().setDepth(depth + 2);
    mg.fillStyle(0xdfd3b4, 1).fillRoundedRect(mx, my, mw, mh, 14);
    mg.lineStyle(2, 0x8b6a3e, 1).strokeRoundedRect(mx, my, mw, mh, 14);
    this.drawMiniPreview(mg, lvl, mx + 12, my + 12, mw - 24, mh - 24);
    objs.push(mg);

    // 右：参战国与目标信息
    const ix = 304;
    const enemies = lvl.factions.filter((f) => f.id !== lvl.player).map((f) => f.name).join('、');
    const infoLines = [
      `你：${lvl.factions[0].name}国`,
      `对手：${enemies}`,
      `目标：攻下 ${lvl.factions.length - 1} 国都城`,
      `城池：共 ${lvl.cities.length} 座`,
      `地图：${s.mapDesc}`,
    ];
    objs.push(text(this, ix, my + 6, infoLines.join('\n'), {
      fontSize: '23px', color: '#3b2a1a', lineSpacing: 12,
    }).setDepth(depth + 2));

    // 新玩法提示框
    const ny = my + mh + 22;
    const ng = this.add.graphics().setDepth(depth + 2);
    ng.fillStyle(0xfff4dc, 1).fillRoundedRect(48, ny, W - 96, 86, 14);
    ng.lineStyle(2, 0xb8860b, 1).strokeRoundedRect(48, ny, W - 96, 86, 14);
    objs.push(ng);
    objs.push(text(this, 70, ny + 16, '本关新玩法', { fontSize: '21px', fontStyle: 'bold', color: '#8b5a00' }).setDepth(depth + 2));
    objs.push(text(this, 70, ny + 48, s.newFeature, { fontSize: '21px', color: '#3b2a1a' }).setDepth(depth + 2));

    // 当前装扮预览 + 换装入口
    const by = ny + 134;
    const meF = lvl.factions[0];
    objs.push(ballView(this, 190, by, 32, meF.color, meF.name, p.skin, p.flag, true).setDepth(depth + 2));
    const dress = text(this, 260, by, `${skinDef(p.skin).name} · ${flagDef(p.flag).name} · 换装 ›`, {
      fontSize: '24px', color: '#8b5a00',
    }).setOrigin(0, 0.5).setDepth(depth + 2).setInteractive({ useHandCursor: true });
    dress.on('pointerdown', () => this.scene.start('Shop', { back: 'Stage', pick: s.id }));
    objs.push(dress);

    // 看广告开局加兵（第 1 关不放广告）
    let ay = by + 76;
    if (features.ads && rewardedAvailable()) {
      const adBtn = button(this, W / 2, ay, 540, 76, {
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
      ay += 68;
    }

    if (features.save && save && kingdom(save.player)) {
      const saveStage = stageById(save.stageId);
      objs.push(text(this, W / 2, ay + 6, `开新局会覆盖当前进度（${saveStage.name} · ${kingdom(save.player).name}国）`, {
        fontSize: '20px', color: '#b23a2a',
      }).setOrigin(0.5).setDepth(depth + 2));
    }

    objs.push(button(this, W / 2, H - 84, 540, 94, {
      label: '出征', fontSize: 40, fill: 0x7a4a14, stroke: 0xffd54a,
      onClick: () => this.scene.start('Game', { stageId: s.id, player: lvl.player, bonus }),
    }).setDepth(depth + 2));

    this.sheet = { destroy: () => objs.forEach((o) => o.destroy()) };
  }

  drawMiniPreview(g, lvl, x0, y0, w, h) {
    const mw = lvl.mapSize?.w || W;
    const mh = lvl.mapSize?.h || H;
    const sc = Math.min(w / mw, h / mh);
    const ox = x0 + (w - mw * sc) / 2;
    const oy = y0 + (h - mh * sc) / 2;
    const byId = Object.fromEntries(lvl.cities.map((c) => [c.id, c]));
    const colorOf = (owner) => {
      if (!owner) return 0xa89b82;
      return lvl.factions.find((f) => f.id === owner)?.color ?? 0xa89b82;
    };
    g.lineStyle(2, 0x8b7b60, 0.7);
    for (const [a, b] of lvl.roads) {
      const A = byId[a];
      const B = byId[b];
      if (!A || !B) continue;
      g.lineBetween(ox + A.x * sc, oy + A.y * sc, ox + B.x * sc, oy + B.y * sc);
    }
    for (const c of lvl.cities) {
      const r = c.type === 'capital' ? 7 : 5;
      g.fillStyle(colorOf(c.owner), 1).fillCircle(ox + c.x * sc, oy + c.y * sc, r);
      g.lineStyle(1.5, 0xffffff, 0.9).strokeCircle(ox + c.x * sc, oy + c.y * sc, r);
    }
  }

  closeSheet() {
    this.sheet?.destroy();
    this.sheet = null;
  }
}
