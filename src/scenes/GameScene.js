import { stickerFace, stickerFrame, stickerAction } from '../ui/stickerBattle.js';
import Phaser from 'phaser';
import { W, H, NEUTRAL, HUD_TOP, HUD_BOTTOM, CITY_TYPES, SKILLS, SEND_RATIO, COINS, ADS } from '../config.js';
import { buildStageLevel, stageById } from '../data/levels.js';
import { THEMES } from '../data/themes.js';
import { exclusiveFlagOf, skinDef } from '../data/cosmetics.js';
import { World } from '../game/World.js';
import { AIController, aiParams } from '../game/AI.js';
import { MapPainter } from '../game/MapPainter.js';
import {
  markCleared, loadCleared, unifiedCount, recordBestTime,
  loadCampaign, saveCampaign, clearCampaign, loadProfile, updateProfile, addCoins,
} from '../save.js';
import { Platform } from '../platform.js';
import { text, button, fitCamera, computeDesignRect, showModal, attachUnlockCorner } from '../ui/widgets.js';
import { drawSkin, drawFlag, flagView } from '../ui/cosmetics.js';
import { rewardedAvailable, showRewarded, maybeInterstitial } from '../ui/ads.js';

const PLAYER_RING = 0xffd54a;
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const rand = (a, b) => a + Math.random() * (b - a);

