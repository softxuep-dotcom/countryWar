import { mascot } from "../ui/mascots.js";
import { guideHand, royalFlag, stickerFrame, stickerAction, mapClouds, orderDock, reaction, strengthPlate, victoryRibbon, cityBase } from '../ui/stickerBattle.js';
import Phaser from 'phaser';
import { W, H, NEUTRAL, CITY_TYPES, SKILLS, SEND_RATIO, ASSAULT_RATIO, COINS, ADS } from '../config.js';
import { buildStageLevel, stageById } from '../data/levels.js';
import { THEMES } from '../data/themes.js';
import { exclusiveFlagOf, skinDef } from '../data/cosmetics.js';
import { World } from '../game/World.js';
import { AIController, aiParams } from '../game/AI.js';
import { MapPainter } from '../game/MapPainter.js';
import { placeBridges, landscapeStamp } from '../game/Terrain.js';
import { BattleEffects } from '../game/BattleEffects.js';
import {
  markCleared, loadCleared, unifiedCount, recordBestTime, dailyOrder, recordConquest,
  loadCampaign, saveCampaign, clearCampaign, loadProfile, updateProfile, addCoins,
} from '../save.js';
import { cue, setMusicScene } from '../audio.js';
import { feedbackSwitches } from '../ui/settings.js';
import { showBattleCard } from '../ui/duel.js';
import { duelVerdict } from '../challenge.js';
import { Platform } from '../platform.js';
import { text, button, computeDesignRect, showModal, attachUnlockCorner, creamPanel, notice } from '../ui/widgets.js';
import { drawSkin, drawFlag, flagView } from '../ui/cosmetics.js';
import { rewardedAvailable, showRewarded, maybeInterstitial } from '../ui/ads.js';

