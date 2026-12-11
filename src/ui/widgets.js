import { FONT, W, H } from '../config.js';
import { unlockAllStages } from '../save.js';

// 文字清晰度：微信包里 globalThis 是适配层的私有宿主，像素比挂在它的 window 上
export const RES = Math.min(2, globalThis.window?.devicePixelRatio || globalThis.devicePixelRatio || 1);

export function text(scene, x, y, str, style = {}) {
  return scene.add.text(x, y, str, {
    fontFamily: scene.level?.land?.coast ? 'Arial Rounded MT Bold, YouYuan, Microsoft YaHei, sans-serif' : FONT,
    fontSize: '24px',
    color: '#ffffff',
    resolution: RES,
    ...style,
  });
}

// 圆角按钮：容器负责显示，透明 Zone 负责点击（避免容器命中区偏移的问题）
export function button(scene, x, y, w, h, opts) {
  const {
    label, sub = '', fill = 0x5a4330, stroke = 0xe0c58a, color = '#fff3d6', fontSize = 26, onClick,
  } = opts;
  const container = scene.add.container(x, y);
  const g = scene.add.graphics();
  const playful = scene.level?.land?.coast && y > 1100;
  const radius = playful ? 32 : 14;
  const draw = (f = fill, s = stroke) => {
    if (playful) {
      f = x < 340 ? (f === 0x8b3a1a ? 0xe45040 : 0xc15344) : 0x5266ac;
      s = 0xfff3d5;
    }
    g.clear();
    g.fillStyle(0x000000, 0.35).fillRoundedRect(-w / 2 + 2, -h / 2 + 4, w, h, radius);
    g.fillStyle(f, 1).fillRoundedRect(-w / 2, -h / 2, w, h, radius);
    g.lineStyle(3, s, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, radius);
  };
  draw();
  // 有副标题时两行按字号上下错开，避免大字压住副标题
  const labelText = text(scene, 0, sub ? -fontSize * 0.4 : 0, label, { fontSize: `${fontSize}px`, fontStyle: 'bold', color })
    .setOrigin(0.5);
  const subText = text(scene, 0, fontSize * 0.4 + 10, sub, { fontSize: '17px', color: '#e8d6a8' }).setOrigin(0.5);
  if (playful) {
    labelText.setColor('#ffffff').setStroke('#302944', 5).setShadow(1, 3, '#29244280', 2);
    subText.setColor('#fff3db');
  }
  container.add([g, labelText, subText]);
  const zone = scene.add.zone(x, y, w, h).setInteractive({ useHandCursor: true });
  zone.on('pointerdown', (pointer, lx, ly, event) => {
    event?.stopPropagation?.();
    container.setScale(0.95);
    scene.time.delayedCall(90, () => container.setScale(1));
    onClick?.();
  });
  const api = {
    container, zone, g, label: labelText, sub: subText, draw, w, h,
    setDepth(d) { container.setDepth(d); zone.setDepth(d + 1); return api; },
    destroy() { container.destroy(); zone.destroy(); },
  };
  return api;
}

// 菜单类界面的深色底和双线边框
export function backdrop(scene) {
  const g = scene.add.graphics();
  g.fillStyle(0x231a13, 1).fillRect(0, 0, W, H);
  g.lineStyle(2, 0x5a4330, 1).strokeRect(24, 24, W - 48, H - 48);
  g.lineStyle(1, 0x5a4330, 1).strokeRect(34, 34, W - 68, H - 68);
  return g;
}

// 一个国家球：圆 + 高光 + 国名字
export function kingdomBall(scene, x, y, r, color, name) {
  const parts = [
    scene.add.ellipse(x, y + r * 0.82, r * 2.1, r * 0.7, 0x000000, 0.3),
    scene.add.circle(x, y, r, color).setStrokeStyle(3, 0xffffff, 0.95),
    scene.add.ellipse(x - r * 0.3, y - r * 0.42, r * 0.9, r * 0.5, 0xffffff, 0.22),
    text(scene, x, y, name, { fontSize: `${Math.round(r * 0.95)}px`, fontStyle: 'bold', stroke: '#1a120b', strokeThickness: 5 })
      .setOrigin(0.5),
  ];
  return parts;
}

// 设计分辨率固定 720×1280。屏幕比例不同（刘海屏、电脑窗口）时画布用 EXPAND 铺满屏幕，
// 再把主相机视口放在正中，四周露出底色。所有场景在 create() 开头调用。
// 注意：读指针坐标要用 pointer.worldX / worldY（已扣掉视口偏移）。
// 微信右上角胶囊按钮的下沿（换算成游戏坐标）；网页版为 0
function safeTop(scene) {
  const mini = globalThis.__LIEGUO_MINIGAME__;
  const cap = mini?.capsule;
  const ww = mini?.info?.windowWidth;
  if (!cap || !ww || !(cap.bottom > 0)) return 0;
  return (cap.bottom + 6) * (scene.scale.width / ww);
}

// 计算 720×1280 设计区在当前画布中的视口与缩放，供 fitCamera 和大地图双相机复用
export function computeDesignRect(scene) {
  const sw = scene.scale.width;
  const sh = scene.scale.height;
  const top = Math.max(0, Math.min(safeTop(scene), sh * 0.12));
  const room = Math.max((sh - H) / 2, 0);
  if (room >= top) {
    return { vx: Math.max(0, Math.round((sw - W) / 2)), vy: Math.round(room), vw: W, vh: H, zoom: 1 };
  }
  const z = Math.min(1, sw / W, (sh - top) / H);
  const vw = Math.round(W * z);
  const vh = Math.round(H * z);
  return { vx: Math.round((sw - vw) / 2), vy: Math.round(top + (sh - top - vh) / 2), vw, vh, zoom: z };
}

