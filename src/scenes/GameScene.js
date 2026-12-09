import Phaser from 'phaser';
import { W, H, NEUTRAL, HUD_TOP, HUD_BOTTOM, CITY_TYPES, SKILLS, SEND_RATIO } from '../config.js';
import { TUTORIAL, buildUnifyLevel } from '../data/levels.js';
import { THEMES } from '../data/themes.js';
import { World } from '../game/World.js';
import { AIController, aiParams } from '../game/AI.js';
import { MapPainter } from '../game/MapPainter.js';
import { markCleared, loadCampaign, saveCampaign, clearCampaign } from '../save.js';
import { text, button } from '../ui/widgets.js';

const PLAYER_RING = 0xffd54a;
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const rand = (a, b) => a + Math.random() * (b - a);

export class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }

  // data: { mode: 'tutorial' } 或 { mode: 'unify', player: 国 id, resume: 是否读档 }
  init(data) {
    this.mode = data?.mode === 'unify' ? 'unify' : 'tutorial';
    this.playerId = data?.player;
    this.resume = !!data?.resume;
  }

  create() {
    this.level = this.mode === 'unify' ? buildUnifyLevel(this.playerId) : TUTORIAL;
    this.theme = THEMES[this.level.theme];
    this.world = new World(this.level);
    this.resumed = false;
    if (this.mode === 'unify') {
      const save = loadCampaign();
      if (this.resume && save && save.player === this.playerId && this.world.restore(save.snap)) this.resumed = true;
      else saveCampaign(this.playerId, this.world.snapshot(), null); // 新开一局：先存开局档
    }
    this.ais = this.level.factions
      .filter((f) => f.id !== this.level.player)
      .map((f) => new AIController(this.world, f.id, aiParams(f.ai)));

    this.speed = 1;
    this.paused = false;
    this.modal = null;
    this.skillMode = null;
    this.drag = null;
    this.panel = null;
    this.ended = false;
    this.resultShown = false;
    this.validTargets = new Set();
    this.toastObj = null;

    this.painter = new MapPainter(this, this.level, this.world, this.theme);
    this.painter.paint();
    this.drawRoads();
    this.armyG = this.add.graphics().setDepth(15);
    this.armyLabels = [];
    this.cityViews = this.world.cities.map((c) => this.makeCityView(c));
    this.overlayG = this.add.graphics().setDepth(35);
    this.dragG = this.add.graphics().setDepth(40);
    this.dragLabel = text(this, 0, 0, '', {
      fontSize: '24px', fontStyle: 'bold', color: '#fff3b0', stroke: '#1a120b', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(41).setVisible(false);

    this.buildHud();
    this.setupInput();
    this.startHints();
    if (this.resumed) this.toast(`已读档 · 已灭 ${this.deadCount()}/${this.enemyCount()} 国`, 2200);
    this.cameras.main.fadeIn(250, 0, 0, 0);
    window.__lieguo = { scene: this, world: this.world };
  }

  update(time, delta) {
    const dt = Math.min(delta, 60) / 1000;
    if (!this.paused && !this.world.result) {
      const steps = this.speed;
      for (let i = 0; i < steps; i++) {
        this.world.update(dt);
        for (const ai of this.ais) ai.update(dt);
      }
    }
    this.handleEvents();
    this.refreshCities(time);
    this.drawArmies(time);
    this.refreshHud();
    this.tickHints();
    if (this.drag) this.renderDrag();
  }

  // ---------- 小工具 ----------

  colorOf(owner) { return owner === NEUTRAL ? this.theme.neutral : this.world.faction(owner).color; }
  nameOf(owner) { return owner === NEUTRAL ? '中立' : this.world.faction(owner).short; }

  cityAt(x, y, extra = 16) {
    let best = null;
    let bd = Infinity;
    for (const c of this.world.cities) {
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < c.radius + extra && d < bd) { best = c; bd = d; }
    }
    return best;
  }

  sendCount(c) { return Math.floor(c.troops * SEND_RATIO); }

  enemyCount() { return this.level.factions.length - 1; }
  deadCount() { return this.level.factions.filter((f) => f.id !== this.world.player && !this.world.faction(f.id).alive).length; }
  sharePct() { return Math.round((this.world.citiesOf(this.world.player).length / this.world.cities.length) * 100); }

  // ---------- 地图与城池 ----------

  drawRoads() {
    const g = this.add.graphics().setDepth(5);
    for (const e of this.world.edges) {
      const A = this.world.cities[e.a];
      const B = this.world.cities[e.b];
      if (e.sea) {
        this.dashed(g, A.x, A.y, B.x, B.y, 14, 10, 3, 0xffffff, 0.6);
      } else {
        g.lineStyle(10, 0x5a4026, 0.3).lineBetween(A.x, A.y, B.x, B.y);
        g.lineStyle(4, 0xf6ead0, 0.8).lineBetween(A.x, A.y, B.x, B.y);
      }
    }
  }

  dashed(g, x1, y1, x2, y2, dash, gap, width, color, alpha) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const dx = (x2 - x1) / len;
    const dy = (y2 - y1) / len;
    g.lineStyle(width, color, alpha);
    for (let s = 0; s < len; s += dash + gap) {
      const e = Math.min(len, s + dash);
      g.lineBetween(x1 + dx * s, y1 + dy * s, x1 + dx * e, y1 + dy * e);
    }
  }

  makeCityView(c) {
    const r = c.radius;
    const cont = this.add.container(c.x, c.y).setDepth(20);
    const shadow = this.add.ellipse(0, r * 0.8, r * 2.1, r * 0.75, 0x000000, 0.25);
    const warn = this.add.circle(0, 0, r + 10).setStrokeStyle(4, 0xff3b30, 1).setVisible(false);
    const ring = this.add.circle(0, 0, r + 5).setStrokeStyle(4, PLAYER_RING, 1);
    const body = this.add.circle(0, 0, r, this.colorOf(c.owner)).setStrokeStyle(3, 0xffffff, 0.95);
    const gloss = this.add.ellipse(-r * 0.3, -r * 0.42, r * 0.9, r * 0.5, 0xffffff, 0.22);
    const pips = this.add.graphics();
    const num = text(this, 0, -2, '', {
      fontSize: r > 30 ? '28px' : '24px', fontStyle: 'bold', stroke: '#1a120b', strokeThickness: 5,
    }).setOrigin(0.5);
    const name = text(this, 0, r + 15, c.name, {
      fontSize: '19px', fontStyle: 'bold', color: '#2b1d10', stroke: '#f4ead2', strokeThickness: 5,
    }).setOrigin(0.5);
    const parts = [shadow, warn, ring, body, gloss, pips, num, name];
    const badge = this.theme.badges[c.type];
    if (badge) {
      const bx = r * 0.78;
      const by = -r * 0.78;
      parts.push(this.add.circle(bx, by, 13, 0x2b1d10).setStrokeStyle(2, 0xf4ead2, 1));
      parts.push(text(this, bx, by, badge, { fontSize: '15px', fontStyle: 'bold', color: '#f4ead2' }).setOrigin(0.5));
    }
    const flame = text(this, -r * 0.8, -r * 0.85, '🔥', { fontSize: '22px' }).setOrigin(0.5).setVisible(false);
    parts.push(flame);
    cont.add(parts);
    return { c, cont, body, ring, warn, pips, num, flame, owner: null, shown: -1, level: -1 };
  }

  refreshCities(time) {
    const w = this.world;
    const me = w.player;
    const threatened = new Set();
    for (const a of w.armies) {
      if (a.owner !== me && w.isHostile(me, a.owner) && w.cities[a.target].owner === me) threatened.add(a.target);
    }
    const pulse = 0.55 + 0.45 * Math.sin(time / 120);
    for (const v of this.cityViews) {
      const c = v.c;
      if (v.owner !== c.owner) {
        v.owner = c.owner;
        v.body.setFillStyle(this.colorOf(c.owner), 1);
        v.ring.setVisible(c.owner === me);
      }
      const shown = Math.floor(c.troops);
      if (shown !== v.shown) { v.shown = shown; v.num.setText(String(shown)); }
      if (v.level !== c.level) { v.level = c.level; this.drawPips(v); }
      const burning = c.burnUntil > w.time;
      v.flame.setVisible(burning);
      if (burning) v.flame.setScale(0.9 + 0.2 * Math.sin(time / 90));
      const warn = threatened.has(c.id);
      v.warn.setVisible(warn);
      if (warn) v.warn.setAlpha(pulse);
    }
  }

  drawPips(v) {
    const g = v.pips;
    g.clear();
    const lv = v.c.level;
    if (lv <= 1) return;
    const y = v.c.radius * 0.72;
    for (let i = 0; i < lv; i++) {
      const x = (i - (lv - 1) / 2) * 11;
      g.fillStyle(0xffd54a, 1).fillCircle(x, y, 4);
      g.lineStyle(1.5, 0x1a120b, 1).strokeCircle(x, y, 4);
    }
  }

  drawArmies(time) {
    const g = this.armyG;
    g.clear();
    let li = 0;
    for (const a of this.world.armies) {
      const p = this.world.armyPos(a);
      const from = this.world.cities[a.path[a.seg]];
      const to = this.world.cities[a.path[a.seg + 1]];
      let dx = to.x - from.x;
      let dy = to.y - from.y;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      const col = this.colorOf(a.owner);
      const n = Math.min(7, 1 + Math.floor(Math.sqrt(a.count)));
      for (let i = n - 1; i >= 0; i--) {
        const back = i * 8;
        const side = i === 0 ? 0 : (i % 2 ? 5 : -5);
        const bob = Math.sin(time / 90 + i * 1.7 + a.id) * 1.5;
        const x = p.x - dx * back - dy * side;
        const y = p.y - dy * back + dx * side + bob;
        g.fillStyle(0x000000, 0.25).fillCircle(x + 1.5, y + 3, 6.5);
        g.fillStyle(col, 1).fillCircle(x, y, 6.5);
        g.lineStyle(2, 0xffffff, 0.95).strokeCircle(x, y, 6.5);
      }
      let label = this.armyLabels[li];
      if (!label) {
        label = text(this, 0, 0, '', { fontSize: '18px', fontStyle: 'bold', stroke: '#1a120b', strokeThickness: 4 })
          .setOrigin(0.5).setDepth(16);
        this.armyLabels.push(label);
      }
      label.setVisible(true).setPosition(p.x, p.y - 17).setText(String(a.count));
      li++;
    }
    for (; li < this.armyLabels.length; li++) this.armyLabels[li].setVisible(false);
  }

  // ---------- 输入：拖线出兵 ----------

  setupInput() {
    this.input.on('pointerdown', (p, over) => {
      if (over && over.length) return;
      this.onDown(p);
    });
    this.input.on('pointermove', (p) => this.onMove(p));
    this.input.on('pointerup', (p) => this.onUp(p));
    this.input.on('pointerupoutside', () => this.cancelDrag());
  }

  onDown(p) {
    if (this.ended || this.paused) return;
    if (p.y < HUD_TOP || p.y > HUD_BOTTOM) return;
    const c = this.cityAt(p.x, p.y);
    if (this.skillMode) { this.castSkillAt(c); return; }
    this.closePanel();
    if (c && c.owner === this.world.player) {
      this.drag = { sources: [c.id], sx: p.x, sy: p.y, px: p.x, py: p.y, moved: false, hover: null };
      this.computeTargets();
      this.renderDrag();
    } else if (c) {
      this.showPanel(c);
    }
  }

  onMove(p) {
    const d = this.drag;
    if (!d) return;
    d.px = p.x;
    d.py = p.y;
    if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) > 12) d.moved = true;
    if (!d.moved) return;
    const c = this.cityAt(p.x, p.y, 4);
    if (c && c.owner === this.world.player && !d.sources.includes(c.id)) {
      d.sources.push(c.id); // 拖动经过的己方城一起出兵
      this.computeTargets();
      this.tweens.add({ targets: this.cityViews[c.id].cont, scale: { from: 1.15, to: 1 }, duration: 160 });
    }
    d.hover = c && c.id !== d.sources[0] ? c : null;
  }

  onUp(p) {
    const d = this.drag;
    if (!d) return;
    this.cancelDrag();
    if (!d.moved) {
      this.showPanel(this.world.cities[d.sources[0]]);
      return;
    }
    const target = this.cityAt(p.x, p.y, 4);
    if (!target) return;
    const w = this.world;
    let sent = 0;
    for (const id of d.sources) {
      if (id === target.id) continue;
      const a = w.orderRatio(w.player, id, target.id, SEND_RATIO);
      if (a) sent += a.count;
    }
    if (sent > 0) {
      this.tweens.add({ targets: this.cityViews[target.id].cont, scale: { from: 1.12, to: 1 }, duration: 180 });
      this.advanceHint('send');
    } else if (!(d.sources.length === 1 && d.sources[0] === target.id)) {
      this.floatText(target.x, target.y - 52, '无法到达', '#ff8a80');
    }
  }

  cancelDrag() {
    this.drag = null;
    this.dragG.clear();
    this.overlayG.clear();
    this.dragLabel.setVisible(false);
  }

  computeTargets() {
    const w = this.world;
    this.validTargets = new Set();
    for (const c of w.cities) {
      for (const s of this.drag.sources) {
        if (s !== c.id && w.canOrder(w.player, s, c.id)) { this.validTargets.add(c.id); break; }
      }
    }
  }

  renderDrag() {
    const g = this.dragG;
    const o = this.overlayG;
    g.clear();
    o.clear();
    const d = this.drag;
    if (!d) return;
    const w = this.world;
    for (const id of this.validTargets) {
      if (d.sources.includes(id)) continue;
      const c = w.cities[id];
      o.lineStyle(3, 0xffffff, 0.5).strokeCircle(c.x, c.y, c.radius + 8);
    }
    for (const id of d.sources) {
      const c = w.cities[id];
      g.lineStyle(5, PLAYER_RING, 0.95).strokeCircle(c.x, c.y, c.radius + 9);
    }
    if (!d.moved) { this.dragLabel.setVisible(false); return; }
    const target = d.hover;
    let total = 0;
    let anyValid = false;
    for (const id of d.sources) {
      if (target && id === target.id) continue;
      const src = w.cities[id];
      const path = target ? w.canOrder(w.player, id, target.id) : null;
      if (path) {
        anyValid = true;
        total += Math.max(0, this.sendCount(src));
        const pts = path.map((ci) => [w.cities[ci].x, w.cities[ci].y]);
        this.drawArrow(g, pts, 0xfff3b0, src.radius + 4, target.radius + 6);
      } else {
        const col = target ? 0xff5a4f : 0xffffff;
        this.drawArrow(g, [[src.x, src.y], [d.px, d.py]], col, src.radius + 4, 0);
      }
    }
    if (target) {
      o.lineStyle(5, anyValid ? 0xfff3b0 : 0xff5a4f, 1).strokeCircle(target.x, target.y, target.radius + 10);
      if (anyValid) {
        const own = target.owner === w.player;
        this.dragLabel.setVisible(true).setPosition(target.x, target.y - target.radius - 36)
          .setText(own ? `增援 ${total}` : `出兵 ${total}`)
          .setColor(own || total > target.troops * w.defOf(target) ? '#fff3b0' : '#ffab91');
      } else {
        this.dragLabel.setVisible(false);
      }
    } else {
      this.dragLabel.setVisible(false);
    }
  }

  drawArrow(g, pts, color, startInset, endInset) {
    const P = pts.map((p) => [p[0], p[1]]);
    const n = P.length;
    const trim = (i, j, inset) => {
      const len = Math.hypot(P[j][0] - P[i][0], P[j][1] - P[i][1]) || 1;
      P[i][0] += ((P[j][0] - P[i][0]) / len) * inset;
      P[i][1] += ((P[j][1] - P[i][1]) / len) * inset;
    };
    trim(0, 1, startInset);
    if (endInset) trim(n - 1, n - 2, endInset);
    for (const [width, c, alpha] of [[13, 0x1a120b, 0.3], [7, color, 0.95]]) {
      g.lineStyle(width, c, alpha);
      g.beginPath();
      g.moveTo(P[0][0], P[0][1]);
      for (let i = 1; i < n; i++) g.lineTo(P[i][0], P[i][1]);
      g.strokePath();
    }
    const [x2, y2] = P[n - 1];
    const [x1, y1] = P[n - 2];
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const ux = (x2 - x1) / len;
    const uy = (y2 - y1) / len;
    const hs = 18;
    g.fillStyle(color, 1).fillTriangle(
      x2 + ux * 8, y2 + uy * 8,
      x2 - ux * hs - uy * hs * 0.65, y2 - uy * hs + ux * hs * 0.65,
      x2 - ux * hs + uy * hs * 0.65, y2 - uy * hs - ux * hs * 0.65,
    );
  }

  // ---------- 城池面板（信息 / 升级） ----------

  showPanel(c) {
    this.closePanel();
    const w = this.world;
    const t = CITY_TYPES[c.type];
    const own = c.owner === w.player;
    const pw = 380;
    const ph = own ? 196 : 150;
    const px = Phaser.Math.Clamp(c.x, pw / 2 + 10, W - pw / 2 - 10);
    let py = c.y - c.radius - 24 - ph / 2;
    if (py - ph / 2 < HUD_TOP + 6) py = c.y + c.radius + 44 + ph / 2;
    const cont = this.add.container(px, py).setDepth(90);
    const g = this.add.graphics();
    g.fillStyle(0x1f160f, 0.95).fillRoundedRect(-pw / 2, -ph / 2, pw, ph, 16);
    g.lineStyle(3, 0xe0c58a, 1).strokeRoundedRect(-pw / 2, -ph / 2, pw, ph, 16);
    const title = text(this, -pw / 2 + 18, -ph / 2 + 14, `${c.name} · ${this.theme.typeNames[c.type]}  Lv${c.level}`, {
      fontSize: '24px', fontStyle: 'bold', color: '#f3e3b5',
    });
    const lines = [`归属：${this.nameOf(c.owner)}    守军系数 ×${t.def}`];
    if (c.owner === NEUTRAL) lines.push(`中立不产兵 · 攻下赏 ${t.bounty}${this.theme.gold}`);
    else lines.push(`产兵 ${w.prodOf(c).toFixed(1)}/秒 · 上限 ${w.capOf(c)} · ${this.theme.gold}+${t.gold}/秒`);
    if (!own) lines.push(`现在约需 ${Math.floor(c.troops * t.def) + 1} 兵攻下`);
    const body = text(this, -pw / 2 + 18, -ph / 2 + 54, lines.join('\n'), {
      fontSize: '19px', color: '#e8d6a8', lineSpacing: 6,
    });
    cont.add([g, title, body]);
    this.panel = { cont, btn: null, cost: null };
    if (own) {
      const cost = w.upgradeCost(c);
      const btn = button(this, px, py + ph / 2 - 40, 320, 60, {
        label: cost === null ? '已满级' : `升级到 Lv${c.level + 1}`,
        sub: cost === null ? '' : `${cost}${this.theme.gold} · 产兵和上限提升`,
        fontSize: 22,
        onClick: () => this.doUpgrade(c.id),
      }).setDepth(91);
      this.panel.btn = btn;
      this.panel.cost = cost;
      this.refreshPanelButton();
      this.advanceHint('tap');
    }
  }

  refreshPanelButton() {
    const p = this.panel;
    if (!p?.btn) return;
    const ok = p.cost !== null && this.world.faction(this.world.player).gold >= p.cost;
    if (p.ok === ok) return;
    p.ok = ok;
    p.btn.draw(ok ? 0x6b4a22 : 0x3a3028, ok ? 0xffd54a : 0x6d5c45);
    p.btn.label.setColor(ok ? '#fff3d6' : '#9c8c70');
  }

  doUpgrade(id) {
    const c = this.world.cities[id];
    if (this.world.upgrade(this.world.player, id)) this.showPanel(c);
    else if (this.world.upgradeCost(c) !== null) this.floatText(c.x, c.y - 52, `${this.theme.gold}不够`, '#ff8a80');
  }

  closePanel() {
    if (!this.panel) return;
    this.panel.cont.destroy();
    this.panel.btn?.destroy();
    this.panel = null;
  }

  // ---------- 计策 ----------

  onSkill(kind) {
    if (this.ended || this.paused) return;
    const w = this.world;
    const s = SKILLS[kind];
    const label = this.theme.skills[kind];
    if (this.skillMode === kind) { this.setSkillMode(null); return; }
    const cd = w.cooldownLeft(w.player, kind);
    if (cd > 0) { this.toast(`${label}冷却中（${Math.ceil(cd)} 秒）`); return; }
    if (w.faction(w.player).gold < s.cost) { this.toast(`${this.theme.gold}不够：${label}需要 ${s.cost}`); return; }
    this.setSkillMode(kind);
  }

  setSkillMode(kind) {
    this.skillMode = kind;
    this.cancelDrag();
    this.closePanel();
    for (const [k, b] of Object.entries(this.skillButtons)) {
      b.btn.draw(k === kind ? 0x8b3a1a : 0x5a4330, k === kind ? 0xffd54a : 0xe0c58a);
    }
    if (kind) {
      this.banner.setText(`点选要「${this.theme.skills[kind]}」的敌城或中立城（点空白取消）`).setVisible(true);
    } else {
      this.banner.setVisible(false);
    }
  }

  castSkillAt(c) {
    const w = this.world;
    const me = w.player;
    const kind = this.skillMode;
    this.setSkillMode(null);
    if (!c || kind !== 'fire') return;
    if (c.owner === me) { this.toast('不能对自己的城用'); return; }
    w.castFire(me, c.id);
  }

  // ---------- HUD ----------

  buildHud() {
    const th = this.theme;
    const g = this.add.graphics().setDepth(100);
    g.fillStyle(th.panel, 0.95).fillRect(0, 0, W, HUD_TOP);
    g.fillStyle(th.panel, 0.95).fillRect(0, HUD_BOTTOM, W, H - HUD_BOTTOM);
    g.lineStyle(3, 0xe0c58a, 0.8).lineBetween(0, HUD_TOP, W, HUD_TOP).lineBetween(0, HUD_BOTTOM, W, HUD_BOTTOM);

    text(this, 20, 12, `${this.level.chapter} · ${this.level.title}`, {
      fontSize: '28px', fontStyle: 'bold', color: th.accent,
    }).setDepth(101);
    this.goldText = text(this, W - 20, 12, '', { fontSize: '28px', fontStyle: 'bold', color: '#ffd54a' })
      .setOrigin(1, 0).setDepth(101);
    this.clockText = text(this, 20, 52, '', { fontSize: '18px', color: '#bfae8e' }).setDepth(101);
    this.goalText = text(this, W - 20, 52, '', { fontSize: '18px', color: '#bfae8e' }).setOrigin(1, 0).setDepth(101);
    this.shareG = this.add.graphics().setDepth(101);
    this.shareKey = '';

    const fs = this.level.factions;
    const step = (W - 40) / fs.length;
    this.chips = fs.map((f, i) => {
      const x = 20 + i * step;
      const isMe = f.id === this.level.player;
      const dot = this.add.circle(x + 11, 128, 10, f.color).setStrokeStyle(2, isMe ? PLAYER_RING : 0xffffff).setDepth(101);
      const label = text(this, x + 26, 128, '', {
        fontSize: fs.length > 5 ? '18px' : '20px', fontStyle: isMe ? 'bold' : 'normal', color: '#f4ead2',
      }).setOrigin(0, 0.5).setDepth(101);
      return { f, dot, label, last: '' };
    });

    // 底栏只有三个按钮：大招火攻、暂停、速度
    const by = (HUD_BOTTOM + H) / 2 + 2;
    this.skillButtons = {};
    const fx = 180;
    const fw = 300;
    const fh = 104;
    const fireBtn = button(this, fx, by, fw, fh, {
      label: th.skills.fire, sub: `${SKILLS.fire.cost}${th.gold} · 烧掉敌城一半兵力`, fontSize: 34,
      onClick: () => this.onSkill('fire'),
    }).setDepth(102);
    this.skillButtons.fire = {
      btn: fireBtn,
      cdG: this.add.graphics().setDepth(104),
      cdText: text(this, fx, by - 8, '', {
        fontSize: '34px', fontStyle: 'bold', color: '#ffffff', stroke: '#000000', strokeThickness: 5,
      }).setOrigin(0.5).setDepth(105),
      x: fx, y: by, w: fw, h: fh, lastState: '',
    };
    this.pauseBtn = button(this, 440, by, 180, fh, {
      label: '暂停', fontSize: 28, onClick: () => this.togglePause(),
    }).setDepth(102);
    this.speedBtn = button(this, 620, by, 140, fh, {
      label: '×1', sub: '速度', fontSize: 30, onClick: () => this.toggleSpeed(),
    }).setDepth(102);

    this.banner = text(this, W / 2, HUD_BOTTOM - 28, '', {
      fontSize: '22px', fontStyle: 'bold', color: '#fff3d6', backgroundColor: '#8b3a1acc', padding: { x: 14, y: 8 },
    }).setOrigin(0.5).setDepth(110).setVisible(false);
    this.pauseText = text(this, W / 2, H / 2, '暂停中', {
      fontSize: '56px', fontStyle: 'bold', color: '#fff3d6', stroke: '#1a120b', strokeThickness: 8,
    }).setOrigin(0.5).setDepth(150).setVisible(false);
  }

  togglePause() {
    if (this.ended || this.modal) return;
    this.paused = !this.paused;
    this.pauseBtn.label.setText(this.paused ? '继续' : '暂停');
    this.pauseText.setVisible(this.paused);
    if (this.paused) { this.cancelDrag(); this.setSkillMode(null); }
  }

  toggleSpeed() {
    this.speed = this.speed === 1 ? 2 : 1;
    this.speedBtn.label.setText(`×${this.speed}`);
  }

  refreshHud() {
    const w = this.world;
    const me = w.faction(w.player);
    this.goldText.setText(`${this.theme.gold} ${Math.floor(me.gold)}`);
    this.clockText.setText(`用时 ${fmtTime(w.time)}`);
    const goal = `已灭 ${this.deadCount()}/${this.enemyCount()} 国 · 天下 ${this.sharePct()}%`;
    if (goal !== this.goalText.text) this.goalText.setText(goal);

    const counts = w.shares();
    const key = [...counts.entries()].map(([k, v]) => `${k}:${v}`).join(',');
    if (key !== this.shareKey) {
      this.shareKey = key;
      const g = this.shareG;
      g.clear();
      const x0 = 20;
      const bw = W - 40;
      const total = w.cities.length;
      let x = x0;
      const order = [...this.level.factions.map((f) => f.id), NEUTRAL];
      for (const id of order) {
        const n = counts.get(id) || 0;
        if (!n) continue;
        const sw = (bw * n) / total;
        g.fillStyle(this.colorOf(id), 1).fillRect(x, 84, sw, 20);
        x += sw;
      }
      g.lineStyle(2, 0xe0c58a, 0.9).strokeRect(x0, 84, bw, 20);
    }

    for (const chip of this.chips) {
      const f = w.faction(chip.f.id);
      const n = counts.get(f.id) || 0;
      let s = `${f.short} ${n}`;
      if (!f.alive) s = `${f.short} 灭`;
      if (s !== chip.last) {
        chip.last = s;
        chip.label.setText(s);
        chip.dot.setAlpha(f.alive ? 1 : 0.3);
        chip.label.setAlpha(f.alive ? 1 : 0.45);
      }
    }

    for (const [kind, b] of Object.entries(this.skillButtons)) {
      const cd = w.cooldownLeft(w.player, kind);
      const s = SKILLS[kind];
      const afford = me.gold >= s.cost;
      const state = cd > 0 ? `cd${Math.ceil(cd)}:${Math.round((cd / s.cooldown) * 40)}` : afford ? 'ready' : 'poor';
      if (state === b.lastState) continue;
      b.lastState = state;
      b.cdG.clear();
      b.cdText.setText('');
      const bw = b.w;
      const bh = b.h;
      if (cd > 0) {
        const k = cd / s.cooldown;
        b.cdG.fillStyle(0x000000, 0.55).fillRoundedRect(b.x - bw / 2, b.y - bh / 2, bw, bh * k, 14);
        b.cdText.setText(String(Math.ceil(cd)));
      } else if (!afford) {
        b.cdG.fillStyle(0x000000, 0.35).fillRoundedRect(b.x - bw / 2, b.y - bh / 2, bw, bh, 14);
      }
    }
    this.refreshPanelButton();
  }

  // ---------- 事件表现 ----------

  handleEvents() {
    const w = this.world;
    if (!w.events.length) return;
    const evs = w.events;
    w.events = [];
    let repaint = false;
    const kills = []; // 本帧被玩家灭掉的国
    for (const e of evs) {
      switch (e.type) {
        case 'capture': repaint = true; this.fxCapture(e); break;
        case 'fall':
          repaint = true;
          this.fxFall(e);
          if (e.by === w.player) kills.push(e.faction);
          break;
        case 'clash': this.fxBurst(e.x, e.y, 0xffffff, 16); break;
        case 'fire': this.fxFire(e); break;
        case 'repelled': {
          const c = w.cities[e.city];
          this.fxBurst(c.x, c.y, 0xffffff, c.radius + 4);
          break;
        }
        case 'upgrade': {
          const c = w.cities[e.city];
          this.fxRing(c.x, c.y, 0xffd54a);
          if (e.owner === w.player) this.floatText(c.x, c.y - 52, `Lv${e.level}`, '#ffd54a');
          break;
        }
        case 'end': this.onEnd(e.result); break;
        default: break;
      }
    }
    if (repaint) this.painter.paint();
    if (kills.length && !w.result && this.mode === 'unify') this.onKingdomFallen(kills);
  }

  // 主线里玩家每灭一国：自动存档，弹出战报，暂停等玩家点继续
  onKingdomFallen(ids) {
    const w = this.world;
    saveCampaign(w.player, w.snapshot(), ids[ids.length - 1]);
    this.cancelDrag();
    this.closePanel();
    this.setSkillMode(null);
    this.paused = true;
    const names = ids.map((id) => w.faction(id).short).join('、');
    this.modal = this.showModal({
      title: `灭${names}！`,
      win: true,
      lines: [`已灭 ${this.deadCount()}/${this.enemyCount()} 国 · 天下 ${this.sharePct()}%`, '进度已自动存档'],
      buttons: [
        ['继续征战', () => { this.modal.destroy(); this.modal = null; this.paused = false; }],
        ['返回主菜单', () => this.scene.start('Menu')],
      ],
    });
  }

  fxCapture(e) {
    const w = this.world;
    const c = w.cities[e.city];
    const v = this.cityViews[e.city];
    this.fxRing(c.x, c.y, this.colorOf(e.to));
    this.tweens.add({ targets: v.cont, scale: { from: 1.3, to: 1 }, duration: 280, ease: 'Back.Out' });
    if (e.to === w.player) {
      this.floatText(c.x, c.y - 52, `+${e.bounty}${this.theme.gold}`, '#ffd54a');
      this.advanceHint('capture');
    } else if (e.from === w.player) {
      this.floatText(c.x, c.y - 52, '失守', '#ff8a80');
    }
  }

  fxFall(e) {
    const w = this.world;
    const f = w.faction(e.faction);
    if (e.faction !== w.player && !(e.by === w.player && this.mode === 'unify')) {
      this.toast(e.by === w.player ? `灭${f.short}！` : `${this.nameOf(e.by)}灭${f.short}`, 2200, true);
    }
    this.cameras.main.shake(240, 0.006);
  }

  fxFire(e) {
    const c = this.world.cities[e.city];
    const cols = [0xff6a00, 0xffb300, 0xff3d00];
    for (let i = 0; i < 8; i++) {
      const f = this.add.circle(c.x + rand(-22, 22), c.y + rand(-16, 16), rand(8, 15), cols[i % 3], 0.9).setDepth(31);
      this.tweens.add({
        targets: f, y: f.y - 46, alpha: 0, scale: 0.4, duration: 600 + i * 50, onComplete: () => f.destroy(),
      });
    }
    this.floatText(c.x, c.y - 52, `-${e.lost}`, '#ffab40');
  }

  fxRing(x, y, color) {
    const r = this.add.circle(x, y, 30).setStrokeStyle(6, color, 1).setDepth(30);
    this.tweens.add({ targets: r, scale: 2.2, alpha: 0, duration: 520, ease: 'Cubic.Out', onComplete: () => r.destroy() });
  }

  fxBurst(x, y, color, size) {
    const b = this.add.circle(x, y, size, color, 0.8).setDepth(31);
    this.tweens.add({ targets: b, scale: 1.8, alpha: 0, duration: 260, onComplete: () => b.destroy() });
  }

  floatText(x, y, s, color) {
    const t = text(this, x, y, s, {
      fontSize: '24px', fontStyle: 'bold', color, stroke: '#1a120b', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(60);
    this.tweens.add({ targets: t, y: y - 40, alpha: 0, duration: 1100, ease: 'Cubic.Out', onComplete: () => t.destroy() });
  }

  toast(s, ms = 1600, big = false) {
    if (this.toastObj) this.toastObj.destroy();
    const t = text(this, W / 2, HUD_TOP + 56, s, {
      fontSize: big ? '44px' : '24px',
      fontStyle: 'bold',
      color: big ? '#ffe082' : '#fff3d6',
      stroke: '#1a120b',
      strokeThickness: big ? 8 : 4,
      align: 'center',
      backgroundColor: big ? undefined : '#1f160fdd',
      padding: { x: 16, y: 8 },
    }).setOrigin(0.5).setDepth(120);
    this.toastObj = t;
    this.tweens.add({
      targets: t, alpha: 0, delay: ms, duration: 400,
      onComplete: () => { t.destroy(); if (this.toastObj === t) this.toastObj = null; },
    });
  }

  // ---------- 新手提示（教学关；主线开局一条规则提示） ----------

  startHints() {
    this.hints = this.resumed ? [] : (this.level.hints || []); // 读档时不再重复开局提示
    this.hintIdx = -1;
    this.hintObjs = [];
    this.hintWait = null;
    this.pendingTap = null;
    this.nextHint();
  }

  clearHint() {
    for (const o of this.hintObjs) { this.tweens.killTweensOf(o); o.destroy(); }
    this.hintObjs = [];
  }

  nextHint() {
    this.clearHint();
    this.hintIdx++;
    const h = this.hints[this.hintIdx];
    if (!h || this.ended) return;
    const w = this.world;
    if (h.kind === 'drag') {
      const a = w.city(h.from);
      const b = w.city(h.to);
      const g = this.add.graphics().setDepth(50);
      this.drawArrow(g, [[a.x, a.y], [b.x, b.y]], 0xfff3b0, a.radius + 4, b.radius + 6);
      g.setAlpha(0.75);
      const hand = text(this, a.x, a.y, '👆', { fontSize: '44px' }).setOrigin(0.3, 0).setDepth(51);
      this.tweens.add({ targets: hand, x: b.x, y: b.y, duration: 1200, repeat: -1, repeatDelay: 300, ease: 'Sine.InOut' });
      const label = this.hintLabel((a.x + b.x) / 2, Math.min(a.y, b.y) - 70, h.text);
      this.hintObjs.push(g, hand, label);
      this.hintWait = 'send';
    } else if (h.kind === 'tap') {
      // 等金币够升级再提示
      this.pendingTap = h;
      this.hintWait = null;
    } else if (h.kind === 'toast') {
      this.toast(h.text, 3200);
      this.time.delayedCall(3600, () => this.nextHint());
    }
  }

  tickHints() {
    const h = this.pendingTap;
    if (!h) return;
    const w = this.world;
    const c = w.city(h.city);
    if (c.owner !== w.player) { this.pendingTap = null; this.nextHint(); return; }
    if (w.faction(w.player).gold < (w.upgradeCost(c) ?? 0)) return;
    this.pendingTap = null;
    const ring = this.add.circle(c.x, c.y, c.radius + 14).setStrokeStyle(5, 0xfff3b0, 1).setDepth(50);
    this.tweens.add({ targets: ring, scale: 1.25, alpha: 0.2, duration: 700, yoyo: true, repeat: -1 });
    const label = this.hintLabel(c.x, c.y + c.radius + 60, h.text);
    this.hintObjs.push(ring, label);
    this.hintWait = 'tap';
    this.time.delayedCall(10000, () => this.advanceHint('tap'));
  }

  hintLabel(x, y, s) {
    return text(this, Phaser.Math.Clamp(x, 170, W - 170), y, s, {
      fontSize: '22px', fontStyle: 'bold', color: '#2b1d10', backgroundColor: '#fff3b0', padding: { x: 12, y: 8 },
    }).setOrigin(0.5).setDepth(52);
  }

  advanceHint(kind) {
    if (this.hintWait !== kind) return;
    this.hintWait = null;
    this.time.delayedCall(kind === 'send' ? 1500 : 400, () => this.nextHint());
  }

  // ---------- 结算 ----------

  onEnd(result) {
    if (this.ended) return;
    this.ended = true;
    this.cancelDrag();
    this.closePanel();
    this.setSkillMode(null);
    this.clearHint();
    this.pendingTap = null;
    if (result === 'win') {
      markCleared(this.mode === 'unify' ? `unify:${this.world.player}` : 'tutorial');
      if (this.mode === 'unify') clearCampaign(); // 一统后主线存档作废，菜单不再显示“继续”
    }
    this.time.delayedCall(900, () => this.showResult(result));
  }

  // 通用弹窗：标题 + 几行说明 + 一列按钮。返回 { destroy }
  showModal({ title, win, lines, buttons }) {
    const ph = 300 + buttons.length * 76;
    const pw = 560;
    const top = (H - ph) / 2;
    const objs = [];
    objs.push(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setDepth(200).setInteractive());
    const g = this.add.graphics().setDepth(201);
    g.fillStyle(0xefe2c2, 1).fillRoundedRect((W - pw) / 2, top, pw, ph, 22);
    g.lineStyle(6, win ? 0xb8860b : 0x8b1a1a, 1).strokeRoundedRect((W - pw) / 2, top, pw, ph, 22);
    objs.push(g);
    objs.push(text(this, W / 2, top + 76, title, {
      fontSize: '64px', fontStyle: 'bold', color: win ? '#8b5a00' : '#8b1a1a',
    }).setOrigin(0.5).setDepth(202));
    objs.push(text(this, W / 2, top + 190, lines.join('\n'), {
      fontSize: '26px', color: '#3b2a1a', align: 'center', lineSpacing: 10,
    }).setOrigin(0.5).setDepth(202));
    buttons.forEach(([label, fn], i) => {
      objs.push(button(this, W / 2, top + 300 + i * 76, 320, 62, { label, fontSize: 26, onClick: fn }).setDepth(203));
    });
    return { destroy: () => objs.forEach((o) => o.destroy()) };
  }

  showResult(result) {
    if (this.resultShown) return;
    this.resultShown = true;
    this.modal?.destroy();
    this.modal = null;
    const w = this.world;
    const win = result === 'win';
    const lines = [
      `用时 ${fmtTime(w.time)}`,
      `攻占 ${w.stats.captured} 城 · 失守 ${w.stats.lost} 城`,
      `已灭 ${this.deadCount()}/${this.enemyCount()} 国`,
    ];
    const btns = [];
    if (this.mode === 'unify') {
      const me = w.player;
      if (win) {
        btns.push(['换一国再来', () => this.scene.start('Pick')]);
      } else {
        const save = loadCampaign();
        if (save && save.player === me && save.fallen) {
          btns.push([`读档：回到灭${w.faction(save.fallen).short}之后`, () => this.scene.restart({ mode: 'unify', player: me, resume: true })]);
        } else {
          btns.push(['从头再来', () => this.scene.restart({ mode: 'unify', player: me })]);
        }
        btns.push(['重新选国', () => this.scene.start('Pick')]);
      }
    } else {
      if (win) btns.push(['开始一统天下', () => this.scene.start('Pick')]);
      btns.push(['再来一局', () => this.scene.restart({ mode: 'tutorial' })]);
    }
    btns.push(['返回主菜单', () => this.scene.start('Menu')]);
    const title = !win ? this.theme.lose : this.mode === 'tutorial' ? '教学完成' : this.theme.win;
    this.showModal({ title, win, lines, buttons: btns });
  }
}