export class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }

  // data: { stageId: 'stage1'..'stage4', player, resume, bonus }（也兼容旧版 { mode: 'unify'|'tutorial' }）
  init(data) {
    if (data?.stageId) {
      this.stageId = data.stageId;
    } else if (data?.mode === 'unify') {
      this.stageId = 'stage4';
    } else {
      this.stageId = 'stage1';
    }
    this.playerId = data?.player || (this.stageId === 'stage4' ? 'qin' : 'zhao');
    this.resume = !!data?.resume;
    this.bonus = data?.bonus || 0;
  }

  // ---------- 双相机辅助（大地图时世界相机与 HUD 相机分离） ----------

  toHud(items) {
    if (!this.hudCam) return items;
    const list = Array.isArray(items) ? items : [items];
    for (const it of list) {
      if (!it) continue;
      if (it.container && it.zone) {
        this.cameras.main.ignore(it.container);
        this.cameras.main.ignore(it.zone);
      } else {
        this.cameras.main.ignore(it);
      }
    }
    return items;
  }

  toWorld(items) {
    if (!this.hudCam) return items;
    const list = Array.isArray(items) ? items : [items];
    for (const it of list) {
      if (!it) continue;
      if (it.container && it.zone) {
        this.hudCam.ignore(it.container);
        this.hudCam.ignore(it.zone);
      } else {
        this.hudCam.ignore(it);
      }
    }
    return items;
  }

  hudPoint(pointer) {
    const cam = this.hudCam || this.cameras.main;
    return cam.getWorldPoint(pointer.x, pointer.y);
  }

  worldPoint(pointer) {
    return this.cameras.main.getWorldPoint(pointer.x, pointer.y);
  }

  worldToHud(wx, wy) {
    if (!this.hudCam) return { x: wx, y: wy };
    const cam = this.cameras.main;
    const vw = cam.worldView;
    return {
      x: ((wx - vw.x) / vw.width) * W,
      y: HUD_TOP + ((wy - vw.y) / vw.height) * (HUD_BOTTOM - HUD_TOP),
    };
  }

  create() {
    this.stageMeta = stageById(this.stageId);
    const previous = this.resume ? loadCampaign() : null;
    const legacy = previous?.stageId === 'stage4' && previous.player === this.playerId && !previous.snap?.factions?.lu;
    const originalAtlas = previous?.stageId === 'stage4' && previous.player === this.playerId && previous.snap?.cities?.length === 36;
    this.level = buildStageLevel(this.stageId, this.playerId, legacy, originalAtlas);
    this.features = this.level.features || { upgrade: true, fire: true, save: true, ads: true };
    this.scrollable = !!this.level.scrollable;
    this.mapW = this.level.mapSize?.w || W;
    this.mapH = this.level.mapSize?.h || H;
    this.theme = THEMES[this.level.theme];
    if (this.level.land.coast) this.theme = { ...this.theme, panel: 0x373654, accent: '#fff4ce' };
    if (this.level.land.coast) {
      const colors = { qi: 0x25b686, wei: 0x8959cb, han: 0xe7a924, zhao: 0xfa822b, qin: 0x4664ab };
      this.level = { ...this.level, factions: this.level.factions.map(f => ({ ...f, color: colors[f.id] ?? f.color })) };
    }
    this.world = new World(this.level);

    this.setupCameras();

    this.resumed = false;
    this.stageCoins = 0; // 本局已得刀币（灭国 + 通关）
    this.firstClearCoins = 0;
    this.lastFallen = null;
    this.lastSavedTime = 0;
    const profile = loadProfile();
    this.skin = profile.skin;
    this.flag = profile.flag;
    this.vibrateOn = profile.vibrate;

    if (this.stageId === 'stage1') updateProfile((p) => { p.tutorialSeen = true; });
    if (this.stageId === 'stage4') updateProfile((p) => { p.lastKingdom = this.playerId; });

    if (this.features.save) {
      const save = loadCampaign();
      if (this.resume && save && save.stageId === this.stageId && save.player === this.playerId && this.world.restore(save.snap)) {
        this.resumed = true;
        this.stageCoins = save.coins || 0;
        this.lastFallen = save.fallen || null;
        this.lastSavedTime = this.world.time;
      } else {
        if (this.bonus) {
          const cap = this.world.capitalOf(this.playerId);
          if (cap) cap.troops += this.bonus;
        }
        saveCampaign(this.playerId, this.world.snapshot(), null, 0, this.stageId);
      }
      this.bindAutoSave();
    } else if (this.bonus) {
      const cap = this.world.capitalOf(this.playerId);
      if (cap) cap.troops += this.bonus;
    }

    // 每灭一国重置：③ 急用火攻、① 援军复活各一次
    this.fireAdUsed = false;
    this.freeFire = false;
    this.reviveUsed = false;
    this.doubled = false;
    this.unlocks = [];
    this.leaving = false;
    this.countedGame = false;
    this.ais = this.level.factions
      .filter((f) => f.id !== this.level.player)
      .map((f) => new AIController(this.world, f.id, aiParams(f.ai)));

    this.speed = 1;
    this.paused = false;
    this.adBusy = false;
    this.modal = null;
    this.skillMode = null;
    this.drag = null;
    this.pan = null;
    this.pinch = null;
    this.panel = null;
    this.ended = false;
    this.resultShown = false;
    this.validTargets = new Set();
    this.toastObj = null;
    this.lastPointer = null;

    this.painter = new MapPainter(this, this.level, this.world, this.theme);
    this.toWorld(this.painter.sprite);
    this.painter.paint();
    this.roadGraphics = null;
    this.drawRoads();
    this.armyG = this.toWorld(this.add.graphics().setDepth(15));
    this.armyLabels = [];
    this.cityViews = this.world.cities.map((c) => this.makeCityView(c));
    this.overlayG = this.toWorld(this.add.graphics().setDepth(35));
    this.dragG = this.toWorld(this.add.graphics().setDepth(40));
    this.dragLabel = this.toWorld(text(this, 0, 0, '', {
      fontSize: '24px', fontStyle: 'bold', color: '#fff3b0', stroke: '#1a120b', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(41).setVisible(false));

    this.buildHud();
    if (this.scrollable) this.buildMapAlert();
    this.setupInput();
    this.centerOnCapital();
    this.startHints();
    if (this.resumed) this.toast(`已读档 · 已灭 ${this.deadCount()}/${this.enemyCount()} 国`, 2200);
    if (this.scrollable && !profile.bigMapGuideSeen) this.openBigMapGuide();
    (this.hudCam || this.cameras.main).fadeIn(220, 0, 0, 0);
    window.__lieguo = { scene: this, world: this.world };
  }

  setupCameras() {
    this.baseZoom = 1;
    this.mapZoom = 1;
    this.minMapZoom = 1;
    this.maxMapZoom = 1;
    if (!this.scrollable) {
      this.hudCam = null;
      fitCamera(this);
      return;
    }
    this.hudCam = this.cameras.add(0, 0, W, H, false, 'hud');
    this.minMapZoom = Math.min(W / this.mapW, (HUD_BOTTOM - HUD_TOP) / this.mapH);
    this.maxMapZoom = 1.25;
    this.mapZoom = 1;

    const apply = () => {
      const r = computeDesignRect(this);
      this.baseZoom = r.zoom;
      this.hudCam.setViewport(r.vx, r.vy, r.vw, r.vh);
      this.hudCam.setZoom(r.zoom);
      this.hudCam.centerOn(W / 2, H / 2);

      const cam = this.cameras.main;
      const my = r.vy + Math.round(HUD_TOP * r.zoom);
      const mh = Math.round((HUD_BOTTOM - HUD_TOP) * r.zoom);
      cam.setViewport(r.vx, my, r.vw, mh);
      cam.setBounds(0, 0, this.mapW, this.mapH);
      cam.setZoom(this.baseZoom * this.mapZoom);
    };
    apply();
    this.scale.on('resize', apply);
    this.events.once('shutdown', () => this.scale.off('resize', apply));
  }

  setMapZoom(nextZoom, focusWorld = null) {
    if (!this.scrollable) return;
    const cam = this.cameras.main;
    const z = Phaser.Math.Clamp(nextZoom, this.minMapZoom, this.maxMapZoom);
    const cx = focusWorld ? focusWorld.x : cam.worldView.centerX;
    const cy = focusWorld ? focusWorld.y : cam.worldView.centerY;
    const wasOverview = this.isOverview();
    this.mapZoom = z;
    if (this.level.land.coast) {
      const overview = this.isOverview();
      if (overview !== wasOverview) {
        this.cancelDrag();
        this.pan = null;
        this.closePanel();
        if (this.skillMode) this.setSkillMode(null);
        this.painter.overview = overview;
        this.painter.paint();
        this.roadGraphics.setVisible(!overview);
      }
      if (!overview) this.drawRoads();
    }
    cam.setZoom(this.baseZoom * z);
    cam.centerOn(cx, cy);
  }

  centerOnCapital() {
    if (!this.scrollable) return;
    const cap = this.world.capitalOf(this.world.player)
      || this.world.citiesOf(this.world.player)[0]
      || this.world.cities[0];
    if (!cap) return;
    this.setMapZoom(this.battleZoom(), cap);
  }

  battleZoom() {
    return this.level.land.coast ? Math.min(this.maxMapZoom, this.minMapZoom * 2.75) : 1;
  }

  isOverview() {
    if (!this.scrollable) return false;
    return this.level.land.coast
      ? this.mapZoom <= this.minMapZoom * 1.2
      : this.mapZoom <= this.minMapZoom + 0.03;
  }

  update(time, delta) {
    const dt = Math.min(delta, 60) / 1000;
    if (!this.paused && !this.world.result) {
      const steps = this.speed;
      for (let i = 0; i < steps; i++) {
        this.world.update(dt);
        for (const ai of this.ais) ai.update(dt);
      }
      if (this.features.save && this.world.time - this.lastSavedTime >= 10) {
        this.saveLocalProgress();
      }
    }
    this.handleEdgeScroll(dt);
    this.handleEvents();
    this.refreshCities(time);
    this.drawArmies(time);
    this.refreshHud();
    if (this.scrollable) {
      this.refreshEdgeAlert(time);
    }
    this.tickHints();
    if (this.drag) this.renderDrag();
  }

  handleEdgeScroll(dt) {
    if (!this.scrollable || !this.drag?.moved || !this.lastPointer) return;
    const hp = this.hudPoint(this.lastPointer);
    const edge = 76;
    const speed = 520 / Math.max(0.5, this.mapZoom);
    let vx = 0;
    let vy = 0;
    if (hp.x < edge) vx = -1;
    else if (hp.x > W - edge) vx = 1;
    if (hp.y < HUD_TOP + edge) vy = -1;
    else if (hp.y > HUD_BOTTOM - edge) vy = 1;
    if (!vx && !vy) return;
    const cam = this.cameras.main;
    cam.scrollX += vx * speed * dt;
    cam.scrollY += vy * speed * dt;
    const wp = this.worldPoint(this.lastPointer);
    this.drag.px = wp.x;
    this.drag.py = wp.y;
  }

  // ---------- 小工具 ----------

  colorOf(owner) { return owner === NEUTRAL ? this.theme.neutral : this.world.faction(owner).color; }
  nameOf(owner) { return owner === NEUTRAL ? '中立' : this.world.faction(owner).short; }

  cityAt(x, y, extra = 16) {
    let best = null;
    let bd = Infinity;
    for (const c of this.world.cities) {
      const d = Math.hypot(c.x - x, c.y - y);
      const radius = this.level.land.coast ? Math.max(c.radius, 24 / this.mapZoom) : c.radius;
      if (d < radius + extra && d < bd) { best = c; bd = d; }
    }
    return best;
  }

  sendCount(c) { return Math.floor(c.troops * SEND_RATIO); }
  enemyCount() { return this.level.factions.length - 1; }
  deadCount() { return this.level.factions.filter((f) => f.id !== this.world.player && !this.world.faction(f.id).alive).length; }
  sharePct() { return Math.round((this.world.citiesOf(this.world.player).length / this.world.cities.length) * 100); }

  // ---------- 地图与城池 ----------

  drawRoads() {
    const g = this.roadGraphics ??= this.toWorld(this.add.graphics().setDepth(5));
    g.clear();
    const roadScale = 1 / Math.min(1, this.mapZoom);
    for (const e of this.world.edges) {
      const A = this.world.cities[e.a];
      const B = this.world.cities[e.b];
      if (this.level.land.coast && !e.sea) {
        const points = Array.from({ length: 17 }, (_, i) => this.world.roadPoint(e, i / 16));
        g.lineStyle(5 * roadScale, 0x526079, 0.26).strokePoints(points);
        g.lineStyle(3 * roadScale, 0xfff6d7, 0.68).strokePoints(points);
      } else if (e.sea) {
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
    const cont = this.toWorld(this.add.container(c.x, c.y).setDepth(20));
    const v = { c, cont, flagObj: null, owner: null, effType: null, shown: -1, level: -1 };
    this.populateCityView(v);
    return v;
  }

  populateCityView(v) {
    const c = v.c;
    const effType = this.world.effectiveType(c);
    const r = c.radius;
    v.cont.removeAll(true);
    v.flagObj = null;
    v.effType = effType;
    v.owner = null;
    v.shown = -1;
    v.level = -1;

    const shadow = this.add.ellipse(0, r * 0.8, r * 2.1, r * 0.75, 0x000000, 0.25);
    const warn = this.add.circle(0, 0, r + 10).setStrokeStyle(4, 0xff3b30, 1).setVisible(false);
    const skinned = this.skin !== 'plain';
    const ring = this.add.circle(0, 0, r + (skinned ? 10 : 5)).setStrokeStyle(skinned ? 3 : 4, PLAYER_RING, 1);
    const body = this.add.circle(0, 0, r, this.colorOf(c.owner)).setStrokeStyle(3, 0xffffff, 0.95);
    const skinG = this.add.graphics();
    const gloss = this.add.ellipse(-r * 0.3, -r * 0.42, r * 0.9, r * 0.5, 0xffffff, 0.22);
    const pips = this.add.graphics();
    const num = text(this, 0, -2, '', {
      fontSize: r > 30 ? '28px' : '24px', fontStyle: 'bold', stroke: '#1a120b', strokeThickness: 5,
    }).setOrigin(0.5);
    const name = text(this, 0, r + 15, c.name, {
      fontSize: '19px', fontStyle: 'bold', color: '#2b1d10', stroke: '#f4ead2', strokeThickness: 5,
    }).setOrigin(0.5);
    if (this.level.land.coast) {
      const capital = effType === 'capital';
      const size = capital ? 28 : 19;
      shadow.setPosition(2, size * 0.84).setDisplaySize(size * 2, size * 0.7).setAlpha(0.7);
      body.setRadius(size).setStrokeStyle(3, 0x171931);
      ring.setRadius(size + 4).setStrokeStyle(3, 0xffe474);
      warn.setRadius(size + 8);
      gloss.setPosition(-size * 0.36, -size * 0.5).setDisplaySize(size * 0.66, size * 0.28);
      num.setPosition(0, size + 26).setFontSize(capital ? 32 : 25).setStroke('#171931', 6);
      name.setPosition(0, size + 2).setFontSize(capital ? 23 : 19).setColor('#ffffff').setStroke('#171931', 6);
      name.setShadow(1, 2, '#44345688', 2);
    }
    const parts = [shadow, warn, ring, body, skinG, gloss, pips, num, name];
    if (this.level.land.coast) {
      const face = this.add.graphics();
      stickerFace(face, effType === 'capital', body.radius);
      parts.unshift(this.add.circle(0, 0, body.radius + 3, 0xfffdf4));
      parts.push(text(this, body.radius + 8, -8, '↑', {
        fontSize: '26px', fontStyle: 'bold', color: '#87e948', stroke: '#20492a', strokeThickness: 4,
      }).setOrigin(0.5).setVisible(c.wild));
      v.growth = parts[parts.length - 1];
      parts.push(face);
    }
    const badge = this.theme.badges[effType];
    if (badge && !this.level.land.coast) {
      const bx = r * 0.78;
      const by = -r * 0.78;
      parts.push(this.add.circle(bx, by, 13, 0x2b1d10).setStrokeStyle(2, 0xf4ead2, 1));
      parts.push(text(this, bx, by, badge, { fontSize: '15px', fontStyle: 'bold', color: '#f4ead2' }).setOrigin(0.5));
    }
    const flame = text(this, -r * 0.8, -r * 0.85, '🔥', { fontSize: '22px' }).setOrigin(0.5).setVisible(false);
    parts.push(flame);
    v.cont.add(parts);
    Object.assign(v, { body, ring, skinG, warn, pips, num, name, flame });
  }

  refreshCities(time) {
    const w = this.world;
    const me = w.player;
    this.threatenedIds = new Set();
    for (const a of w.armies) {
      if (a.owner !== me && w.isHostile(me, a.owner) && w.cities[a.target].owner === me) this.threatenedIds.add(a.target);
    }
    const pulse = 0.55 + 0.45 * Math.sin(time / 120);
    // 缩小时兵力数字反比例放大，全图视角下依旧清晰可读
    const numScale = this.scrollable ? Math.min(1.8, 1 / Math.max(0.5, this.mapZoom)) : 1;
    const showNames = !this.scrollable || this.mapZoom > this.minMapZoom + 0.08;
    for (const v of this.cityViews) {
      const c = v.c;
      const effType = w.effectiveType(c);
      if (v.effType !== effType) this.populateCityView(v);
      if (v.owner !== c.owner) {
        v.owner = c.owner;
        v.body.setFillStyle(this.colorOf(c.owner), 1);
        v.ring.setVisible(c.owner === me);
        v.skinG.clear();
        if (c.owner === me && (!this.level.land.coast || this.skin !== 'plain')) drawSkin(v.skinG, 0, 0, v.body.radius, this.skin);
        v.flagObj?.destroy();
        v.flagObj = null;
        if (c.owner === me && w.isCapitalOf(c, me)) {
          const r = c.radius;
          v.flagObj = flagView(this, this.level.land.coast ? 21 : -r * 0.55, this.level.land.coast ? 4 : -r * 0.3, 30, this.colorOf(me), this.flag, this.nameOf(me));
          v.cont.addAt(v.flagObj, v.cont.list.length);
        }
      }
      const shown = Math.floor(c.troops);
      if (shown !== v.shown) { v.shown = shown; v.num.setText(String(shown)); }
      if (this.level.land.coast) v.cont.setScale((this.isOverview() ? 0.62 : 0.94) / Math.min(1, this.mapZoom));
      v.num.setScale(this.level.land.coast ? 1 : numScale);
      v.name.setVisible(this.level.land.coast || showNames || w.isCapital(c));
      if (this.level.land.coast) {
        const overview = this.isOverview();
        v.cont.setVisible(!overview || w.isCapital(c));
        v.num.setVisible(!overview);
        v.pips.setVisible(!overview);
        v.flagObj?.setVisible(!overview);
        v.growth.setVisible(c.wild && c.troops < w.capOf(c) && c.burnUntil <= w.time);
        const label = overview ? this.nameOf(c.owner) : c.name;
        if (v.name.text !== label) v.name.setText(label);
        v.name.setScale(overview ? 1.2 : 1);
        const sideLabel = !overview && ['handan', 'qufu', 'zou', 'luoyi', 'xinzheng', 'shangqiu', 'puyang'].includes(c.key);
        const offset = c.key === 'luoyi' || c.key === 'handan' ? -55 : 55;
        v.name.setPosition(sideLabel ? offset : 0, sideLabel ? -14 : v.body.radius + 15);
        v.num.setPosition(sideLabel ? offset : 0, sideLabel ? 15 : v.body.radius + (w.isCapital(c) ? 45 : 40));
      }
      if (v.level !== c.level) { v.level = c.level; this.drawPips(v); }
      const burning = c.burnUntil > w.time;
      v.flame.setVisible(burning);
      if (burning) v.flame.setScale(0.9 + 0.2 * Math.sin(time / 90));
      const warn = this.threatenedIds.has(c.id);
      v.warn.setVisible(warn);
      if (warn) v.warn.setAlpha(pulse);
    }
  }

  drawPips(v) {
    const g = v.pips;
    g.clear();
    const lv = v.c.level;
    if (lv <= 1) return;
    const y = v.body.radius * 0.72;
    for (let i = 0; i < lv; i++) {
      const x = (i - (lv - 1) / 2) * 11;
      g.fillStyle(0xffd54a, 1).fillCircle(x, y, 4);
      g.lineStyle(1.5, 0x1a120b, 1).strokeCircle(x, y, 4);
    }
  }

  drawArmies(time) {
    const g = this.armyG;
    g.clear();
    if (this.level.land.coast && this.isOverview()) {
      for (const label of this.armyLabels) label.setVisible(false);
      return;
    }
    let li = 0;
    const labelScale = this.scrollable ? Math.min(1.5, 1 / Math.max(0.6, this.mapZoom)) : 1;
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
      const mine = a.owner === this.world.player;
      if (this.level.land.coast && mine) {
        this.dashed(g, p.x, p.y, to.x, to.y, 13, 6, 9, 0xffffff, 1);
        this.dashed(g, p.x, p.y, to.x, to.y, 13, 6, 5, col, 1);
      }
      const n = Math.min(this.level.land.coast ? 3 : 7, 1 + Math.floor(Math.sqrt(a.count)));
      for (let i = n - 1; i >= 0; i--) {
        const back = i * (this.level.land.coast ? 19 : 8);
        const side = i === 0 ? 0 : (i % 2 ? 5 : -5);
        const bob = Math.sin(time / 90 + i * 1.7 + a.id) * 1.5;
        const x = p.x - dx * back - dy * side;
        const y = p.y - dy * back + dx * side + bob;
        if (this.level.land.coast) {
          const radius = 8 / Math.sqrt(Math.min(1, this.mapZoom));
          g.fillStyle(col).fillCircle(x, y, radius);
          g.lineStyle(2, 0x65432d).strokeCircle(x, y, radius);
          g.fillStyle(0xfff2d1, 0.85).fillEllipse(x - radius * 0.35, y - radius * 0.5, 4, 2.5);
          if (i === 0) {
            g.fillStyle(0x392d29).fillCircle(x - 2 + dx, y, 1.3).fillCircle(x + 3 + dx, y, 1.3);
            drawFlag(g, x - 3, y - radius, 15, col, mine ? this.flag : 'plain', false);
          }
          continue;
        }
        g.fillStyle(0x000000, 0.25).fillCircle(x + 1.5, y + 3, 6.5);
        g.fillStyle(col, 1).fillCircle(x, y, 6.5);
        g.lineStyle(2, 0xffffff, 0.95).strokeCircle(x, y, 6.5);
        if (i === 0 && mine) drawFlag(g, x, y - 4, 15, col, this.flag, false);
      }
      let label = this.armyLabels[li];
      if (!label) {
        label = this.toWorld(text(this, 0, 0, '', { fontSize: '18px', fontStyle: 'bold', stroke: '#1a120b', strokeThickness: 4 })
          .setOrigin(0.5).setDepth(16));
        this.armyLabels.push(label);
      }
      label.setVisible(true).setScale(labelScale).setPosition(p.x, p.y - (mine ? 36 : 17)).setText(String(a.count));
      li++;
    }
    for (; li < this.armyLabels.length; li++) this.armyLabels[li].setVisible(false);
  }

  // ---------- 大地图告急与引导 ----------

  buildMapAlert() {
    // 屏幕外告急胶囊（点击跳转）
    this.alertCity = null;
    this.alertPill = this.toHud(text(this, W / 2, HUD_TOP + 28, '', {
      fontSize: '21px', fontStyle: 'bold', color: '#ffffff', backgroundColor: '#c0392bee', padding: { x: 14, y: 7 },
    }).setOrigin(0.5).setDepth(114).setVisible(false).setInteractive({ useHandCursor: true }));
    this.alertPill.on('pointerdown', (p, lx, ly, ev) => {
      ev?.stopPropagation?.();
      if (!this.alertCity) return;
      const c = this.alertCity;
      if (this.isOverview()) this.setMapZoom(1, { x: c.x, y: c.y });
      else this.cameras.main.pan(c.x, c.y, 260, 'Cubic.Out');
    });
  }

  refreshEdgeAlert(time) {
    if (!this.alertPill) return;
    const vw = this.cameras.main.worldView;
    let target = null;
    for (const id of this.threatenedIds || []) {
      const c = this.world.cities[id];
      if (!vw.contains(c.x, c.y)) { target = c; break; }
    }
    this.alertCity = target;
    if (!target) {
      this.alertPill.setVisible(false);
      return;
    }
    const dx = target.x - vw.centerX;
    const dy = target.y - vw.centerY;
    let arrow = '▲';
    let px = W / 2;
    let py = HUD_TOP + 30;
    if (Math.abs(dy) >= Math.abs(dx)) {
      arrow = dy < 0 ? '▲' : '▼';
      px = Phaser.Math.Clamp(W / 2 + (dx / vw.width) * W * 0.45, 130, W - 130);
      py = dy < 0 ? HUD_TOP + 30 : HUD_BOTTOM - 36;
    } else {
      arrow = dx < 0 ? '◀' : '▶';
      px = dx < 0 ? 115 : W - 115;
      py = Phaser.Math.Clamp(HUD_TOP + (HUD_BOTTOM - HUD_TOP) / 2 + (dy / vw.height) * 300, HUD_TOP + 60, HUD_BOTTOM - 88);
    }
    this.alertPill.setVisible(true).setPosition(px, py).setText(`${arrow} ${target.name}告急`)
      .setAlpha(0.75 + 0.25 * Math.sin(time / 150));
  }

  openBigMapGuide() {
    updateProfile((p) => { p.bigMapGuideSeen = true; });
    this.paused = true;
    this.modal?.destroy();
    this.modal = showModal(this, {
      title: '新玩法 · 大地图',
      tone: 'gold',
      lines: [
        '这一关的地图比屏幕大，可自由查看战局：',
        '• 按住自己的城拖：出兵（靠近边缘自动卷动）',
        '• 在空地上拖：移动地图',
        '• 双指或滚轮缩放，点总览地图进入战斗',
      ],
      buttons: [
        { label: '知道了', primary: true, onClick: () => { this.modal.destroy(); this.modal = null; this.paused = false; } },
      ],
    });
  }

  // ---------- 输入：拖线出兵 + 空地平移 + 双指缩放 ----------

  setupInput() {
    this.input.on('pointerdown', (p, over) => {
      if (over && over.length) return;
      this.onDown(p);
    });
    this.input.on('pointermove', (p) => this.onMove(p));
    this.input.on('pointerup', (p) => this.onUp(p));
    this.input.on('pointerupoutside', () => { this.cancelDrag(); this.pan = null; this.pinch = null; });
    if (this.scrollable) {
      this.input.on('wheel', (p, over, dx, dy) => {
        if (this.ended || this.paused) return;
        const hp = this.hudPoint(p);
        if (hp.y < HUD_TOP || hp.y > HUD_BOTTOM) return;
        const factor = dy > 0 ? 0.88 : 1.14;
        this.setMapZoom(this.mapZoom * factor, this.worldPoint(p));
      });
    }
  }

  activeDownPointers() {
    const out = [];
    for (const key of ['pointer1', 'pointer2']) {
      const p = this.input[key];
      if (p?.isDown) out.push(p);
    }
    return out;
  }

  onDown(pointer) {
    if (this.ended || this.paused) return;
    this.lastPointer = pointer;
    const hp = this.hudPoint(pointer);
    if (hp.y < HUD_TOP || hp.y > HUD_BOTTOM) return;

    // 双指捏合缩放
    if (this.scrollable) {
      const downs = this.activeDownPointers();
      if (downs.length >= 2) {
        this.cancelDrag();
        this.pan = null;
        this.closePanel();
        const dist = Math.hypot(downs[0].x - downs[1].x, downs[0].y - downs[1].y) || 1;
        this.pinch = { dist, startZoom: this.mapZoom };
        return;
      }
    }

    const inMap = hp.x >= 0 && hp.x <= W;
    const wp = this.worldPoint(pointer);
    // 大地图下命中区紧贴己方城池球（含金色外圈），确保点在城池旁空白陆地上拖动时能顺畅平移地图
    const overview = this.level.land.coast && this.isOverview();
    const hitCity = inMap && !overview ? this.cityAt(wp.x, wp.y, this.scrollable ? 6 : 14) : null;
    const tapCity = inMap && !overview ? (hitCity || this.cityAt(wp.x, wp.y, 12 / Math.max(0.5, this.mapZoom))) : null;
    if (this.skillMode && !this.scrollable) { this.castSkillAt(tapCity); return; }
    if (!this.skillMode) this.closePanel();

    if (!this.skillMode && hitCity && hitCity.owner === this.world.player) {
      this.drag = { id: pointer.id, sources: [hitCity.id], sx: wp.x, sy: wp.y, px: wp.x, py: wp.y, moved: false, hover: null };
      this.computeTargets();
      this.renderDrag();
    } else if (this.scrollable) {
      this.cameras.main.panEffect.reset();
      this.pan = {
        id: pointer.id,
        sx: pointer.x,
        sy: pointer.y,
        lx: pointer.x,
        ly: pointer.y,
        moved: false,
        tapCity,
        tapWorld: wp,
      };
    } else if (tapCity) {
      this.showPanel(tapCity);
    }
  }

  onMove(pointer) {
    this.lastPointer = pointer;
    if (this.pinch && this.scrollable) {
      const downs = this.activeDownPointers();
      if (downs.length < 2) { this.pinch = null; return; }
      const dist = Math.hypot(downs[0].x - downs[1].x, downs[0].y - downs[1].y) || 1;
      this.setMapZoom(this.pinch.startZoom * (dist / this.pinch.dist));
      return;
    }
    if (this.pan && this.scrollable) {
      if (pointer.id !== this.pan.id) return;
      if (!pointer.isDown) { this.pan = null; return; }
      const dx = pointer.x - this.pan.sx;
      const dy = pointer.y - this.pan.sy;
      if (!this.pan.moved && Math.hypot(dx, dy) > 6) this.pan.moved = true;
      if (this.pan.moved) {
        const cam = this.cameras.main;
        const stepX = pointer.x - this.pan.lx;
        const stepY = pointer.y - this.pan.ly;
        this.pan.lx = pointer.x;
        this.pan.ly = pointer.y;
        cam.scrollX = cam.clampX(cam.scrollX - stepX / cam.zoom);
        cam.scrollY = cam.clampY(cam.scrollY - stepY / cam.zoom);
      }
      return;
    }
    const d = this.drag;
    if (!d || pointer.id !== d.id) return;
    if (!pointer.isDown) { this.cancelDrag(); return; }
    const wp = this.worldPoint(pointer);
    d.px = wp.x;
    d.py = wp.y;
    if (!d.moved && Math.hypot(wp.x - d.sx, wp.y - d.sy) > 12 / Math.max(0.5, this.mapZoom)) d.moved = true;
    if (!d.moved) return;
    const c = this.cityAt(wp.x, wp.y, 4 / Math.max(0.5, this.mapZoom));
    if (c && c.owner === this.world.player && !d.sources.includes(c.id)) {
      d.sources.push(c.id);
      this.computeTargets();
      this.tweens.add({ targets: this.cityViews[c.id].cont, scale: { from: 1.15, to: 1 }, duration: 160 });
    }
    d.hover = c && c.id !== d.sources[0] ? c : null;
  }

  onUp(pointer) {
    if (this.pinch) {
      if (this.activeDownPointers().length < 2) this.pinch = null;
      return;
    }
    if (this.pan) {
      if (pointer.id !== this.pan.id) return;
      const pan = this.pan;
      this.pan = null;
      if (!pan.moved) {
        if (this.level.land.coast && this.isOverview()) this.setMapZoom(this.battleZoom(), pan.tapWorld);
        else if (this.skillMode) this.castSkillAt(pan.tapCity);
        else if (pan.tapCity) this.showPanel(pan.tapCity);
        else if (this.isOverview()) this.setMapZoom(1, pan.tapWorld);
      }
      return;
    }
    const d = this.drag;
    if (!d || pointer.id !== d.id) return;
    const wp = this.worldPoint(pointer);
    this.cancelDrag();
    if (!d.moved) {
      this.showPanel(this.world.cities[d.sources[0]]);
      return;
    }
    const target = this.cityAt(wp.x, wp.y, 10 / Math.max(0.5, this.mapZoom));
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

  // ---------- 城池面板（信息 / 升级，画在 HUD 层保证缩放时字号稳定） ----------

  showPanel(c) {
    this.closePanel();
    const w = this.world;
    const effType = w.effectiveType(c);
    const t = CITY_TYPES[effType];
    const own = c.owner === w.player;
    const canUpgrade = own && this.features.upgrade;
    const pw = 380;
    const ph = canUpgrade ? 196 : 150;
    const sp = this.worldToHud(c.x, c.y);
    const px = Phaser.Math.Clamp(sp.x, pw / 2 + 10, W - pw / 2 - 10);
    let py = sp.y - c.radius - 24 - ph / 2;
    if (py - ph / 2 < HUD_TOP + 6) py = sp.y + c.radius + 44 + ph / 2;
    py = Phaser.Math.Clamp(py, HUD_TOP + ph / 2 + 6, HUD_BOTTOM - ph / 2 - 6);

    const cont = this.toHud(this.add.container(px, py).setDepth(130));
    const g = this.add.graphics();
    g.fillStyle(0x1f160f, 0.95).fillRoundedRect(-pw / 2, -ph / 2, pw, ph, 16);
    g.lineStyle(3, 0xe0c58a, 1).strokeRoundedRect(-pw / 2, -ph / 2, pw, ph, 16);
    const title = text(this, -pw / 2 + 18, -ph / 2 + 14, `${c.name} · ${this.theme.typeNames[effType]}  Lv${c.level}`, {
      fontSize: '24px', fontStyle: 'bold', color: '#f3e3b5',
    });
    const lines = [`归属：${c.wild ? '野城' : this.nameOf(c.owner)}    守军系数 ×${t.def}`];
    if (c.wild) lines.push(`自守 · 补兵 ${w.prodOf(c).toFixed(2)}/秒 · 上限 ${w.capOf(c)}`);
    else if (c.owner === NEUTRAL) lines.push(`中立不产兵 · 攻下赏 ${t.bounty}${this.theme.gold}`);
    else lines.push(`产兵 ${w.prodOf(c).toFixed(1)}/秒 · 上限 ${w.capOf(c)} · ${this.theme.gold}+${t.gold}/秒`);
    if (!own) lines.push(`现在约需 ${Math.floor(c.troops * t.def) + 1} 兵攻下`);
    else if (!this.features.upgrade) lines.push('第 2 关解锁「点城升级」');
    const body = text(this, -pw / 2 + 18, -ph / 2 + 54, lines.join('\n'), {
      fontSize: '19px', color: '#e8d6a8', lineSpacing: 6,
    });
    cont.add([g, title, body]);
    this.panel = { cont, btn: null, cost: null };
    if (canUpgrade) {
      const cost = w.upgradeCost(c);
      const btn = this.toHud(button(this, px, py + ph / 2 - 40, 320, 60, {
        label: cost === null ? '已满级' : `升级到 Lv${c.level + 1}`,
        sub: cost === null ? '' : `${cost}${this.theme.gold} · 产兵和上限提升`,
        fontSize: 22,
        onClick: () => this.doUpgrade(c.id),
      }).setDepth(131));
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
    if (this.ended || this.paused || this.adBusy) return;
    if (!this.features.fire) {
      this.toast('「火攻」将在第 3 关解锁');
      return;
    }
    const w = this.world;
    const s = SKILLS[kind];
    const label = this.theme.skills[kind];
    if (this.level.land.coast && this.isOverview()) this.centerOnCapital();
    if (this.skillMode === kind) { this.setSkillMode(null); return; }
    const cd = w.cooldownLeft(w.player, kind);
    if (cd > 0) { this.toast(`${label}冷却中（${Math.ceil(cd)} 秒）`); return; }
    if (this.freeFire || w.faction(w.player).gold >= s.cost) { this.setSkillMode(kind); return; }
    if (this.canAdFire()) { this.adFire(); return; }
    this.toast(`${this.theme.gold}不够：${label}需要 ${s.cost}`);
  }

  // ③ 急用火攻：金不够时看广告换一次免费火攻（每灭一国限一次）
  canAdFire() {
    return this.features.fire && this.features.ads && !this.fireAdUsed && !this.freeFire && rewardedAvailable();
  }

  async adFire() {
    this.cancelDrag();
    this.closePanel();
    this.adBusy = true;
    const wasPaused = this.paused;
    this.paused = true;
    const ok = await showRewarded(this, 'fire');
    this.paused = wasPaused;
    this.adBusy = false;
    if (!this.scene.isActive() || this.ended) return;
    if (!ok) { this.toast('没看完广告，没有奖励'); return; }
    this.freeFire = true;
    this.setSkillMode('fire');
  }

  setSkillMode(kind) {
    this.skillMode = kind;
    this.cancelDrag();
    this.closePanel();
    for (const [k, b] of Object.entries(this.skillButtons)) {
      b.btn.draw(k === kind ? 0x8b3a1a : 0x5a4330, k === kind ? 0xffd54a : 0xe0c58a);
      b.lastState = '';
    }
    if (kind) {
      const free = kind === 'fire' && this.freeFire ? '免费' : '';
      this.banner.setText(`点选要「${free}${this.theme.skills[kind]}」的敌城或中立城（点空白取消）`).setVisible(true);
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
    const free = this.freeFire;
    if (w.castFire(me, c.id, free) && free) {
      this.freeFire = false;
      this.fireAdUsed = true;
    }
  }

  // ---------- HUD ----------

  buildHud() {
    const th = this.theme;
    const g = this.toHud(this.add.graphics().setDepth(100));
    g.fillStyle(th.panel, 0.95).fillRect(0, 0, W, HUD_TOP);
    g.fillStyle(th.panel, 0.95).fillRect(0, HUD_BOTTOM, W, H - HUD_BOTTOM);
    g.lineStyle(3, 0xe0c58a, 0.8).lineBetween(0, HUD_TOP, W, HUD_TOP).lineBetween(0, HUD_BOTTOM, W, HUD_BOTTOM);

    const chapterLabel = this.toHud(text(this, 20, 12, `${this.level.chapter} · ${this.level.title}`, {
      fontSize: '28px', fontStyle: 'bold', color: th.accent,
    }).setDepth(101));
    this.goldText = this.toHud(text(this, W - 20, 12, '', { fontSize: '28px', fontStyle: 'bold', color: '#ffd54a' })
      .setOrigin(1, 0).setDepth(101));
    this.clockText = this.toHud(text(this, 20, 52, '', { fontSize: '18px', color: '#bfae8e' }).setDepth(101));
    this.goalText = this.toHud(text(this, W - 20, 52, '', { fontSize: '18px', color: '#bfae8e' }).setOrigin(1, 0).setDepth(101));
    this.shareG = this.toHud(this.add.graphics().setDepth(101));
    this.shareKey = '';

    const fs = this.level.factions;
    const step = (W - 40) / fs.length;
    this.chips = fs.map((f, i) => {
      const x = 20 + i * step;
      const isMe = f.id === this.level.player;
      const dot = this.toHud(this.add.circle(x + 11, 128, 10, f.color).setStrokeStyle(2, isMe ? PLAYER_RING : 0xffffff).setDepth(101));
      const label = this.toHud(text(this, x + 26, 128, '', {
        fontSize: fs.length > 5 ? '18px' : '20px', fontStyle: isMe ? 'bold' : 'normal', color: '#f4ead2',
      }).setOrigin(0, 0.5).setDepth(101));
      if (fs.length > 12) {
        dot.setX(x + step / 2).setRadius(16);
        label.setX(x + step / 2).setOrigin(0.5).setFontSize(f.name.length > 1 ? 13 : 19)
          .setColor('#ffffff').setStroke('#292442', 3);
      }
      return { f, dot, label, last: '' };
    });

    const by = (HUD_BOTTOM + H) / 2 + 2;
    this.skillButtons = {};
    const fx = 180;
    const fw = 300;
    const fh = 104;
    const fireLocked = !this.features.fire;
    const fireBtn = this.toHud(button(this, fx, by, fw, fh, {
      label: fireLocked ? '🔒 火攻' : th.skills.fire,
      sub: fireLocked ? '第3关解锁' : `${SKILLS.fire.cost}${th.gold} · 烧掉敌城一半兵力`,
      fontSize: 32,
      fill: fireLocked ? 0x352c24 : 0x5a4330,
      stroke: fireLocked ? 0x6b5c4d : 0xe0c58a,
      color: fireLocked ? '#9c8c70' : '#fff3d6',
      onClick: () => this.onSkill('fire'),
    }).setDepth(102));
    this.skillButtons.fire = {
      btn: fireBtn,
      cdG: this.toHud(this.add.graphics().setDepth(104)),
      cdText: this.toHud(text(this, fx, by - 8, '', {
        fontSize: '34px', fontStyle: 'bold', color: '#ffffff', stroke: '#000000', strokeThickness: 5,
      }).setOrigin(0.5).setDepth(105)),
      x: fx, y: by, w: fw, h: fh, lastState: '',
    };
    this.pauseBtn = this.toHud(button(this, 440, by, 180, fh, {
      label: '暂停', fontSize: 28, onClick: () => this.openPause(),
    }).setDepth(102));
    this.speedBtn = this.toHud(button(this, 620, by, 140, fh, {
      label: '×1', sub: '速度', fontSize: 30, onClick: () => this.toggleSpeed(),
    }).setDepth(102));

    if (this.level.land.coast) {
      g.clear();
      stickerFrame(this, g, W, H, HUD_BOTTOM);
      chapterLabel.setText(this.nameOf(this.world.player) + '国').setPosition(113, 30);
      this.clockText.setOrigin(0.5).setPosition(W / 2, 56);
      this.goldText.setOrigin(1, 0.5).setPosition(W - 103, 56);
      for (const t of [chapterLabel, this.clockText, this.goldText]) {
        t.setFontSize(38).setFontStyle('bold').setColor('#fffef5').setStroke('#102439', 6).setShadow(1, 3, '#15233788', 2);
      }
      this.goalText.setVisible(false);
      for (const chip of this.chips) {
        chip.dot.setVisible(false);
        chip.label.setVisible(false);
      }
      stickerAction(fireBtn, 'fire');
      stickerAction(this.pauseBtn, 'pause');
      stickerAction(this.speedBtn, 'speed');
    }
    this.banner = this.toHud(text(this, W / 2, HUD_BOTTOM - 28, '', {
      fontSize: '22px', fontStyle: 'bold', color: '#fff3d6', backgroundColor: '#8b3a1acc', padding: { x: 14, y: 8 },
    }).setOrigin(0.5).setDepth(125).setVisible(false));
    attachUnlockCorner(this, () => this.toast('已解锁全部关卡'));
  }

  // ---------- 本地存档 ----------

  saveLocalProgress(fallen = this.lastFallen) {
    if (!this.features.save || this.ended || this.world.result) return false;
    if (!this.world.faction(this.world.player)?.alive) return false;
    this.lastFallen = fallen;
    this.lastSavedTime = this.world.time;
    saveCampaign(this.world.player, this.world.snapshot(), fallen, this.stageCoins, this.stageId);
    return true;
  }

  bindAutoSave() {
    const onHide = () => {
      if (typeof document !== 'undefined' && document.visibilityState && document.visibilityState !== 'hidden') return;
      this.saveLocalProgress();
    };
    const onPageHide = () => this.saveLocalProgress();
    globalThis.document?.addEventListener?.('visibilitychange', onHide);
    globalThis.window?.addEventListener?.('pagehide', onPageHide);
    this.events.once('shutdown', () => {
      globalThis.document?.removeEventListener?.('visibilitychange', onHide);
      globalThis.window?.removeEventListener?.('pagehide', onPageHide);
    });
  }

  openPause() {
    if (this.ended || this.modal || this.adBusy) return;
    this.paused = true;
    this.cancelDrag();
    this.closePanel();
    this.setSkillMode(null);
    const hasSave = this.features.save;
    const resume = () => { this.modal.destroy(); this.modal = null; this.paused = false; };
    const restart = () => {
      if (!hasSave) { this.scene.restart({ stageId: this.stageId, player: this.playerId }); return; }
      this.modal.destroy();
      this.modal = showModal(this, {
        title: '重新开始？', tone: 'red',
        lines: [`${this.stageMeta.name}从头打起，当前进度会被覆盖。`],
        buttons: [
          { label: '确认重新开始', primary: true, onClick: () => this.scene.restart({ stageId: this.stageId, player: this.playerId }) },
          ['取消', () => { this.modal.destroy(); this.modal = null; this.openPause(); }],
        ],
      });
    };
    const buttons = [{ label: '继续', primary: true, onClick: resume }];
    if (hasSave) {
      buttons.push(['保存当前进度', () => {
        if (this.saveLocalProgress()) this.toast('已保存到本地');
      }]);
      const existing = loadCampaign();
      if (existing && existing.stageId === this.stageId && existing.player === this.playerId) {
        buttons.push(['读取本地存档', () => this.scene.restart({ stageId: this.stageId, player: this.playerId, resume: true })]);
      }
    }
    buttons.push(['重新开始本关', restart]);
    buttons.push(['返回首页', () => {
      if (hasSave) this.saveLocalProgress();
      this.scene.start('Menu');
    }]);
    this.modal = showModal(this, {
      title: '暂停', tone: 'plain',
      lines: hasSave ? ['对局会自动本地存档，也可手动保存；返回首页后可继续'] : [],
      buttons,
    });
  }

  toggleSpeed() {
    this.speed = this.speed === 1 ? 2 : 1;
    this.speedBtn.label.setText(`×${this.speed}`);
  }

  refreshHud() {
    const w = this.world;
    const me = w.faction(w.player);
    if (this.level.land.coast) {
      this.goldText.setText(String(Math.floor(me.gold)));
      this.clockText.setText(fmtTime(w.time));
    } else {
      this.goldText.setText(`${this.theme.gold} ${Math.floor(me.gold)}`);
      this.clockText.setText(`用时 ${fmtTime(w.time)}`);
    }
    const goal = `已灭 ${this.deadCount()}/${this.enemyCount()} 国 · 天下 ${this.sharePct()}%`;
    if (goal !== this.goalText.text) this.goalText.setText(goal);

    const counts = w.shares();
    const key = [...counts.entries()].map(([k, v]) => `${k}:${v}`).join(',');
    if (key !== this.shareKey) {
      this.shareKey = key;
      const g = this.shareG;
      g.clear();
      const x0 = this.level.land.coast ? 34 : 20;
      const bw = W - 2 * x0;
      const barY = this.level.land.coast ? 94 : 84;
      const total = w.cities.length;
      let x = x0;
      const order = [...this.level.factions.map((f) => f.id), NEUTRAL];
      for (const id of order) {
        const n = counts.get(id) || 0;
        if (!n) continue;
        const sw = (bw * n) / total;
        g.fillStyle(this.colorOf(id), 1).fillRect(x, barY, sw, 20);
        x += sw;
      }
      g.lineStyle(2, 0xe0c58a, 0.9).strokeRect(x0, barY, bw, 20);
    }

    for (const chip of this.chips) {
      const f = w.faction(chip.f.id);
      const n = counts.get(f.id) || 0;
      let s = `${f.short} ${n}`;
      if (!f.alive) s = `${f.short} 灭`;
      if (this.chips.length > 12) s = f.short;
      if (s !== chip.last) {
        chip.last = s;
        chip.label.setText(s);
        chip.dot.setAlpha(f.alive ? 1 : 0.3);
        chip.label.setAlpha(f.alive ? 1 : 0.45);
      }
    }

    if (this.features.fire) {
      for (const [kind, b] of Object.entries(this.skillButtons)) {
        const cd = w.cooldownLeft(w.player, kind);
        const s = SKILLS[kind];
        const afford = me.gold >= s.cost || this.freeFire;
        let state = cd > 0 ? `cd${Math.ceil(cd)}:${Math.round((cd / s.cooldown) * 40)}` : afford ? 'ready' : 'poor';
        if (state === 'poor' && this.canAdFire()) state = 'ad';
        if (state === b.lastState) continue;
        b.lastState = state;
        b.cdG.clear();
        b.cdText.setText('');
        const sub = this.freeFire ? '免费一次 · 点它再选目标'
          : state === 'ad' ? `${this.theme.gold}不够 · ▶ 看广告免费一次` : `${s.cost}${this.theme.gold} · 烧掉敌城一半兵力`;
        b.btn.sub.setText(sub);
        if (this.level.land.coast) b.btn.label.setText(this.freeFire ? '免费一次' : state === 'ad' ? '▶ 免费' : `火攻 ${s.cost}`);
        if (this.skillMode !== kind) b.btn.draw(state === 'ad' || this.freeFire ? 0x8b3a1a : 0x5a4330, state === 'ad' || this.freeFire ? 0xffd54a : 0xe0c58a);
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
    const kills = [];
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
        case 'revive':
          repaint = true;
          for (const id of e.cities) this.fxRing(w.cities[id].x, w.cities[id].y, this.colorOf(e.faction));
          break;
        default: break;
      }
    }
    if (repaint) {
      this.painter.paint();
      if (this.features.save && !w.result) this.saveLocalProgress();
    }
    if (kills.length) {
      const gain = COINS.perKill * kills.length;
      addCoins(gain);
      this.stageCoins += gain;
      if (this.features.save && !w.result) {
        this.onKingdomFallen(kills, gain);
      }
    }
  }

  // 第 3、4 关每灭一国：发刀币、自动存档、弹战报
  onKingdomFallen(ids, gain) {
    const w = this.world;
    this.saveLocalProgress(ids[ids.length - 1]);
    this.fireAdUsed = false;
    this.reviveUsed = false;
    this.buzz('medium');
    this.cancelDrag();
    this.closePanel();
    this.setSkillMode(null);
    this.paused = true;
    this.modal?.destroy();
    const names = ids.map((id) => w.faction(id).short).join('、');
    this.modal = showModal(this, {
      title: `灭${names}！`,
      tone: 'gold',
      lines: [`已灭 ${this.deadCount()}/${this.enemyCount()} 国 · 天下 ${this.sharePct()}%`, `刀币 +${gain}`, '进度已自动存档'],
      buttons: [
        { label: '继续征战', primary: true, onClick: () => { this.modal.destroy(); this.modal = null; this.paused = false; } },
        ['返回首页', () => this.scene.start('Menu')],
      ],
    });
  }

  buzz(type = 'light') {
    if (this.vibrateOn) Platform.vibrate(type);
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
    if (e.faction !== w.player && !(e.by === w.player && this.features.save)) {
      this.toast(e.by === w.player ? `灭${f.short}！` : `${this.nameOf(e.by)}灭${f.short}`, 2200, true);
    }
    this.cameras.main.shake(240, 0.006);
  }

  fxFire(e) {
    const c = this.world.cities[e.city];
    const cols = [0xff6a00, 0xffb300, 0xff3d00];
    for (let i = 0; i < 8; i++) {
      const f = this.toWorld(this.add.circle(c.x + rand(-22, 22), c.y + rand(-16, 16), rand(8, 15), cols[i % 3], 0.9).setDepth(31));
      this.tweens.add({
        targets: f, y: f.y - 46, alpha: 0, scale: 0.4, duration: 600 + i * 50, onComplete: () => f.destroy(),
      });
    }
    this.floatText(c.x, c.y - 52, `-${e.lost}`, '#ffab40');
  }

  fxRing(x, y, color) {
    const r = this.toWorld(this.add.circle(x, y, 30).setStrokeStyle(6, color, 1).setDepth(30));
    this.tweens.add({ targets: r, scale: 2.2, alpha: 0, duration: 520, ease: 'Cubic.Out', onComplete: () => r.destroy() });
  }

  fxBurst(x, y, color, size) {
    const b = this.toWorld(this.add.circle(x, y, size, color, 0.8).setDepth(31));
    this.tweens.add({ targets: b, scale: 1.8, alpha: 0, duration: 260, onComplete: () => b.destroy() });
  }

  floatText(x, y, s, color) {
    const t = this.toWorld(text(this, x, y, s, {
      fontSize: '24px', fontStyle: 'bold', color, stroke: '#1a120b', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(60));
    this.tweens.add({ targets: t, y: y - 40, alpha: 0, duration: 1100, ease: 'Cubic.Out', onComplete: () => t.destroy() });
  }

  toast(s, ms = 1600, big = false) {
    if (this.toastObj) this.toastObj.destroy();
    const t = this.toHud(text(this, W / 2, HUD_TOP + 64, s, {
      fontSize: big ? '44px' : '24px',
      fontStyle: 'bold',
      color: big ? '#ffe082' : '#fff3d6',
      stroke: '#1a120b',
      strokeThickness: big ? 8 : 4,
      align: 'center',
      backgroundColor: big ? undefined : '#1f160fdd',
      padding: { x: 16, y: 8 },
    }).setOrigin(0.5).setDepth(140));
    this.toastObj = t;
    this.tweens.add({
      targets: t, alpha: 0, delay: ms, duration: 400,
      onComplete: () => { t.destroy(); if (this.toastObj === t) this.toastObj = null; },
    });
  }

  // ---------- 关卡引导 ----------

  startHints() {
    this.hints = this.resumed ? [] : (this.level.hints || []);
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
      const g = this.toWorld(this.add.graphics().setDepth(50));
      this.drawArrow(g, [[a.x, a.y], [b.x, b.y]], 0xfff3b0, a.radius + 4, b.radius + 6);
      g.setAlpha(0.75);
      const hand = this.toWorld(text(this, a.x, a.y, '👆', { fontSize: '44px' }).setOrigin(0.3, 0).setDepth(51));
      this.tweens.add({ targets: hand, x: b.x, y: b.y, duration: 1200, repeat: -1, repeatDelay: 300, ease: 'Sine.InOut' });
      const label = this.hintLabel((a.x + b.x) / 2, Math.min(a.y, b.y) - 70, h.text);
      this.hintObjs.push(g, hand, label);
      this.hintWait = 'send';
    } else if (h.kind === 'tap') {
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
    const ring = this.toWorld(this.add.circle(c.x, c.y, c.radius + 14).setStrokeStyle(5, 0xfff3b0, 1).setDepth(50));
    this.tweens.add({ targets: ring, scale: 1.25, alpha: 0.2, duration: 700, yoyo: true, repeat: -1 });
    const label = this.hintLabel(c.x, c.y + c.radius + 60, h.text);
    this.hintObjs.push(ring, label);
    this.hintWait = 'tap';
    this.time.delayedCall(10000, () => this.advanceHint('tap'));
  }

  hintLabel(x, y, s) {
    return this.toWorld(text(this, Phaser.Math.Clamp(x, 170, this.mapW - 170), y, s, {
      fontSize: '22px', fontStyle: 'bold', color: '#2b1d10', backgroundColor: '#fff3b0', padding: { x: 12, y: 8 },
    }).setOrigin(0.5).setDepth(52));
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
    this.modal?.destroy();
    this.modal = null;
    this.buzz('heavy');
    if (!this.countedGame) {
      this.countedGame = true;
      updateProfile((p) => { p.games += 1; });
    }
    const me = this.world.player;
    if (result === 'win') {
      recordBestTime(this.stageId, this.world.time);
      if (this.stageId === 'stage4') {
        const first = !loadCleared().has(`unify:${me}`);
        const before = unifiedCount();
        markCleared(`unify:${me}`);
        addCoins(COINS.unify);
        this.stageCoins += COINS.unify;
        if (first) this.unlocks.push(exclusiveFlagOf(me)?.name);
        if (before < 3 && unifiedCount() >= 3) this.unlocks.push(skinDef('tally').name);
        this.unlocks = this.unlocks.filter(Boolean);
        clearCampaign();
      } else {
        const first = !loadCleared().has(this.stageId);
        markCleared(this.stageId);
        if (first) {
          addCoins(COINS.stageFirst);
          this.stageCoins += COINS.stageFirst;
          this.firstClearCoins = COINS.stageFirst;
        }
        if (this.features.save) clearCampaign();
      }
    }
    this.time.delayedCall(900, () => this.showResult(result));
  }

  async leave(go) {
    if (this.leaving) return;
    this.leaving = true;
    if (this.features.ads) await maybeInterstitial(this);
    go();
  }

  async revive() {
    if (this.adBusy || this.reviveUsed) return;
    this.adBusy = true;
    const ok = await showRewarded(this, 'revive');
    this.adBusy = false;
    if (!ok) { this.toast('没看完广告，没有援军'); return; }
    const w = this.world;
    if (!w.revive(w.player, ADS.reviveTroops)) return;
    this.reviveUsed = true;
    this.modal?.destroy();
    this.modal = null;
    this.ended = false;
    this.resultShown = false;
    this.paused = false;
    this.toast('援军赶到！都城收复', 2200, true);
  }

  async doubleCoins() {
    if (this.adBusy || this.doubled) return;
    this.adBusy = true;
    const ok = await showRewarded(this, 'double');
    this.adBusy = false;
    if (!ok) { this.toast('没看完广告，没有奖励'); return; }
    this.doubled = true;
    addCoins(this.stageCoins);
    this.resultShown = false;
    this.showResult('win');
  }

  showResult(result) {
    if (this.resultShown) return;
    this.resultShown = true;
    this.modal?.destroy();
    this.modal = null;
    const w = this.world;
    const me = w.player;
    const win = result === 'win';
    const totalCoins = this.stageCoins * (this.doubled ? 2 : 1);
    const lines = [`用时 ${fmtTime(w.time)} · 攻占 ${w.stats.captured} 城 · 失守 ${w.stats.lost} 城`];
    if (!win) lines.push(`已灭 ${this.deadCount()}/${this.enemyCount()} 国`);
    if (totalCoins > 0) {
      lines.push(`本关刀币 +${totalCoins}${this.firstClearCoins ? '（含首通）' : ''}${this.doubled ? '（已翻倍）' : ''}`);
    }

    const btns = [];
    if (win) {
      if (this.stageId === 'stage4') {
        for (const name of this.unlocks) lines.push(`🔓 新解锁：${name}`);
      } else {
        const nextNum = this.stageMeta.num + 1;
        const nextStage = stageById(`stage${nextNum}`);
        lines.push(`🔓 解锁第${nextNum}关：${nextStage.name}`);
        if (this.stageMeta.nextUnlockDesc) lines.push(this.stageMeta.nextUnlockDesc);
      }

      if (this.features.ads && rewardedAvailable() && !this.doubled && this.stageCoins > 0) {
        btns.push({ label: '看广告：刀币翻倍', ad: true, onClick: () => this.doubleCoins() });
      }
      if (this.stageId === 'stage1' || this.stageId === 'stage2') {
        const nextId = `stage${this.stageMeta.num + 1}`;
        btns.push({ label: `下一关 · ${stageById(nextId).name}`, primary: true, onClick: () => this.leave(() => this.scene.start('Game', { stageId: nextId, player: 'zhao' })) });
      } else if (this.stageId === 'stage3') {
        btns.push({ label: '去选国 · 列国争霸', primary: true, onClick: () => this.leave(() => this.scene.start('Pick', { back: 'Menu' })) });
      } else {
        btns.push({ label: '换一国再来', primary: true, onClick: () => this.leave(() => this.scene.start('Pick', { back: 'Menu' })) });
      }
      if (Platform.supportsShare() && this.stageMeta.num >= 3) {
        const msg = this.stageId === 'stage4'
          ? `我用${this.nameOf(me)}国一统天下，用时 ${fmtTime(w.time)}！你老家是哪国？`
          : `我通关了《列国》第${this.stageMeta.num}关「${this.stageMeta.name}」，用时 ${fmtTime(w.time)}！`;
        btns.push(['分享战报', () => Platform.share(msg)]);
      }
      btns.push(['返回首页', () => this.leave(() => this.scene.start('Menu'))]);
    } else {
      if (this.features.ads && rewardedAvailable() && !this.reviveUsed) {
        btns.push({ label: '看广告：援军复活', ad: true, onClick: () => this.revive() });
      }
      const save = this.features.save ? loadCampaign() : null;
      if (save && save.stageId === this.stageId && save.player === me && (save.fallen || save.snap?.time > 0)) {
        const label = save.fallen && w.faction(save.fallen)
          ? `读档：回到灭${w.faction(save.fallen).short}之后`
          : '读档：回到最近本地存档';
        btns.push([label, () => this.scene.restart({ stageId: this.stageId, player: me, resume: true })]);
      } else {
        btns.push(['重新开始本关', () => this.leave(() => this.scene.restart({ stageId: this.stageId, player: me }))]);
      }
      if (this.stageId === 'stage4') {
        btns.push(['重新选国', () => this.leave(() => this.scene.start('Pick', { back: 'Menu' }))]);
      }
      btns.push(['返回首页', () => this.leave(() => this.scene.start('Menu'))]);
    }

    const title = !win ? this.theme.lose : this.stageId === 'stage4' ? this.theme.win : '过关！';
    this.modal = showModal(this, { title, tone: win ? 'gold' : 'red', lines, buttons: btns });
  }
}