// 把 720×1280 的设计区放在屏幕正中（EXPAND 缩放下多出来的部分留黑边）。
// 微信里设计区顶端不能被胶囊按钮挡住：屏幕不够高时整体略缩小，往下让出胶囊的位置。
export function fitCamera(scene, cam = null) {
  const apply = () => {
    const r = computeDesignRect(scene);
    const c = cam || scene.cameras.main;
    c.setViewport(r.vx, r.vy, r.vw, r.vh);
    c.setZoom(r.zoom);
    c.centerOn(W / 2, H / 2);
  };
  apply();
  scene.scale.on('resize', apply);
  scene.events.once('shutdown', () => scene.scale.off('resize', apply));
}

// 底部飘一条提示，1.6 秒后淡出（对局外的界面用；对局里用 GameScene.toast）
export function toast(scene, s, ms = 1600, y = H - 220) {
  scene.__toast?.destroy();
  const t = text(scene, W / 2, y, s, {
    fontSize: '24px', fontStyle: 'bold', color: '#fff3d6', align: 'center',
    backgroundColor: '#1f160fee', padding: { x: 18, y: 10 },
  }).setOrigin(0.5).setDepth(900);
  scene.__toast = t;
  scene.tweens.add({ targets: t, alpha: 0, delay: ms, duration: 400, onComplete: () => t.destroy() });
  return t;
}

const MODAL_TONES = {
  gold: { border: 0xb8860b, title: '#8b5a00' },
  red: { border: 0x8b1a1a, title: '#8b1a1a' },
  plain: { border: 0x8b6a3e, title: '#3b2a1a' },
};

// 通用弹窗：标题 + 几行说明 + 一列按钮，高度按内容自动算。
// buttons 每项是 [文字, 回调] 或 { label, onClick, ad, primary }：ad 表示看激励视频（前面加 ▶），primary 用醒目色。
// 返回 { destroy, buttons }。
export function showModal(scene, { title, tone = 'gold', lines = [], buttons = [], width = 580, depth = 200 }) {
  const t = MODAL_TONES[tone] || MODAL_TONES.gold;
  const objs = [];
  objs.push(scene.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setDepth(depth).setInteractive());
  const g = scene.add.graphics().setDepth(depth + 1);
  objs.push(g);
  const titleT = text(scene, W / 2, 0, title, { fontSize: title.length > 6 ? '48px' : '60px', fontStyle: 'bold', color: t.title })
    .setOrigin(0.5, 0).setDepth(depth + 2);
  objs.push(titleT);
  const body = lines.length ? text(scene, W / 2, 0, lines.join('\n'), {
    fontSize: '25px', color: '#3b2a1a', align: 'center', lineSpacing: 10, wordWrap: { width: width - 70, useAdvancedWrap: true },
  }).setOrigin(0.5, 0).setDepth(depth + 2) : null;
  if (body) objs.push(body);
  const pad = 40;
  const gap = 26;
  const bh = 66;
  const bgap = 14;
  const items = buttons.map((b) => (Array.isArray(b) ? { label: b[0], onClick: b[1] } : b));
  const ph = pad + titleT.height + (body ? gap + body.height : 0) + gap + items.length * (bh + bgap) - bgap + pad;
  const top = Math.round((H - ph) / 2);
  g.fillStyle(0xefe2c2, 1).fillRoundedRect((W - width) / 2, top, width, ph, 22);
  g.lineStyle(6, t.border, 1).strokeRoundedRect((W - width) / 2, top, width, ph, 22);
  titleT.y = top + pad;
  let y = titleT.y + titleT.height;
  if (body) { body.y = y + gap; y = body.y + body.height; }
  y += gap;
  const made = items.map((it) => {
    const style = it.ad ? { fill: 0x8b3a1a, stroke: 0xffd54a } : it.primary ? { fill: 0x7a4a14, stroke: 0xffd54a } : {};
    const b = button(scene, W / 2, y + bh / 2, 430, bh, {
      label: it.ad ? `▶ ${it.label}` : it.label, fontSize: 26, onClick: it.onClick, ...style,
    }).setDepth(depth + 3);
    objs.push(b);
    y += bh + bgap;
    return b;
  });
  scene.toHud?.(objs);
  return { destroy: () => objs.forEach((o) => o.destroy()), buttons: made, objs };
}

// 刀币显示：一枚金色圜钱 + 数量。返回 { setValue }
export function coinBadge(scene, x, y, amount, depth = 50) {
  const g = scene.add.graphics().setDepth(depth);
  g.fillStyle(0xd4a017, 1).fillCircle(0, 0, 15);
  g.lineStyle(2, 0x7a5a0a, 1).strokeCircle(0, 0, 15);
  g.fillStyle(0x3b2a12, 1).fillRect(-4.5, -4.5, 9, 9);
  const t = text(scene, 0, 0, '', { fontSize: '28px', fontStyle: 'bold', color: '#ffd54a' }).setOrigin(1, 0.5).setDepth(depth);
  const setValue = (n) => {
    t.setText(`刀币 ${n}`);
    t.setPosition(x, y);
    g.setPosition(x - t.width - 24, y);
  };
  setValue(amount);
  return { setValue, text: t, g };
}

// 调试入口：点击左上角 1 次解锁全部关卡（区域位于设置/返回按钮上方，避免误触）
export function attachUnlockCorner(scene, onUnlock) {
  const zone = scene.add.zone(44, 30, 88, 60).setDepth(500).setInteractive({ useHandCursor: true });
  scene.toHud?.(zone);
  zone.on('pointerdown', (p, lx, ly, ev) => {
    ev?.stopPropagation?.();
    unlockAllStages();
    if (onUnlock) onUnlock();
    else toast(scene, '已解锁全部关卡');
  });
  return zone;
}