const PLAYER_RING = 0xffd54a;
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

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
    this.duel = data?.duel || null;
    this.resume = !this.duel && !!data?.resume;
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
      y: this.hudTop + ((wy - vw.y) / vw.height) * (this.hudBottom - this.hudTop),
    };
  }

  create() {
    setMusicScene('battle');
    this.events.once('shutdown',()=>{
      setMusicScene('menu');
      if (window.__lieguo?.scene===this) delete window.__lieguo;
    });
    this.stageMeta = stageById(this.stageId);
    const previous = this.resume ? loadCampaign() : null;
    const legacy = previous?.stageId === 'stage4' && previous.player === this.playerId && !previous.snap?.factions?.lu;
    const originalAtlas = previous?.stageId === 'stage4' && previous.player === this.playerId && previous.snap?.cities?.length === 36;
    this.level = buildStageLevel(this.stageId, this.playerId, legacy, originalAtlas);
    this.hudTop = 96;
    this.hudBottom = 1162;
    this.features = this.level.features || { upgrade: true, fire: true, save: true, ads: true };
    if (this.duel) this.features = { ...this.features, save:false, ads:false };
    this.scrollable = !!this.level.scrollable;
    this.mapW = this.level.mapSize?.w || W;
    this.mapH = this.level.mapSize?.h || H;
    this.theme = { ...THEMES[this.level.theme], panel: 0x036559, accent: '#fff4ce', neutral: 0xa1abbf };
    const colors = { qi: 0x3de698, wei: 0xb777ed, han: 0xffda24, zhao: 0xff9125, yan: 0x31c7f8,
      chu: 0xff5550, qin: 0x578ceb, zhongshan: 0xc7844f, song: 0xfb8063, lu: 0xff77ba, zhou: 0xbada36 };
    this.level = { ...this.level, factions: this.level.factions.map(f => ({ ...f, color: colors[f.id] ?? f.color })) };
    this.world = new World(this.level);

    this.setupCameras();

    this.resumed = false;
    this.restoreFailed = false;
    this.saveFailed = false;
    this.reportOpen = false;
    this.stageCoins = 0; // 本局已得刀币（灭国 + 通关）
    this.orderReward = 0;
    this.victoryNotice = null;
    this.finishTime = null;
    this.dispatchRatio = SEND_RATIO;
    this.firstClearCoins = 0;
    this.lastFallen = null;
    this.lastSavedTime = 0;
    const profile = loadProfile();
    this.skin = profile.skin;
    this.flag = profile.flag;
    this.vibrateOn = profile.vibrate;

    if (!this.duel && this.stageId === 'stage1') updateProfile((p) => { p.tutorialSeen = true; });
    if (!this.duel && this.stageId === 'stage4') updateProfile((p) => { p.lastKingdom = this.playerId; });

    if (this.features.save) {
      const save = loadCampaign();
      if (this.resume && save && save.stageId === this.stageId && save.player === this.playerId && this.world.restore(save.snap)) {
        this.resumed = true;
        this.stageCoins = save.coins || 0;
        this.lastFallen = save.fallen || null;
        this.lastSavedTime = this.world.time;
      } else if (this.resume) {
        this.restoreFailed = true;
      } else {
        if (this.bonus) {
          const cap = this.world.capitalOf(this.playerId);
          if (cap) cap.troops = Math.min(this.world.capOf(cap), cap.troops + this.bonus);
        }
        this.saveFailed = !saveCampaign(this.playerId, this.world.snapshot(), null, 0, this.stageId);
      }
      this.bindAutoSave();
    } else if (this.bonus) {
      const cap = this.world.capitalOf(this.playerId);
      if (cap) cap.troops = Math.min(this.world.capOf(cap), cap.troops + this.bonus);
    }

    // 每灭一国重置：③ 急用火攻、① 援军复活各一次
    const boosts = this.resumed ? previous.snap.boosts : null;
    this.fireAdUsed = !!boosts?.fireUsed;
    this.freeFire = !!boosts?.freeFire;
    this.reviveUsed = !!boosts?.revived;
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
    // Pad the coast when the whole map fits inside the taller battle viewport.
    this.toWorld(this.add.rectangle(this.mapW/2,this.mapH/2,
      this.mapW*3,this.mapH*3,0x66caf6).setDepth(-1));
    if (this.scrollable) mapClouds(this,this.mapW,this.mapH);
    this.painter.paint();
    this.roadGraphics = null;
    this.drawRoads();
    this.bridges = placeBridges(this,this.painter.water.bridges);
    this.armyG = this.toWorld(this.add.graphics().setDepth(15));
    this.armyLabels = [];
    this.troopIcons = [];
    this.cityViews = this.world.cities.map((c) => this.makeCityView(c));
    this.battleFx = new BattleEffects(this);
    this.layoutZoom = null;
    this.createLandmarks();
    this.focusShade = this.toWorld(this.add.rectangle(this.mapW/2,this.mapH/2,
      this.mapW*3,this.mapH*3,0x151433).setAlpha(0).setDepth(20.5));
    this.overlayG = this.toWorld(this.add.graphics().setDepth(21));
    this.dragG = this.toWorld(this.add.graphics().setDepth(22));
    this.reaction = this.toWorld(this.add.image(0,0,reaction(this,false)).setDepth(25).setVisible(false));

    this.buildHud();
    if (this.scrollable) this.buildMapAlert();
    this.setupInput();
    this.centerOnCapital();
    if (this.restoreFailed) {
      this.paused=true;
      this.modal=showModal(this,{title:'无法继续战役',tone:'red',
        lines:['存档与当前战场不匹配，原进度已保留。'],
        buttons:[{label:'返回首页',primary:true,onClick:()=>this.scene.start('Menu')}]});
    } else if (this.scrollable && !profile.bigMapGuideSeen) this.openBigMapGuide();
    if (this.saveFailed) this.toast('本机存储不可用，进度暂未保存',3000);
    this.startHints();
    if (this.resumed) this.toast(`已读档 · 已灭 ${this.deadCount()}/${this.enemyCount()} 国`, 2200);
    (this.hudCam || this.cameras.main).fadeIn(220, 0, 0, 0);
    window.__lieguo = { scene: this, world: this.world };
  }

  setupCameras() {
    this.baseZoom = 1;
    this.mapZoom = 1;
    this.minMapZoom = 1;
    this.maxMapZoom = 1;
    this.placeBattleHud = null;
    this.hudCam = this.cameras.add(0, 0, W, H, false, 'hud');
    this.maxMapZoom = 1.55;
    const apply = () => {
      const r = computeDesignRect(this);
      const mini = globalThis.__LIEGUO_MINIGAME__;
      const height = this.scale.height, unit = this.scale.width / (mini?.info?.windowWidth || this.scale.width);
      const top = Math.min(height*.12, ((mini?.capsule?.bottom || 0) + (mini ? 5 : 0))*unit);
      const safe = mini?.info?.safeArea;
      const bottom = safe ? Math.max(0,(mini.info.windowHeight-safe.bottom)*unit) : 0;
      const zoom = this.baseZoom = r.zoom;
      this.hudCam.setViewport(r.vx, 0, r.vw, height).setZoom(zoom).centerOn(W/2,H/2);
      const extra = (height/zoom-H)/2;
      this.topOffset = Math.round(top/zoom-extra);
      this.bottomOffset = Math.round(extra-bottom/zoom);
      this.hudTop = this.topOffset + 96;
      this.hudBottom = this.bottomOffset + 1162;
      const cam = this.cameras.main;
      const y = Math.round(top + 96*zoom);
      const h = Math.round(height - y - bottom - 118*zoom);
      const oldCenter = cam.worldView?.width ? [cam.worldView.centerX,cam.worldView.centerY] : null;
      cam.setViewport(r.vx,y,r.vw,h);
      if (this.scrollable) {
        this.minMapZoom = Math.min(W/this.mapW, h/(zoom*this.mapH));
        this.fitBattleBounds(cam);
      }
      cam.setZoom(zoom*this.mapZoom);
      if (this.scrollable && oldCenter) cam.centerOn(...oldCenter);
      else cam.centerOn(this.mapW/2,this.mapH/2);
      this.placeBattleHud?.();
    };
    apply();
    this.scale.on('resize', apply);
    this.events.once('shutdown', () => this.scale.off('resize', apply));
  }

  fitBattleBounds(cam) {
    const height = Math.max(this.mapH,cam.height/(this.baseZoom*this.mapZoom));
    cam.setBounds(0,(this.mapH-height)/2,this.mapW,height);
  }

  setMapZoom(nextZoom, focusWorld = null, anchor = null) {
    if (!this.scrollable) return;
    const cam = this.cameras.main;
    let z = Phaser.Math.Clamp(nextZoom, this.minMapZoom, this.maxMapZoom);
    const wasOverview = this.isOverview();
    // 避免手指微颤时在总览与作战之间反复重绘。
    if (this.pinch && this.level.land.coast) {
      const limit = this.minMapZoom * 1.2;
      if (wasOverview && z > limit && z < limit * 1.04) z = limit;
      if (!wasOverview && z <= limit && z > limit * .96) z = limit + .0001;
    }
    this.mapZoom = z;
    this.glide = null;
    cam.panEffect.reset();
    this.closePanel();
    const overview = this.isOverview();
    if (overview !== wasOverview) {
      this.cancelDrag();
      this.pan = null;
      if (this.skillMode) this.setSkillMode(null);
      this.painter.overview = overview;
      this.painter.paint();
      this.roadGraphics.setVisible(!overview);
      for (const bridge of this.bridges) bridge.setVisible(!overview);
      this.mapHint.setVisible(overview);
    }
    cam.setZoom(this.baseZoom * z);
    this.fitBattleBounds(cam);
    // 保持捏合中点或鼠标下的地图位置，双指同向移动时也能平移。
    let cx = focusWorld?.x ?? cam.scrollX + cam.width / 2;
    let cy = focusWorld?.y ?? cam.scrollY + cam.height / 2;
    if (anchor) {
      cx -= (anchor.x - cam.x - cam.width / 2) / cam.zoom;
      cy -= (anchor.y - cam.y - cam.height / 2) / cam.zoom;
    }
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
    return this.level.land.coast ? Math.min(this.maxMapZoom, this.minMapZoom * 2.08) : 1;
  }

  isOverview() {
    if (!this.scrollable) return false;
    return this.level.land.coast
      ? this.mapZoom <= this.minMapZoom * 1.2
      : this.mapZoom <= this.minMapZoom + 0.03;
  }

  update(time, delta) {
    const dt = Math.min(delta, 60) / 1000;
    if (!this.paused && !this.waitingForOrder && !this.world.result) {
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
    const wantFocus=this.drag?.moved || this.orders.dock.visible || this.skillMode ? 1 : 0;
    this.focus += (wantFocus-this.focus)*Math.min(1,dt*13);
    if(Math.abs(wantFocus-this.focus)<.01) this.focus=wantFocus;
    this.focusShade.setAlpha(.34*this.focus);
    this.refreshCities(this.battleFx.clock);
    this.drawArmies(this.battleFx.clock);
    this.battleFx.update(dt);
    this.refreshHud();
    if (this.scrollable) {
      this.refreshEdgeAlert(time);
    }
    this.tickHints();
    if (this.drag) this.renderDrag();
  }

  handleEdgeScroll(dt) {
    if (!this.scrollable) return;
    if (this.paused || this.ended || this.adBusy) { this.resetGesture(); return; }
    const cam = this.cameras.main;
    if (this.glide) {
      const decay = Math.exp(-dt * 10);
      const v = this.glide;
      cam.scrollX = cam.clampX(cam.scrollX + v.x * (1 - decay) / 10);
      cam.scrollY = cam.clampY(cam.scrollY + v.y * (1 - decay) / 10);
      v.x *= decay;
      v.y *= decay;
      if (Math.hypot(v.x, v.y) < 12) this.glide = null;
    }
    if (!this.drag?.moved || !this.lastPointer) return;
    const hp = this.hudPoint(this.lastPointer);
    const edge = 68;
    const ramp = (distance) => Phaser.Math.Clamp(1 - distance / edge, 0, 1) ** 2;
    const vx = ramp(W - hp.x) - ramp(hp.x);
    const vy = ramp(this.hudBottom - hp.y) - ramp(hp.y - this.hudTop);
    if (!vx && !vy) return;
    // 在屏边城上松手时保持目标稳定，拖过城继续滚屏。
    if (this.drag.hover && this.inBattleArea(hp)) return;
    const speed = 610 / (this.mapZoom * Math.max(1, Math.hypot(vx, vy)));
    cam.scrollX = cam.clampX(cam.scrollX + vx * speed * dt);
    cam.scrollY = cam.clampY(cam.scrollY + vy * speed * dt);
    this.trackOrder(this.lastPointer, hp);
  }

  // ---------- 小工具 ----------

  colorOf(owner) { return owner === NEUTRAL ? this.theme.neutral : this.world.faction(owner).color; }
  nameOf(owner) { return owner === NEUTRAL ? '中立' : this.world.faction(owner).short; }

  cityRadius(c) {
    const v = this.cityViews[c.id];
    return v.body.radius * v.cont.scaleX;
  }

  cityAt(x, y, extra = 16, includeLabels = false) {
    let best = null;
    let bd = Infinity;
    let labelHit = null;
    for (const c of this.world.cities) {
      const d = Math.hypot(c.x - x, c.y - y);
      const r = this.cityRadius(c);
      if (d < Math.max(36, r * this.mapZoom + extra) / this.mapZoom && d < bd) {
        best = c;
        bd = d;
      }
      if (!best && includeLabels) {
        const { cont, plate } = this.cityViews[c.id];
        const dx = (x - c.x) / cont.scaleX, dy = (y - c.y) / cont.scaleY;
        if (plate.visible && Math.abs(dx) <= plate.displayWidth / 2 + 4 &&
            Math.abs(dy - plate.y) <= plate.displayHeight / 2 + 3) labelHit = c;
      }
    }
    return best || labelHit;
  }

  sendCount(c) { return Math.floor(c.troops * this.dispatchRatio); }
  enemyCount() { return this.level.factions.length - 1; }
  deadCount() { return this.level.factions.filter((f) => f.id !== this.world.player && !this.world.faction(f.id).alive).length; }
  sharePct() { return Math.round((this.world.citiesOf(this.world.player).length / this.world.cities.length) * 100); }

  // ---------- 地图与城池 ----------

  drawRoads() {
    // Bake once. A pinch scales the texture without rebuilding every curve.
    const key='world-roads';
    if(this.textures.exists(key)) this.textures.remove(key);
    const w=Math.ceil(this.mapW*.75), h=Math.ceil(this.mapH*.75);
    const tex=this.textures.createCanvas(key,w,h), ctx=tex.getContext();
    ctx.scale(w/this.mapW,h/this.mapH);
    ctx.lineCap=ctx.lineJoin='round';
    ctx.beginPath();
    for (const edge of this.world.edges) {
      if (edge.sea) continue;
      const points=this.painter.water.roads[edge.id];
      ctx.moveTo(points[0].x,points[0].y);
      for (const p of points) ctx.lineTo(p.x,p.y);
    }
    for (const [width,color] of [[9,'#94522c61'],[6.6,'#fff3d4de'],[3,'#ffe3aaaf']]) {
      ctx.lineWidth=width; ctx.strokeStyle=color; ctx.stroke();
    }
    ctx.beginPath();
    for(const e of this.world.edges) if(e.sea) {
      const a=this.world.cities[e.a],b=this.world.cities[e.b];
      const dx=(b.x-a.x)/e.len,dy=(b.y-a.y)/e.len;
      for(let d=0;d<e.len;d+=24){
        const end=Math.min(d+14,e.len);
        ctx.moveTo(a.x+d*dx,a.y+d*dy);
        ctx.lineTo(a.x+end*dx,a.y+end*dy);
      }
    }
    ctx.lineWidth=4;ctx.strokeStyle='#ffffffca';ctx.stroke();
    tex.refresh();
    this.roadGraphics=this.toWorld(this.add.image(0,0,key).setOrigin(0).setDisplaySize(this.mapW,this.mapH).setDepth(5));
  }

  createLandmarks() {
    const { world, painter } = this;
    const roads = painter.water.roads.flat();
    const streams = painter.water.rivers.flat();
    const sites = [];
    const spread = this.scrollable ? 92 : 121;
    // The same seed keeps trees stationary during captures and camera moves.
    let seed = 245;
    const random = () => (seed = Math.imul(seed,1664525) + 1013904223 >>> 0) / 4294967296;
    for (let i=0; i<1900; i++) {
      const x = 40 + random()*(this.mapW-80), y = 42 + random()*(this.mapH-84);
      const index = Math.floor(y/painter.scale)*painter.w + Math.floor(x/painter.scale);
      if (!painter.isLand[index]) continue;
      const mountain = random() < .32;
      const width = (mountain ? 120+random()*28 : 65+random()*30) * (this.scrollable ? 1 : 1.13);
      if (sites.some(p => (p.x-x)**2+(p.y-y)**2 < Math.max(spread,(p.stamp.displayWidth+width)*.43)**2)) continue;
      if (world.cities.some(p => (p.x-x)**2+(p.y-y)**2 < 78**2)) continue;
      if (roads.some(p => (p.x-x)**2+((p.y-y)*1.45)**2 < (width*.4+7)**2)) continue;
      if (streams.some(([sx,sy]) => (sx-x)**2+((sy-y)*1.45)**2 < (width*.4+15)**2)) continue;
      const city=world.cities[painter.near[index]];
      const farm=city.type==='granary' ? (i%2===0) : (y>this.mapH*.35 && i%7===0);
      const key = landscapeStamp(this,mountain,y>this.mapH*.55,random()<.5?0:1,farm);
      const stamp = this.toWorld(this.add.image(x,y,key).setDisplaySize(width,width*.625)
        .setDepth(3).setAlpha(mountain ? .75 : .86));
      sites.push({x,y,stamp,city});
    }
    this.sites = sites;
    this.regionNames = this.level.factions.map(f=>({
      id:f.id,
      tag:this.toWorld(text(this,0,0,this.nameOf(f.id),{fontSize:'44px',fontStyle:'bold',resolution:2,
        stroke:Phaser.Display.Color.IntegerToColor(f.color).darken(55).rgba,strokeThickness:10
      }).setOrigin(.5).setDepth(6).setAlpha(.68))
    }));
  }

  layoutAtlas() {
    const overview = this.isOverview();
    const used = [];
    const box = (x,y,w,h) => ({x,y,w:w/2,h:h/2});
    const overlap = (a,skip) => used.some(b => b!==skip &&
      Math.abs(a.x-b.x)<a.w+b.w && Math.abs(a.y-b.y)<a.h+b.h);
    const views = this.cityViews.filter(v=>!overview || this.world.isCapital(v.c));
    // Face and count form one marker. Scenery and flags yield to it, never the count.
    for (const v of views) {
      const k=v.cont.scaleX, r=v.body.radius;
      const top=r+(v.country ? 25 : 14);
      const bottom=overview ? r+2 : v.plate.y+v.plate.displayHeight/2;
      v.area=box(v.c.x,v.c.y+(bottom-top)*k/2,(r*2+14)*k,(top+bottom)*k);
      used.push(v.area);
    }
    // 总览只有国名可以避让。战斗层的数字始终钉在国球底部。
    if (overview) {
      for (const v of views) {
        const k=v.cont.scaleX, tag=v.country;
        const side=39+tag.displayWidth/2;
        for (const [x,y] of [[0,54],[side,0],[-side,0],[0,-78]]) {
          const area=box(v.c.x+x*k,v.c.y+y*k,tag.displayWidth*k,tag.displayHeight*k);
          if (y!==-78 && overlap(area,v.area)) continue;
          tag.setPosition(x,y);
          used.push(area);
          break;
        }
      }
    }
    for (const v of views) {
      if (!v.flagObj || overview) continue;
      const k = v.cont.scaleX;
      const area=box(v.c.x+66*k,v.c.y-14*k,65*k,56*k);
      const show = (v.c.owner===this.world.player || v.majorFlag || this.mapZoom>1.15) && !overlap(area,v.area);
      v.flagObj.setVisible(show);
      if(show) used.push(area);
    }
    for (const {stamp,x,y} of this.sites) stamp.setVisible(!overview && !overlap(box(x,y,stamp.displayWidth*.7,stamp.displayHeight*.8)));
    for (const {id,tag} of this.regionNames) {
      tag.setVisible(false);
      if (overview) continue;
      const cities=this.world.citiesOf(id);
      if(cities.length<3) continue;
      const cx=cities.reduce((a,c)=>a+c.x,0)/cities.length;
      const cy=cities.reduce((a,c)=>a+c.y,0)/cities.length;
      let closest=null, dist=Infinity;
      for(const site of this.sites) {
        if(site.city.owner!==id || overlap(box(site.x,site.y,80,80))) continue;
        const d=(site.x-cx)**2+(site.y-cy)**2;
        if(d<dist){closest=site;dist=d;}
      }
      if(closest) {
        closest.stamp.setVisible(false);
        tag.setPosition(closest.x,closest.y).setVisible(true);
        used.push(box(closest.x,closest.y,94,94));
      }
    }
    this.layoutZoom=this.mapZoom;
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
    v.cont.removeAll(true);
    v.flagObj = null;
    v.effType = effType;
    v.owner = null;
    v.shown = -1;
    v.level = -1;
    v.selected = false;

    const capital = effType === 'capital';
    const size = capital ? 34 : 24;
    const shadow = this.add.image(0,size*.85,cityBase(this,false)).setDisplaySize(size*3.5,size*1.81);
    const warn = this.add.circle(0,0,size+9).setStrokeStyle(5,0xff3421).setVisible(false);
    const ring = this.add.circle(0,0,size+6).setStrokeStyle(3,0xffda28);
    const face = this.add.image(0,0,mascot(this, this.colorOf(c.owner), capital, 'proud')).setDisplaySize(128,128);
    const skinG = this.add.graphics(), pips = this.add.graphics();
    const caption=(s,px)=>text(this,0,0,s,{fontStyle:'bold',fontSize:px+'px',color:'#fffcf4',
      stroke:'#121735',strokeThickness:8,resolution:2}).setOrigin(.5).setShadow(0,2,'#19214d88',1);
    const country=capital ? caption(this.nameOf(c.owner),31).setPosition(0,size+18).setVisible(false) : null;
    const num=caption('',capital?28:25).setPosition(0,size+9);
    const plate=this.add.image(0,num.y+1,strengthPlate(this,'rival'));
    const growth=caption('↑',26).setPosition(size+10,-9).setColor('#99ff59').setVisible(false);
    const flame=this.add.image(-size*.85,-size*.94,'royal-items',5).setDisplaySize(40,40).setVisible(false);
    const parts=[shadow,warn,ring,face,skinG,plate,num,pips,growth,flame];
    if (country) parts.push(country);
    const badge=this.theme.badges[effType];
    if(badge && !capital) {
      parts.push(this.add.circle(size*.89,-size*.69,14,0xffce57).setStrokeStyle(2,0x663927));
      parts.push(caption(badge,17).setStroke('#6f301c',3).setPosition(size*.89,-size*.69));
    }
    v.cont.add(parts);
    Object.assign(v, {body:{radius:size},face,shadow,ring,skinG,warn,pips,num,country,plate,flame,growth,mood:null});
  }

  refreshCities(time) {
    const w = this.world;
    const me = w.player;
    this.threatenedIds ??= new Set();
    this.threatenedIds.clear();
    for (const a of w.armies) {
      if (!a.dead && a.owner !== me && w.isHostile(me, a.owner) && w.cities[a.target].owner === me) this.threatenedIds.add(a.target);
    }
    const pulse = 0.55 + 0.45 * Math.sin(time / 120);
    const overview = this.isOverview();
    const iconScale = !this.scrollable ? (this.stageId==='stage1' ? 1.48 : 1.18)
      : overview ? .59 / this.mapZoom
      : Math.min(1.12, .94 * this.mapZoom / this.battleZoom() + .045) / Math.min(1,this.mapZoom);
    const cam=this.cameras.main;
    const cx=cam.scrollX+cam.width/2, cy=cam.scrollY+cam.height/2;
    const halfW=cam.width/(2*cam.zoom)+110*iconScale, halfH=cam.height/(2*cam.zoom)+110*iconScale;
    for (const v of this.cityViews) {
      const c = v.c;
      const effType = w.effectiveType(c);
      if (v.effType !== effType) this.populateCityView(v);
      if (v.owner !== c.owner) {
        this.layoutZoom = null;
        v.owner = c.owner;
        v.mood = null;
        v.ring.setVisible(c.owner === me);
        const team = c.owner === me ? 'own' : c.owner === NEUTRAL ? 'free' : 'rival';
        v.shadow.setTexture(cityBase(this,c.owner===me));
        v.plate.setTexture(strengthPlate(this,team));
        v.num.setStroke(team==='own' ? '#903006' : team==='free' ? '#37364a' : '#0d1026',3);
        v.skinG.clear();
        if (c.owner === me && this.skin !== 'plain') drawSkin(v.skinG, 0, 0, v.body.radius, this.skin);
        v.flagObj?.destroy();
        v.flagObj = null;
        if (w.isCapital(c) && (c.owner !== me || this.flag === 'plain')) {
          v.majorFlag = !this.scrollable || ['yan','qi','qin','chu','zhao','wei','han'].includes(c.owner);
          v.flagObj = royalFlag(this, this.colorOf(c.owner), this.nameOf(c.owner));
          v.cont.add(v.flagObj);
        } else if (c.owner === me && w.isCapitalOf(c, me)) {
          const r = c.radius;
          v.flagObj = flagView(this, 32, -8, 30, this.colorOf(me), this.flag, this.nameOf(me));
          v.cont.addAt(v.flagObj, v.cont.list.length);
        }
      }
      const visible=(!overview || w.isCapital(c)) && Math.abs(c.x-cx)<halfW && Math.abs(c.y-cy)<halfH;
      if(v.cont.visible!==visible) v.cont.setVisible(visible);
      if(v.cont.scaleX!==iconScale) v.cont.setScale(iconScale);
      if (!visible && this.layoutZoom===this.mapZoom) continue;
      const shown = Math.floor(c.troops);
      if (shown !== v.shown) {
        v.shown = shown;
        v.num.setText(String(shown));
        v.plate.setDisplaySize(Math.max(v.num.width+17,effType==='capital'?65:56),effType==='capital'?39:35);
      }
      if (v.face.scaleX !== .5 || v.face.scaleY !== .5) v.face.setScale(.5);
      const mine = c.owner===me;
      const alive = !overview && !this.paused;
      const aiming = this.drag && !this.drag.outside;
      const primary = aiming && (this.drag.hover===c || this.drag.sources.includes(c.id));
      const available = aiming ? this.validTargets.has(c.id) : this.skillMode && !mine;
      const selected = this.panel?.city === c;
      const layer=primary || selected ? 24 : available ? 23 : 20;
      if (v.selected !== selected) {
        v.selected = selected;
        v.ring.setVisible(mine || selected).setStrokeStyle(selected ? 6 : 3,selected ? 0xfffbe1 : PLAYER_RING);
      }
      if(v.cont.depth!==layer) v.cont.setDepth(layer);
      const lift = alive && mine ? Math.sin(time*.003+c.id)*1.75 : 0;
      v.face.y=lift;
      if (primary) {
        v.face.setScale(.5+this.focus*.052);
        v.face.y-=this.focus*(5+Math.sin(time*.011)*2);
      }
      if(mine && v.flagObj) v.flagObj.angle = alive ? Math.sin(time*.004)*2 : 0;
      {
        const mood = this.threatenedIds.has(c.id) || c.burnUntil > w.time || (primary && !mine) ? 'alert'
          : c.wild ? 'wild' : c.owner === me ? 'happy' : w.isCapital(c) && c.id%3 ? 'stern' : 'proud';
        if (v.mood !== mood) {
          v.face.setTexture(mascot(this,this.colorOf(c.owner),effType==='capital',mood));
          v.face.setAngle(mood==='wild' ? -9 : 0);
          v.mood = mood;
        }
        v.num.setVisible(!overview);
        v.plate.setVisible(!overview);
        v.pips.setVisible(!overview);
        if (overview) v.flagObj?.setVisible(false);
        v.growth.setVisible(c.wild && c.troops < w.capOf(c) && c.burnUntil <= w.time);
        if (v.country) v.country.setVisible(overview);
      }
      if (v.level !== c.level || v.full !== (shown >= w.capOf(c))) {
        v.level = c.level;
        v.full = shown >= w.capOf(c);
        this.drawPips(v);
      }
      const burning = c.burnUntil > w.time;
      v.flame.setVisible(burning && !overview);
      if (burning) v.flame.setScale(.14+.025*Math.sin(time/90));
      const warn = this.threatenedIds.has(c.id);
      v.warn.setVisible(warn);
      if (warn) v.warn.setAlpha(pulse);
    }
    if (this.layoutZoom !== this.mapZoom) this.layoutAtlas();
  }

  drawPips(v) {
    const g = v.pips;
    g.clear();
    const lv = v.c.level;
    if (v.full) {
      const y = v.num.y;
      for (const side of [-1,1]) {
        const x = side*(v.plate.displayWidth/2-2);
        const diamond = [{x:x-6,y},{x,y:y-8},{x:x+6,y},{x,y:y+8}];
        g.fillStyle(0xffdf50).fillPoints(diamond,true);
        g.lineStyle(2,0x713504).strokePoints(diamond,true,true);
      }
    }
    if (lv <= 1) return;
    const y = v.num.y + v.plate.displayHeight/2 - 2;
    for (let i=0;i<lv;i++) {
      const x=(i-(lv-1)/2)*11;
      g.fillStyle(0xffe555).fillCircle(x,y,4.5).lineStyle(2,0x7b420c).strokeCircle(x,y,4.5);
    }
  }

  drawRoute(g, army, from, to, lead, time) {
    const k=1/this.mapZoom, edge=army.edge;
    const end=edge.len-this.cityRadius(to)-19*k;
    if (end-army.t < 12*k) return;
    const point = distance => this.world.roadPoint(edge,
      from.id===edge.a ? distance/edge.len : 1-distance/edge.len);
    const line=[lead];
    for(let d=army.t+16*k;d<end;d+=16*k) line.push(point(d));
    const tip=point(end);
    line.push(tip);
    const helping = this.world.cities[army.target].owner === army.owner;
    const color = helping ? 0x00a98b : 0xff8700;
    g.lineStyle(21*k,helping ? 0x77ffd7 : 0xffc735,.5).strokePoints(line);
    g.lineStyle(16*k,0xfffce3).strokePoints(line);
    g.lineStyle(10*k,color).strokePoints(line);
    for(let d=army.t+((time*.065)%31)*k;d<end-4*k;d+=31*k) {
      const a=point(d),b=point(d+4*k);
      g.lineStyle(7*k,helping ? 0xadffe6 : 0xffe27b).lineBetween(a.x,a.y,b.x,b.y);
    }
    const last=point(end-7*k);
    const angle=Math.atan2(tip.y-last.y,tip.x-last.x);
    const dx=Math.cos(angle)*k, dy=Math.sin(angle)*k;
    const arrow=[{x:tip.x+dy*14,y:tip.y-dx*14},{x:tip.x-dy*14,y:tip.y+dx*14},
      {x:tip.x+dx*16,y:tip.y+dy*16}];
    g.fillStyle(color).fillPoints(arrow,true);
    g.lineStyle(2.5*k,0xffffff).strokePoints(arrow,true,true);
  }

  drawArmies(time) {
    const g = this.armyG;
    g.clear();
    if (this.isOverview()) {
      for (const label of this.armyLabels) label.setVisible(false);
      for (const icon of this.troopIcons) icon.setVisible(false);
      return;
    }
    let li = 0, ti = 0;
    const labelScale = this.scrollable ? Math.min(1.5, 1 / Math.max(0.6, this.mapZoom)) : 1;
    for (const a of this.world.armies) {
      const p = this.world.armyPos(a);
      const view=this.cameras.main.worldView, margin=110/this.mapZoom;
      if (a.owner!==this.world.player && (p.x<view.left-margin || p.x>view.right+margin ||
          p.y<view.top-margin || p.y>view.bottom+margin)) continue;
      const from = this.world.cities[a.path[a.seg]];
      const to = this.world.cities[a.path[a.seg + 1]];
      let dx = to.x - from.x;
      let dy = to.y - from.y;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      const col = this.colorOf(a.owner);
      const mine = a.owner === this.world.player;
      if (mine) this.drawRoute(g,a,from,to,p,time);
      const spacing = (mine ? 39 : 28) / this.mapZoom;
      const emerged = 1 + Math.floor(Math.max(0, a.t - 44 / this.mapZoom) / spacing);
      const n = Math.min(Math.min(3, emerged), 1 + Math.floor(Math.sqrt(a.count)));
      for (let i = n - 1; i >= 0; i--) {
        const back = i * spacing;
        const side = i === 0 ? 0 : (i % 2 ? 5 : -5);
        const step = time/102 + i*1.7 + a.id;
        const bob = -Math.abs(Math.sin(step))*(mine ? 6 : 4)/this.mapZoom;
        const progress = (a.t - back) / a.edge.len;
        const trail = i > 0
          ? this.world.roadPoint(a.edge, from.id === a.edge.a ? progress : 1 - progress)
          : p;
        const x = trail.x - dy * side;
        const y = trail.y + dx * side + bob;
        const radius = (mine ? 16 : 11) / this.mapZoom;
        const u = radius / 10;
        g.fillStyle(0x673723,.22).fillEllipse(x,y-bob+radius*.8,radius*1.9+bob,radius*.6);
        for(let j=0;j<(mine?4:2);j++) {
          const life=(time/470+i*.29+a.id*.51+j*.26)%1;
          const tx=x-dx*radius*(.9+1.6*life)-dy*(j%2?1:-1)*7*u*life;
          const ty=y-bob-dy*radius*(.9+1.6*life)+u*(5-10*life);
          g.fillStyle(j%2?0xfff5d5:0xffffff,.96-life*.96).fillCircle(tx,ty,(3+life*4)*u);
        }
        const key = mascot(this,col,false,'proud');
        const icon = this.troopIcons[ti] ??= this.toWorld(this.add.image(x,y,key).setDepth(15.5));
        icon.setVisible(true).setPosition(x,y).setScale(radius/49).setFlipX(dx>0).setAngle(dx*10+Math.sin(step)*7);
        if(icon.texture.key!==key) icon.setTexture(key);
        ti++;
        if (i === 0 && mine && this.flag !== 'plain') drawFlag(g,x,y-radius,15,col,this.flag,false);
      }
      let label = this.armyLabels[li];
      if (!label) {
        label = this.toWorld(text(this, 0, 0, '', { fontSize: '21px', fontStyle: 'bold', resolution:2, stroke: '#181831', strokeThickness: 6 })
          .setOrigin(0.5).setDepth(16));
        this.armyLabels.push(label);
      }
      label.setVisible(true).setScale(labelScale).setPosition(p.x, p.y - (mine ? 34 : 26)/this.mapZoom).setText(String(a.count));
      li++;
    }
    for (; ti < this.troopIcons.length; ti++) this.troopIcons[ti].setVisible(false);
    for (; li < this.armyLabels.length; li++) this.armyLabels[li].setVisible(false);
  }

  // ---------- 大地图告急与引导 ----------

  buildMapAlert() {
    this.alertCity=null;
    const plaque = this.add.graphics();
    plaque.fillStyle(0x431f33,.4).fillRoundedRect(-121,-28,242,68,34);
    plaque.fillStyle(0x721d26).fillRoundedRect(-121,-34,242,68,34);
    plaque.fillStyle(0xdf4132).fillRoundedRect(-117,-30,234,58,29);
    plaque.fillStyle(0xff7750).fillRoundedRect(-100,-26,200,18,9);
    plaque.lineStyle(3,0xffed98).strokeRoundedRect(-117,-30,234,59,30);
    this.alertText=text(this,0,0,'',{fontSize:'25px',fontStyle:'bold',color:'#fff9d6',
      stroke:'#771e1d',strokeThickness:4}).setOrigin(.5);
    this.alertPill=this.toHud(this.add.container(360,0,[plaque,this.alertText]).setSize(242,80)
      .setDepth(114).setVisible(false).setInteractive({useHandCursor:true}));
    this.alertPill.on('pointerdown',(p,lx,ly,ev)=>{
      ev?.stopPropagation?.();
      if (!this.alertCity || this.drag || this.pan || this.pinch || this.modal) return;
      const c=this.alertCity;
      cue('select');
      this.resetGesture();
      this.closePanel();
      if (this.isOverview()) this.setMapZoom(this.battleZoom(),c);
      else this.cameras.main.pan(c.x,c.y,260,'Cubic.Out');
      this.fxRing(c.x,c.y,0xff5647);
    });
  }

  refreshEdgeAlert(time) {
    const vw=this.cameras.main.worldView;
    const overview=this.isOverview();
    const w=this.world;
    let target=null, eta=Infinity;
    if (!this.ended && this.threatenedIds.size && !this.skillMode && !this.drag) {
      for (const a of w.armies) {
        if (a.dead || !this.threatenedIds.has(a.target) || a.owner===w.player || !w.isHostile(w.player,a.owner)) continue;
        const c=w.cities[a.target];
        if (!overview && vw.contains(c.x,c.y)) continue;
        const king=w.isCapitalOf(c,w.player), currentKing=w.isCapitalOf(target,w.player);
        if (currentKing && !king) continue;
        const t=w.travelTime(a.path,a.seg,a.t);
        if ((king && !currentKing) || t<eta) { target=c; eta=t; }
      }
    }
    this.alertCity=target;
    this.mapHint.setVisible(overview && !target && !this.victoryNotice && !this.toastObj);
    this.alertPill.setVisible(!!target);
    if (!target) return;
    const dx=target.x-vw.centerX, dy=target.y-vw.centerY;
    const top=this.hudTop+(this.victoryNotice || this.toastObj || this.hintObjs.length ? 150:52);
    let arrow='◎',px=W/2,py=top;
    if (!overview && Math.abs(dy)/vw.height>=Math.abs(dx)/vw.width) {
      arrow=dy<0?'▲':'▼';
      px=Phaser.Math.Clamp(W/2+dx/vw.width*W*.45,134,W-134);
      py=dy<0?top:this.hudBottom-52;
    } else if (!overview) {
      arrow=dx<0?'◀':'▶';
      px=dx<0?134:W-134;
      py=Phaser.Math.Clamp((this.hudTop+this.hudBottom)/2+dy/vw.height*340,top,this.hudBottom-100);
    }
    const name=w.isCapitalOf(target,w.player)?'都城':target.name;
    const caption=arrow+' '+name+'告急 '+Math.ceil(eta)+'秒';
    if(this.alertText.text!==caption) {
      this.alertText.setText(caption);
      this.alertText.setScale(Math.min(1,216/this.alertText.width));
    }
    this.alertPill.setPosition(px,py).setScale(1+.025*Math.sin(time/116));
  }

  openBigMapGuide() {
    updateProfile((p) => { p.bigMapGuideSeen = true; });
    this.paused = true;
    this.modal?.destroy();
    this.modal = showModal(this, {
      title: '指挥大军',
      guide: true,
      lines: [
        '拖过多座己方城池，再指向敌城合攻',
        '拖动空地看地图，出兵时靠近屏幕边缘也能移动地图',
        '双指缩放地图，轻点全图回到战场',
      ],
      buttons: [
        { label: '开始征战', primary: true, onClick: () => {
          this.modal.destroy(); this.modal = null; this.paused = false;
          this.nextHint();
        } },
      ],
    });
  }

  // ---------- 输入：拖线出兵 + 空地平移 + 双指缩放 ----------

  setupInput() {
    this.glide = null;
    this.focus = 0;
    this.input.on('pointerdown', (p, over) => {
      this.glide = null;
      if (!over?.length) this.onDown(p);
    });
    this.input.on('pointermove', p => this.onMove(p));
    this.input.on('pointerup', p => this.onUp(p));
    const reset = () => this.resetGesture();
    this.input.on('pointerupoutside', reset);
    const hide = () => {
      this.resetGesture();
      if (!this.ended && !this.paused && !this.adBusy && !this.waitingForOrder) this.openPause();
    };
    this.game.events.on('hidden', hide);
    this.game.events.on('blur', reset);
    this.scale.on('resize', reset);
    this.events.once('shutdown', () => {
      this.game.events.off('hidden',hide);
      this.game.events.off('blur', reset);
      this.scale.off('resize', reset);
    });
    if (this.scrollable) {
      this.input.on('wheel', (p, over, dx, dy) => {
        if (this.ended || this.paused || this.adBusy || this.pinch || over.length || !dy) return;
        if (!this.inBattleArea(this.hudPoint(p))) return;
        this.resetGesture();
        const factor = Math.exp(-Phaser.Math.Clamp(dy, -120, 120) * .00135);
        this.setMapZoom(this.mapZoom * factor, this.mapPoint(p), p);
      });
    }
  }

  resetGesture() {
    if (this.drag) this.cancelDrag();
    this.pan = this.pinch = this.glide = this.lastPointer = null;
  }

  inBattleArea(hp) {
    return hp.x >= 0 && hp.x <= W && hp.y >= this.hudTop && hp.y <= this.hudBottom;
  }

  // 手势事件可能先于本帧相机矩阵刷新，按当前 scroll/zoom 换算落点。
  mapPoint(p) {
    if (!this.scrollable) return this.worldPoint(p);
    const cam = this.cameras.main;
    return {
      x: cam.scrollX + cam.width / 2 + (p.x - cam.x - cam.width / 2) / cam.zoom,
      y: cam.scrollY + cam.height / 2 + (p.y - cam.y - cam.height / 2) / cam.zoom,
    };
  }

  pinchPair() {
    const a = this.input.pointer1, b = this.input.pointer2;
    if (!a?.isDown || !b?.isDown) return null;
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dist: Math.max(1, Math.hypot(a.x-b.x, a.y-b.y)) };
  }

  onDown(pointer) {
    if (this.ended || this.paused || this.adBusy) return;
    const hp = this.hudPoint(pointer);
    if (!this.inBattleArea(hp)) return;
    this.cameras.main.panEffect.reset();
    const pair = this.scrollable && this.pinchPair();
    if (pair) {
      this.resetGesture();
      this.closePanel();
      this.pinch = { focus: this.mapPoint(pair), dist: pair.dist, startZoom: this.mapZoom };
      return;
    }
    if (this.drag || this.pan) return;
    this.lastPointer = pointer;
    const wp = this.mapPoint(pointer);
    const overview = this.isOverview();
    const c = overview ? null : this.cityAt(wp.x, wp.y, 11, true);
    if (!this.skillMode) this.closePanel();

    // 短按与拖动共用同一触点。用设计分辨率判定抖动，缩放地图不改变手感。
    const start = { id: pointer.id, sx: hp.x, sy: hp.y, moved: false };
    if (c && !this.skillMode) cue('select');
    if (!this.skillMode && c?.owner === this.world.player) {
      this.drag = { ...start, sources: [c.id], px: wp.x, py: wp.y, hover: null, startTime:this.time.now };
      for(const o of this.hintObjs) o.setVisible(false);
      this.computeTargets();
      this.renderDrag();
    } else {
      this.pan = { ...start, lx: pointer.x, ly: pointer.y, time: pointer.event.timeStamp,
        vx: 0, vy: 0, tapCity: c, tapWorld: wp };
    }
  }

  onMove(pointer) {
    if (this.paused || this.ended || this.adBusy) return;
    if (this.pinch) {
      const pair = this.pinchPair();
      if (!pair) return;
      const { dist, startZoom, focus } = this.pinch;
      this.setMapZoom(startZoom * pair.dist / dist, focus, pair);
      return;
    }
    const gesture = this.pan || this.drag;
    if (gesture?.id !== pointer.id) return;
    if (!pointer.isDown) { this.resetGesture(); return; }
    this.lastPointer = pointer;
    const hp = this.hudPoint(pointer);
    if (!gesture.moved && Math.hypot(hp.x - gesture.sx, hp.y - gesture.sy) < 8) return;
    gesture.moved = true;
    if (this.drag) {
      this.trackOrder(pointer, hp);
    } else if (this.scrollable) {
      const cam = this.cameras.main;
      const p = this.pan;
      const dx = (p.lx - pointer.x) / cam.zoom, dy = (p.ly - pointer.y) / cam.zoom;
      cam.scrollX = cam.clampX(cam.scrollX + dx);
      cam.scrollY = cam.clampY(cam.scrollY + dy);
      const elapsed = Math.max(8, pointer.event.timeStamp - p.time);
      p.vx = p.vx * .45 + dx * 550 / elapsed;
      p.vy = p.vy * .45 + dy * 550 / elapsed;
      p.lx = pointer.x;
      p.ly = pointer.y;
      p.time = pointer.event.timeStamp;
    }
  }

  trackOrder(pointer, hp) {
    const d = this.drag;
    const wp = this.mapPoint(pointer);
    d.px = wp.x;
    d.py = wp.y;
    d.outside = !this.inBattleArea(hp);
    const hit = !d.outside && this.cityAt(wp.x, wp.y, 16, true);
    const next = hit && hit.id !== d.sources[0] ? hit : null;
    if (next!==d.hover) d.targetTime=this.time.now;
    d.hover=next;
    // 悬停时可以吸附到字牌，但要经过球体才把友军加入合攻，避免扫到邻城。
    if (d.hover?.owner === this.world.player && !d.sources.includes(hit.id) &&
      Math.hypot(hit.x - wp.x, hit.y - wp.y) < this.cityRadius(hit) + 4 / this.mapZoom) {
      d.sources.push(hit.id);
      cue('link');
      this.computeTargets();
      this.fxRing(hit.x, hit.y, 0xffe250);
    }
  }

  onUp(pointer) {
    if (this.pinch || pointer.wasCanceled || this.paused || this.ended || this.adBusy) {
      this.resetGesture();
      return;
    }
    const gesture = this.pan || this.drag;
    if (gesture?.id !== pointer.id) return;
    const hp = this.hudPoint(pointer);
    if (!this.inBattleArea(hp)) { this.resetGesture(); return; }
    const moved = gesture.moved || Math.hypot(hp.x - gesture.sx, hp.y - gesture.sy) >= 8;
    if (this.pan) {
      const pan = this.pan;
      this.pan = null;
      if (!moved) {
        if (this.isOverview()) this.setMapZoom(this.battleZoom(), pan.tapWorld);
        else if (this.skillMode) this.castSkillAt(pan.tapCity);
        else if (pan.tapCity) this.showPanel(pan.tapCity);
      } else if (this.scrollable && pointer.event.timeStamp - pan.time < 75) {
        const speed = Math.hypot(pan.vx, pan.vy) * this.mapZoom;
        if (speed > 200) {
          const k = Math.min(1, 1400 / speed);
          this.glide = { x: pan.vx * k, y: pan.vy * k };
        }
      }
      return;
    }
    const d = this.drag;
    if (moved) this.trackOrder(pointer, hp);
    this.cancelDrag();
    if (!moved) {
      this.showPanel(this.world.cities[d.sources[0]]);
      return;
    }
    const target = d.hover;
    if (!target) return;
    const w = this.world;
    let sent = 0;
    for (const id of d.sources) {
      if (id === target.id) continue;
      const a = w.orderRatio(w.player, id, target.id, this.dispatchRatio);
      if (a) sent += a.count;
    }
    if (sent > 0) {
      cue('send');
      this.fxRing(target.x, target.y, 0xffce36);
      this.buzz('light');
      this.waitingForOrder = false;
      this.advanceHint('send');
    } else {
      const reachable = d.sources.some(id => w.canOrder(w.player, id, target.id));
      const full = target.owner === w.player && !w.reinforcementRoom(target);
      this.floatText(target.x, target.y - 52, !reachable ? '无法到达' : full ? '驻军已满' : '兵力不足', '#ffccc0');
    }
  }

  cancelDrag() {
    this.drag = null;
    this.dragG.clear();
    this.overlayG.clear();
    this.reaction.setVisible(false);
    this.orders.show(false);
    for(const o of this.hintObjs || []) o.setVisible(true);
  }

  computeTargets() {
    const w = this.world;
    this.drag.revision=this.painter.revision;
    this.drag.paths=new Map();
    this.validTargets = new Set();
    for (const c of w.cities) {
      const paths=new Map();
      for (const s of this.drag.sources) {
        if (s===c.id) continue;
        const path=w.canOrder(w.player,s,c.id);
        if(path) paths.set(s,path);
      }
      if(paths.size) this.validTargets.add(c.id);
      this.drag.paths.set(c.id,paths);
    }
  }

  renderDrag() {
    const g = this.dragG, o = this.overlayG;
    g.clear();
    o.clear();
    const d = this.drag;
    if (!d) return;
    this.reaction.setVisible(false);
    if (d.revision!==this.painter.revision) this.computeTargets();
    const display = d.moved || this.time.now-d.startTime>140;
    this.orders.show(display);
    if(d.outside) { this.orders.update(d,0,false,true); return; }
    const w = this.world;
    const u = 1 / this.mapZoom;
    const pulse = 2 + 2 * Math.sin(this.time.now / 105);
    for (const id of this.validTargets) {
      if (!this.cityViews[id].cont.visible || d.sources.includes(id) || id === d.hover?.id) continue;
      const c = w.cities[id];
      const radius=this.cityRadius(c)+9*u;
      const friend=c.owner===w.player;
      if (friend && !w.reinforcementRoom(c)) continue;
      o.lineStyle(8*u,friend?0x04b797:0xff922d,.85).strokeCircle(c.x,c.y,radius);
      o.lineStyle(3*u,0xfffbe2,.98).strokeCircle(c.x,c.y,radius+3*u);
    }
    for (const id of d.sources) {
      const c = w.cities[id];
      const r = this.cityRadius(c) + (9 + pulse) * u;
      o.lineStyle(9*u,0xfda514,.46).strokeCircle(c.x,c.y,r);
      o.lineStyle(4*u,0xffffa8).strokeCircle(c.x,c.y,r);
    }
    const target = d.hover;
    const room = target?.owner === w.player ? w.reinforcementRoom(target) : Infinity;
    let total = 0, reachable = false, travel = 0;
    for (const id of d.sources) {
      const src = w.cities[id];
      if (id === target?.id || src.owner !== w.player) continue;
      const path = target && d.paths.get(target.id)?.get(id);
      const inset = this.cityRadius(src) + 7 * u;
      if (path || !target) {
        const count = Math.min(this.sendCount(src), room-total);
        total += count;
        if (path) {
          reachable = true;
          if (!count) continue;
          travel = Math.max(travel,w.travelTime(path));
          const pts = path.map(ci => [w.cities[ci].x,w.cities[ci].y]);
          this.drawArrow(g,pts,target.owner===w.player?0x04c797:0xff9810,inset,this.cityRadius(target)+11*u);
        } else if (d.moved) {
          this.drawArrow(g,[[src.x,src.y],[d.px,d.py]],0xffb11b,inset,0);
        }
      } else {
        this.drawArrow(g,[[src.x,src.y],[target.x,target.y]],0xff5853,inset,this.cityRadius(target)+11*u);
      }
    }
    if (target) {
      const color = !total ? 0xff4a3b : target.owner===w.player ? 0x00cc93 : 0xff990a;
      const r = this.cityRadius(target) + (10 + pulse) * u;
      o.fillStyle(color,.34).fillCircle(target.x,target.y,r+12*u);
      o.lineStyle(12*u,0xfffff5).strokeCircle(target.x,target.y,r);
      o.lineStyle(6*u,color).strokeCircle(target.x,target.y,r);
      for(let i=0;i<4;i++) {
        const t=i*Math.PI/2+this.time.now*.001;
        const x=target.x+Math.cos(t)*(r+1*u),y=target.y+Math.sin(t)*(r+1*u);
        o.fillStyle(0xfffcee).fillCircle(x,y,6*u).fillStyle(color).fillCircle(x,y,3*u);
      }
      if (total) {
        const help=target.owner===w.player, age=this.time.now-d.targetTime;
        const size=(help?36:34)*u*(1+.19*Math.sin(age*.021)*Math.exp(-age/180));
        const side=this.cityViews[target.id].flagObj?.visible ? -1 : 1;
        this.reaction.setTexture(reaction(this,help)).setDisplaySize(size,size)
          .setPosition(target.x+side*r*.79,target.y-r*.82-(4+Math.sin(age*.009)*4)*u)
          .setAngle(side*(help?16:-19)).setVisible(true);
      }
    }
    if (display) this.orders.update(d,total,reachable,false,travel);
  }

  drawArrow(g, pts, color, startInset, endInset) {
    const u = 1 / this.mapZoom;
    // 分段留出中转城的圆心。短边在低倍缩放时也不能反向。
    for (let i=1; i<pts.length; i++) {
      const [x,y] = pts[i-1], [tx,ty] = pts[i];
      const len = Math.hypot(tx-x,ty-y);
      const start = i === 1 ? startInset : 28*u;
      const end = i === pts.length-1 ? endInset : 28*u;
      const room = len - start - end;
      if (room < 6*u) continue;
      const dx = (tx-x)/len, dy = (ty-y)/len;
      const head = Math.min(23*u,room*.72);
      const ax = x + start*dx, ay = y + start*dy;
      const bx = tx - (end+head*.6)*dx, by = ty - (end+head*.6)*dy;
      const tip = { x: tx - end*dx, y: ty - end*dy };
      const baseX = tip.x - head*dx, baseY = tip.y - head*dy;
      const shape = [tip,
        {x:baseX+dy*head*.62, y:baseY-dx*head*.62},
        {x:baseX-dy*head*.62, y:baseY+dx*head*.62}];
      const weight = Math.min(1,room/(27*u));
      for (const [width,tint,alpha] of [[22,0xffbd1d,.4],[15,0xfffdeb,1],[9,color,1]]) {
        g.lineStyle(width*u*weight,tint,alpha).lineBetween(ax,ay,bx,by);
      }
      for (let j=(this.time.now/8)%30; j < (room-head)/u; j+=30) {
        const px = ax + dx*j*u, py = ay + dy*j*u;
        g.lineStyle(3*u,0xfff5be).lineBetween(px-dy*4*u,py+dx*4*u,px+dy*4*u,py-dx*4*u);
      }
      g.lineStyle(6*u*weight,0xfffdeb).strokePoints(shape,true,true);
      g.fillStyle(color).fillPoints(shape,true);
    }
  }

  // ---------- 城池面板（信息 / 升级，画在 HUD 层保证缩放时字号稳定） ----------

  showPanel(c) {
    this.closePanel();
    const w = this.world;
    const effType = w.effectiveType(c);
    const t = CITY_TYPES[effType];
    const own = c.owner === w.player;
    const canUpgrade = own && this.features.upgrade;
    const pw = 432;
    const ph = canUpgrade ? 286 : 235;
    const sp = this.worldToHud(c.x, c.y);
    const px = Phaser.Math.Clamp(sp.x, pw / 2 + 10, W - pw / 2 - 10);
    const r = this.cityRadius(c)*this.mapZoom;
    const above = sp.y - r*1.65 - 36 - ph >= this.hudTop;
    let py = sp.y + (above ? -1 : 1)*(r*1.65+30+ph/2);
    py = Phaser.Math.Clamp(py, this.hudTop + ph / 2 + 6, this.hudBottom - ph / 2 - 6);

    const cont = this.toHud(this.add.container(px, py).setDepth(130));
    const top = -ph/2;
    const g = this.add.graphics();
    const tipX = Phaser.Math.Clamp(sp.x-px, 42-pw/2, pw/2-42);
    const tipY = (above ? 1 : -1)*ph/2;
    g.fillStyle(0x39263d).fillTriangle(tipX-23,tipY*.9,tipX+23,tipY*.9,tipX,tipY+(above?29:-24));
    g.fillStyle(0xffc945).fillTriangle(tipX-19,tipY*.9,tipX+19,tipY*.9,tipX,tipY+(above?23:-18));
    creamPanel(g,-pw/2,top,pw,ph);
    g.fillStyle(0x09595b).fillRoundedRect(-196,top+19,392,58,16);
    g.fillStyle(this.colorOf(c.owner)).fillRoundedRect(-188,top+25,72,46,12);
    g.lineStyle(2,0xfff4b2).strokeRoundedRect(-188,top+25,72,46,12);
    const label = (x,y,str,size,color,edge) => text(this,x,top+y,str,{
      fontSize:size+'px',fontStyle:'bold',color,resolution:2,stroke:edge,strokeThickness:edge?4:0,
    }).setOrigin(.5);
    const tag=label(-152,48,c.wild?'野城':this.nameOf(c.owner),25,'#fff9ed','#352237');
    const title=label(-31,48,c.name,32,'#fff9dc','#102843');
    const type=label(120,48,`${this.theme.typeNames[effType]} Lv.${c.level}`,22,'#ffe492');
    const count=label(-92,102,'',25,'#243450');
    const defense=label(107,102,`城防 ×${t.def}`,24,'#804325');
    g.fillStyle(0xe3d5b8).fillRoundedRect(-174,top+123,348,12,6);
    const meter=this.add.graphics();
    const economy=c.wild ? `独立自守   每秒补兵 ${w.prodOf(c).toFixed(2)}`
      : c.owner===NEUTRAL ? `中立不产兵   攻下赏 ${t.bounty}${this.theme.gold}`
      : `每秒 +${w.prodOf(c).toFixed(1)} 兵     +${t.gold} ${this.theme.gold}`;
    const body=label(0,158,economy,22,'#475068');
    cont.add([g,tag,title,type,count,defense,meter,body]);
    const shield = this.toHud(this.add.zone(px,py,pw,ph).setDepth(130).setInteractive());
    shield.on('pointerdown',(p,x,y,e)=>e.stopPropagation());
    this.panel = { cont, shield, count, meter, btn:null, cost:null, city:c, owner:c.owner, level:c.level };
    if (!canUpgrade) {
      const hint = text(this,0,top+196,own?'第 2 关解锁城池升级':'',{
        fontSize:'23px',fontStyle:'bold',color:'#a34119',
      }).setOrigin(.5);
      cont.add(hint);
      if (!own) this.panel.hint = hint;
      this.refreshPanelButton();
    }
    if (canUpgrade) {
      const cost = w.upgradeCost(c);
      const btn = this.toHud(button(this, px, py + ph / 2 - 64, 360, 80, {
        label: cost === null ? '已满级' : `升至 Lv.${c.level + 1}  ·  ${cost}${this.theme.gold}`,
        sub: cost === null ? '' : '提高产兵速度和驻军上限',
        fontSize: 26, subSize: 18,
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
    if (!p) return;
    if (p.owner !== p.city.owner || p.level !== p.city.level) return this.closePanel();
    const w=this.world, c=p.city;
    const troops=Math.floor(c.troops), cap=w.capOf(c);
    const reserved=cap-w.reinforcementRoom(c);
    if (p.troops!==troops || p.reserved!==reserved) {
      p.troops=troops;
      p.reserved=reserved;
      p.count.setText(`驻军 ${troops}/${cap}`);
      const y=p.count.y+21;
      p.meter.clear();
      if (reserved>troops) p.meter.fillStyle(0xffba39).fillRoundedRect(-174,y,348*reserved/cap,12,Math.min(6,174*reserved/cap));
      if (troops>0) p.meter.fillStyle(0x069580).fillRoundedRect(-174,y,348*troops/cap,12,Math.min(6,174*troops/cap));
    }
    if (p.hint) {
      const need = Math.floor(p.city.troops * this.world.typeOf(p.city).def) + 1;
      if (need !== p.need) p.hint.setText(`此刻攻下约需 ${need} 兵`);
      p.need = need;
    }
    if (!p?.btn) return;
    const ok = p.cost !== null && this.world.faction(this.world.player).gold >= p.cost;
    if (p.ok === ok) return;
    p.ok = ok;
    p.btn.draw(ok ? 'orange' : 'muted');
    if (p.cost !== null) p.btn.sub.setText(ok ? '提高产兵速度和驻军上限' : `${this.theme.gold}不足`);
  }

  doUpgrade(id) {
    const c = this.world.cities[id];
    if (this.world.upgrade(this.world.player, id)) this.showPanel(c);
    else if (this.world.upgradeCost(c) !== null) this.floatText(c.x, c.y - 52, `${this.theme.gold}不够`, '#ff8a80');
  }

  closePanel() {
    if (!this.panel) return;
    this.panel.cont.destroy();
    this.panel.shield.destroy();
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
    if (this.isOverview()) this.centerOnCapital();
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
    this.saveLocalProgress();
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
      this.banner.setVisible(true);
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
      this.saveLocalProgress();
    }
  }

  // ---------- HUD ----------

  showObjective() {
    if (this.ended || this.modal || this.paused) return;
    this.cancelDrag();
    this.closePanel();
    this.paused = true;
    const first = this.stageId === 'stage1';
    this.modal = showModal(this,{
      title: this.level.title,
      lines:[...(first ? ['攻下戴王冠的中山国都城。','拖向己方城池可以增援。']
        : ['攻下魏、韩两国的都城。','轻点己方城池，用金币升级。']),
        '拖过多座己方城池，再拖向敌城合攻。','点「出兵」可在 50% 和 80% 间切换。'],
      buttons:[{label:'继续作战',primary:true,onClick:()=>{
        this.modal.destroy();this.modal=null;this.paused=false;
      }}],
    });
  }

  buildHud() {
    const plate = stickerFrame(this,H);
    this.goldIcon=plate.coin;
    const safe = this.toHud(this.add.graphics().setDepth(99));
    const heading = (x,y,caption,size=35) => this.toHud(text(this,x,y,caption,{
      fontSize:size+'px',fontStyle:'bold',color:'#fffef3',resolution:2,stroke:'#102439',strokeThickness:6,
    }).setOrigin(.5).setShadow(1,3,'#15233788',2).setDepth(101));
    const country = this.nameOf(this.world.player)+'国';
    const name = heading(165,39,country,country.length>2 ? 28 : 35);
    // 微信右上角胶囊占用一行。把关卡名与剩余敌国放在同一行的左侧，不挤占战场。
    this.chapterBar=null;
    const mini=globalThis.__LIEGUO_MINIGAME__, cap=mini?.capsule;
    if (cap?.left && cap?.height) {
      const bg=this.add.graphics();
      bg.fillStyle(0x093855,.87).fillRoundedRect(0,-29,423,58,29);
      bg.lineStyle(3,0xffe287).strokeRoundedRect(0,-29,423,58,29);
      bg.fillStyle(0xb84423).fillRoundedRect(5,-24,113,48,24);
      const part=(x,str,col)=>text(this,x,0,str,{fontStyle:'bold',fontSize:'25px',color:col}).setOrigin(.5);
      const tag=part(62,this.duel?'好友局':'第 '+this.stageMeta.num+' 关','#fff9ba');
      this.foesLeft=part(344,'','#ffde75');
      this.chapterBar=this.toHud(this.add.container(0,0,[bg,tag,part(194,this.stageMeta.name,'#ffffff'),this.foesLeft]).setDepth(101));
    }
    this.clockText = heading(W/2,this.duel?20:36,'0:00',this.duel?30:36);
    const goal=this.duel ? heading(W/2,53,'好友 '+fmtTime(this.duel.seconds),22) : null;
    this.goldText = heading(W-56,39,'').setOrigin(1,.5);
    this.mapHint = heading(W/2,0,'点按地图，放大作战',26).setVisible(false);
    this.shareG = this.toHud(this.add.graphics().setDepth(101));
    this.lastSecond=-1;
    this.shareKey = '';
    const by=1209;
    const control=(x,w,label,action,onClick)=>{
      const b=this.toHud(button(this,x,by,w,88,{label,variant:'bare',onClick}).setDepth(102));
      stickerAction(b,action);
      return b;
    };
    const primary = this.features.fire
      ? control(143,232,'火攻','fire',()=>this.onSkill('fire'))
      : control(143,232,'本关目标','objective',()=>this.showObjective());
    this.ratioBtn=control(363,174,'50%','ratio',()=>this.toggleRatio());
    this.pauseBtn=control(516,100,'','pause',()=>this.openPause());
    this.speedBtn=control(635,110,'×1','speed',()=>this.toggleSpeed());
    const controls=[primary,this.ratioBtn,this.pauseBtn,this.speedBtn];
    this.orders=orderDock(this,controls);
    this.skillButtons={};
    if (this.features.fire) {
      const cdG=this.toHud(this.add.graphics().setDepth(104));
      this.skillButtons.fire={btn:primary,cdG,x:143,y:by,w:232,h:88,lastState:''};
    }
    const ribbon=this.add.graphics();
    ribbon.fillStyle(0x9b3514,.96).fillRoundedRect(-199,-26,398,52,26);
    ribbon.lineStyle(3,0xffefaf).strokeRoundedRect(-199,-26,398,52,26);
    const tip=text(this,19,0,'点城火攻，点空白取消',{
      fontSize:'25px',fontStyle:'bold',color:'#fff5cf',stroke:'#682512',strokeThickness:4
    }).setOrigin(.5);
    this.banner=this.toHud(this.add.container(W/2,0,[ribbon,
      this.add.image(-152,0,'royal-items',5).setDisplaySize(44,44),tip
    ]).setDepth(125).setVisible(false));
    const fixed=[plate.upper,plate.king,plate.coin,name,this.clockText,this.goldText,this.shareG].map(o=>[o,o.y]);
    if (goal) fixed.push([goal,goal.y]);
    this.placeBattleHud=()=>{
      safe.clear().fillStyle(0x072e3d).fillRect(0,H+this.bottomOffset-2,W,362);
      plate.upper.safeSky?.setY(this.topOffset+2);
      if (this.chapterBar) {
        const px=this.scale.width/(mini.info.windowWidth*this.baseZoom);
        const room=(cap.left-12)*px-(this.scale.width/this.baseZoom-W)/2;
        const k=Math.min(1,cap.height*px/62,(room-18)/423);
        this.chapterBar.setVisible(k>.72).setScale(Math.max(.1,k))
          .setPosition(18,this.topOffset-(cap.height/2+5)*px);
      }
      this.mapHint.setY(this.hudTop+50);
      for(const [o,y] of fixed) o.setY(this.topOffset+y);
      plate.lower.setY(H-95+this.bottomOffset);
      this.orders.dock.setY(by+this.bottomOffset);
      for (const b of controls){
        b.container.setY(by+this.bottomOffset);
        b.zone.setY(by+this.bottomOffset);
      }
      if (this.skillButtons.fire) this.skillButtons.fire.cdG.setY(this.bottomOffset);
      this.banner.setY(this.hudBottom-86);
    };
    this.placeBattleHud();
    attachUnlockCorner(this,()=>this.toast('已解锁全部关卡'));
  }

  // ---------- 本地存档 ----------

  saveLocalProgress(fallen = this.lastFallen) {
    if (!this.features.save || this.restoreFailed || this.ended || this.world.result) return false;
    if (!this.world.faction(this.world.player)?.alive) return false;
    this.lastFallen = fallen;
    this.lastSavedTime = this.world.time;
    const snap=this.world.snapshot();
    snap.boosts={freeFire:this.freeFire,fireUsed:this.fireAdUsed,revived:this.reviveUsed};
    const saved=saveCampaign(this.world.player, snap, fallen, this.stageCoins, this.stageId);
    if (!saved && !this.saveFailed) this.toast('存储空间不足或不可用，进度暂未保存',3000);
    this.saveFailed=!saved;
    return saved;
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
      if (!hasSave) { this.scene.restart({ stageId: this.stageId, player: this.playerId, duel:this.duel }); return; }
      this.modal.destroy();
      this.modal = showModal(this, {
        title: '重新开始？', tone: 'red',
        lines: [`${this.stageMeta.name}从头打起，当前进度会被覆盖。`],
        buttons: [
          { label: '确认重新开始', variant: 'danger', onClick: () => this.scene.restart({ stageId: this.stageId, player: this.playerId }) },
          ['取消', () => { this.modal.destroy(); this.modal = null; this.openPause(); }],
        ],
      });
    };
    const buttons = [{ label: '继续征战', primary: true, onClick: resume }];
    if (hasSave) {
      buttons.push(['保存当前进度', () => {
        this.toast(this.saveLocalProgress() ? '已保存到本地' : '保存失败，请检查本机存储空间');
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
      title: this.duel?'好友挑战':'暂歇片刻', tone: 'plain',
      switches:feedbackSwitches(this),
      stats: [['用时',fmtTime(this.world.time)],['城池',this.world.citiesOf(this.world.player).length],['天下',this.sharePct()+'%']],
      lines: this.duel ? ['好友用时 '+fmtTime(this.duel.seconds)+' · 挑战局不覆盖主线存档'] :
        [this.orderSummary(), ...(hasSave ? [this.saveFailed?'进度未能保存，请检查本机存储':'剩余 '+(this.enemyCount()-this.deadCount())+' 个敌国 · 已开启自动存档'] : [])],
      buttons,
    });
  }

  toggleSpeed() {
    this.speed = this.speed === 1 ? 2 : 1;
    this.speedBtn.label.setText(`×${this.speed}`);
    this.speedBtn.label.setColor(this.speed===2 ? '#ffe23a' : '#fffbe1');
    this.buzz();
  }

  toggleRatio() {
    if (this.paused || this.ended || this.drag || this.adBusy) return;
    const assault = this.dispatchRatio === SEND_RATIO;
    this.dispatchRatio = assault ? ASSAULT_RATIO : SEND_RATIO;
    this.ratioBtn.label.setText(Math.round(this.dispatchRatio*100)+'%');
    this.ratioBtn.draw(assault);
    this.buzz();
  }

  refreshHud() {
    const w = this.world;
    const me = w.faction(w.player);
    const coins = Math.floor(me.gold);
    if (String(coins)!==this.goldText.text) {
      this.goldText.setText(String(coins)).setFontSize(coins>=10000 ? 26 : 35);
    }
    if (this.lastSecond !== Math.floor(w.time)) {
      this.lastSecond=Math.floor(w.time);
      this.clockText.setText(fmtTime(w.time));
      if (this.duel) this.clockText.setColor(w.time>=this.duel.seconds?'#ffbf89':'#a2ffb1');
    }
    if (this.shareKey !== this.painter.revision) {
      this.shareKey = this.painter.revision;
      if (this.chapterBar) this.foesLeft.setText('敌国 '+(this.enemyCount()-this.deadCount())+'/'+this.enemyCount());
      const counts=w.shares(), g=this.shareG;
      g.clear();
      let x=120;
      for (const id of [...this.level.factions.map(f=>f.id),NEUTRAL]) {
        const sw=538*(counts.get(id)||0)/w.cities.length;
        if (!sw) continue;
        g.fillStyle(this.colorOf(id)).fillRect(x,72,sw,10);
        x+=sw;
      }
      g.fillStyle(0xffffff,.4).fillRect(120,72,538,2);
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
        const choosing=this.skillMode===kind;
        const ad=state==='ad';
        const caption=choosing ? '取消火攻' : cd>0 ? Math.ceil(cd)+' 秒' :
          this.freeFire ? '免费火攻' : ad ? '▶  免费' : '火攻 '+s.cost;
        b.btn.label.setText(caption);
        b.btn.draw(choosing || ad || this.freeFire ? 0x8b3a1a : 0x5a4330);
        b.btn.container.setAlpha(cd>0 || (!afford&&!ad) ? .76 : 1);
        if(cd>0) {
          b.cdG.fillStyle(0x672517,.85).fillRoundedRect(b.x-66,b.y+22,152,7,3);
          b.cdG.fillStyle(0xfff783).fillRoundedRect(b.x-66,b.y+22,Math.max(6,152*(1-cd/s.cooldown)),7,3);
        }
      }
    }
    this.refreshPanelButton();
  }

  // ---------- 事件表现 ----------

  orderSummary() {
    const o=dailyOrder();
    return o.done ? `今日军令已完成 · 已领 ${o.reward} 刀币`
      : `今日军令 · 攻城 ${o.count}/${o.goal}   奖励 ${o.reward} 刀币`;
  }

  handleEvents() {
    const w = this.world;
    if (!w.events.length) return;
    const evs = w.events;
    w.events = [];
    let repaint = false;
    const kills = [];
    let progress = null;
    for (const e of evs) {
      switch (e.type) {
        case 'capture':
          if (e.to===w.player && !w.isCapitalOf(w.cities[e.city],e.from)) cue('capture');
          else if (e.from===w.player && !w.result) cue('loseCity');
          repaint = true;
          this.battleFx.play(e);
          if (e.to===w.player) {
            this.advanceHint('capture');
            progress = recordConquest() || progress;
            if (progress?.done) this.orderReward = progress.reward;
          }
          break;
        case 'fall':
          repaint = true;
          this.fxFall(e);
          if (e.by === w.player) kills.push(e.faction);
          break;
        case 'send':
        case 'reinforce': this.battleFx.play(e); break;
        case 'clash':
          if (e.a===w.player || e.b===w.player) cue('hit');
          this.battleFx.play(e); break;
        case 'fire':
        case 'repelled':
        case 'upgrade':
          if (e.owner===w.player || w.cities[e.city]?.owner===w.player) cue(e.type==='repelled'?'hit':e.type);
          this.battleFx.play(e); break;
        case 'end': this.onEnd(e.result); break;
        case 'revive':
          repaint = true;
          for (const id of e.cities) this.battleFx.play({type:'revive', city:id});
          break;
        default: break;
      }
    }
    if (repaint) this.painter.paint();
    const gain = COINS.perKill * kills.length;
    if (gain) {
      addCoins(gain);
      this.stageCoins += gain;
      this.fireAdUsed = false;
      this.reviveUsed = false;
    }
    if (repaint && this.features.save && !w.result) this.saveLocalProgress(kills[kills.length-1]);
    if (w.result || (!gain && !progress)) return;
    if (gain || progress?.done) {
      this.buzz('medium');
      cue(gain?'fall':'reward');
    }
    // 捷报不拦截触摸，不打断下一道军令。
    const victory = gain ? (kills.length===1 ? `灭${this.nameOf(kills[0])}国` : `连灭 ${kills.length} 国`) : '';
    const award = gain + (progress?.done ? progress.reward : 0);
    const headline = [victory, progress?.done ? '军令达成' : ''].filter(Boolean).join(' · ') || '今日军令';
    const detail = award ? `刀币 +${award}` : `攻城 ${progress.count}/${progress.goal}`;
    this.toastObj?.destroy();
    this.victoryNotice?.destroy();
    this.victoryNotice = victoryRibbon(this,headline,detail,!!award);
  }

  buzz(type = 'light') {
    if (this.vibrateOn) Platform.vibrate(type);
  }

  fxFall(e) {
    const w = this.world;
    const f = w.faction(e.faction);
    if (e.faction !== w.player && e.by !== w.player && !this.victoryNotice && !w.result) {
      this.toast(`${this.nameOf(e.by)}灭${f.short}`, 1600);
    }
    if (e.by===w.player || e.faction===w.player) this.cameras.main.shake(160, .003);
  }

  fxRing(x, y, color) {
    const r = this.toWorld(this.add.circle(x, y, 30).setStrokeStyle(6, color, 1).setDepth(30));
    this.tweens.add({ targets: r, scale: 2.2, alpha: 0, duration: 520, ease: 'Cubic.Out', onComplete: () => r.destroy() });
  }

  floatText(x, y, s, color) {
    const t = this.toWorld(text(this, x, y, s, {
      fontSize: '24px', fontStyle: 'bold', color, stroke: '#1a120b', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(60));
    this.tweens.add({ targets: t, y: y - 40, alpha: 0, duration: 1100, ease: 'Cubic.Out', onComplete: () => t.destroy() });
  }

  toast(s, ms = 1600, big = false) {
    if (this.toastObj) this.toastObj.destroy();
    const t = notice(this,s,ms,this.hudTop+(this.victoryNotice?156:65),big,this.modal?300:140);
    this.toastObj = t;
    t.once('destroy',()=>{ if (this.toastObj === t) this.toastObj = null; });
  }

  // ---------- 关卡引导 ----------

  startHints() {
    const tutorial = this.stageId==='stage1';
    this.waitingForOrder = tutorial && !loadCleared().has('stage1');
    this.hints = this.resumed || (tutorial && !this.waitingForOrder) ? [] : (this.level.hints || []);
    this.hintIdx = -1;
    this.hintObjs = [];
    this.hintWait = null;
    this.pendingTap = null;
    if (!this.paused) this.nextHint();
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
    if (h.kind === 'drag' || h.kind === 'link') {
      const route=h.path.map(id=>w.city(id));
      const a=route[0], b=route[route.length-1];
      if (b.owner===w.player || route.slice(0,-1).some(c=>c.owner!==w.player)) {
        this.nextHint();
        return;
      }
      const g = this.toWorld(this.add.graphics().setDepth(50));
      const inset = v => this.cityRadius(v)+this.cityViews[v.id].cont.scaleX*31;
      for (let i=1;i<route.length;i++) {
        const prev=route[i-1], next=route[i];
        const down = next.y > prev.y;
        this.drawArrow(g, [[prev.x,prev.y],[next.x,next.y]], 0xff9300,
          down ? inset(prev) : this.cityRadius(prev)+8, down ? this.cityRadius(next)+12 : inset(next));
      }
      g.setAlpha(.95);
      const hand = this.toWorld(this.add.image(a.x,a.y,guideHand(this)).setDisplaySize(68,81).setOrigin(.35,.1).setDepth(51));
      const steps=route.length-1;
      this.tweens.add({ targets:hand, progress: {from:0,to:steps},
        duration:steps===1?1200:steps*650, repeat:-1, repeatDelay:360,
        onUpdate:(_,o)=>{
          const i=Math.min(steps-1,Math.floor(o.progress));
          const from=route[i],to=route[i+1],t=o.progress-i;
          o.setPosition(from.x+(to.x-from.x)*t,from.y+(to.y-from.y)*t);
        }
      });
      const label = this.hintLabel(h.text);
      this.hintObjs.push(g, hand, label);
      this.hintWait = 'send';
      if (h.kind==='link') this.time.delayedCall(10000,()=>this.advanceHint('send'));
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
    const label = this.hintLabel('轻点发光的都城，升级加快产兵');
    this.hintObjs.push(ring, label);
    this.hintWait = 'tap';
    this.time.delayedCall(10000, () => this.advanceHint('tap'));
  }

  hintLabel(s) {
    const g=this.add.graphics();
    g.fillStyle(0x204454,.28).fillRoundedRect(-237,-28,474,69,34);
    g.fillStyle(0x086054,.97).fillRoundedRect(-237,-34,474,69,34);
    g.lineStyle(4,0xffde78).strokeRoundedRect(-237,-34,474,69,34);
    const t=text(this,0,0,s,{fontSize:'29px',fontStyle:'bold',color:'#fffbe6',resolution:2}).setOrigin(.5);
    return this.toHud(this.add.container(W/2,this.hudTop+74,[g,t]).setDepth(120));
  }

  advanceHint(kind) {
    if (this.hintWait !== kind) return;
    this.hintWait = null;
    this.clearHint();
    // 第一支部队拿下据点后，才有可串联的第三座城。
    if (kind==='send' && this.hints[this.hintIdx]?.kind==='drag') {
      this.hintWait = 'capture';
      return;
    }
    this.time.delayedCall(kind==='capture' ? 2100 : kind==='send' ? 1500 : 400, () => this.nextHint());
  }

  // ---------- 结算 ----------

  onEnd(result) {
    if (this.ended) return;
    this.ended = true;
    setMusicScene('off');
    cue(result==='win'?'win':'lose');
    this.cancelDrag();
    this.closePanel();
    this.setSkillMode(null);
    this.clearHint();
    this.pendingTap = null;
    this.victoryNotice?.destroy();
    this.toastObj?.destroy();
    this.modal?.destroy();
    this.modal = null;
    this.buzz('heavy');
    if (!this.countedGame) {
      this.countedGame = true;
      updateProfile((p) => { p.games += 1; });
    }
    const me = this.world.player;
    if (result === 'win' && !this.duel) {
      this.finishTime=recordBestTime(this.stageId, this.world.time);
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
    setMusicScene('battle');
    this.saveLocalProgress();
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
    const stats = [['用时',fmtTime(w.time)],['攻占城池',w.stats.captured],['失守城池',w.stats.lost]];
    const lines = [];
    if (this.duel) {
      lines.push('好友用时 '+fmtTime(this.duel.seconds)+' · '+this.stageMeta.name);
      if (win) lines.push(duelVerdict(this.duel.seconds,w.time));
    }
    if (win && this.finishTime) {
      const { previous, best, improved }=this.finishTime;
      if (improved) lines.push('新纪录！比上次最佳快 '+fmtTime(previous-best));
      else if (previous!=null) lines.push('本关最快  '+fmtTime(best));
    }
    if (!win) {
      const attacker=w.capitalOf(me)?.owner;
      lines.push(attacker && attacker!==me ? `${this.nameOf(attacker)}军攻破了你的都城` : '都城失守');
      lines.push(this.stageId==='stage1' && w.stats.captured<2 ? '先攻下灰色城池，再连线合攻' : '敌军逼近时，拖动后方部队增援都城');
    }
    const earnings=totalCoins + this.orderReward;
    const sources=[this.firstClearCoins?'首通':'',this.doubled?'战利翻倍':'',this.orderReward?'军令 +'+this.orderReward:''].filter(Boolean);
    if (!dailyOrder().done) lines.push(this.orderSummary());

    const btns = [];
    if (this.duel) {
      btns.push({label:'再挑战一次',primary:true,onClick:()=>this.scene.restart({stageId:this.stageId,player:me,duel:this.duel})});
      if (win) btns.push({label:'晒战报 · 邀好友',variant:'jade',onClick:()=>showBattleCard(this)});
      btns.push(['返回首页',()=>this.scene.start('Menu')]);
    } else if (win) {
      if (this.stageId === 'stage4') {
        for (const name of this.unlocks) lines.push(`已解锁  ${name}`);
      } else {
        if (this.firstClearCoins && this.stageMeta.nextUnlockDesc) lines.push(this.stageMeta.nextUnlockDesc);
      }

      if (this.features.ads && rewardedAvailable() && !this.doubled && this.stageCoins > 0) {
        btns.push({ label: '看广告：刀币翻倍', ad: true, onClick: () => this.doubleCoins() });
      }
      if (this.stageId === 'stage1' || this.stageId === 'stage2') {
        const nextId = `stage${this.stageMeta.num + 1}`;
        btns.push({ label: `下一关 · ${stageById(nextId).name}`, primary: true, onClick: () => this.leave(() => {
          if (nextId==='stage3' && loadCampaign()) this.scene.start('Stage',{pick:nextId});
          else this.scene.start('Game', { stageId: nextId, player: 'zhao' });
        }) });
      } else if (this.stageId === 'stage3') {
        btns.push({ label: '去选国 · 列国争霸', primary: true, onClick: () => this.leave(() => this.scene.start('Pick', { back: 'Menu' })) });
      } else {
        btns.push({ label: '换一国再来', primary: true, onClick: () => this.leave(() => this.scene.start('Pick', { back: 'Menu' })) });
      }
      btns.push({label:'晒战报 · 邀好友',variant:'jade',onClick:()=>showBattleCard(this)});
      btns.push(['返回首页', () => this.leave(() => this.scene.start('Menu'))]);
    } else {
      if (this.features.ads && rewardedAvailable() && !this.reviveUsed) {
        btns.push({ label: '看广告：援军复活', ad: true, onClick: () => this.revive() });
      }
      const save = this.features.save ? loadCampaign() : null;
      if (save && save.stageId === this.stageId && save.player === me && (save.fallen || save.snap?.time > 0)) {
        const label = `继续战斗 · ${fmtTime(save.snap.time)}`;
        btns.push([label, () => this.scene.restart({ stageId: this.stageId, player: me, resume: true })]);
      } else {
        btns.push(['重新开始本关', () => this.leave(() => this.scene.restart({ stageId: this.stageId, player: me }))]);
      }
      if (this.stageId === 'stage4') {
        btns.push(['重新选国', () => this.leave(() => this.scene.start('Pick', { back: 'Menu' }))]);
      }
      btns.push(['返回首页', () => this.leave(() => this.scene.start('Menu'))]);
    }

    const title = !win ? '此战惜败' : this.duel ?
      (Math.floor(w.time)<this.duel.seconds ? '挑战成功' : '战场告捷')
      : this.stageId === 'stage4' ? this.theme.win : '大获全胜';
    if (!win && !this.duel) {
      const retry=btns.findIndex(b=>Array.isArray(b));
      if (retry>=0) btns[retry]={ label:btns[retry][0], onClick:btns[retry][1], primary:true };
    }
    this.modal = showModal(this, { title, tone: win ? 'gold' : 'red', result:win?'win':'lose', stats, lines, buttons:btns, earnings, rewardDetail:sources.join(' · ') });
  }
}
