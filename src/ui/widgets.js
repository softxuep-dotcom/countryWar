import { FONT } from '../config.js';

export const RES = Math.min(2, globalThis.devicePixelRatio || 1);

export function text(scene, x, y, str, style = {}) {
  return scene.add.text(x, y, str, {
    fontFamily: FONT,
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
  const draw = (f = fill, s = stroke) => {
    g.clear();
    g.fillStyle(0x000000, 0.35).fillRoundedRect(-w / 2 + 2, -h / 2 + 4, w, h, 14);
    g.fillStyle(f, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 14);
    g.lineStyle(3, s, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 14);
  };
  draw();
  // 有副标题时两行按字号上下错开，避免大字压住副标题
  const labelText = text(scene, 0, sub ? -fontSize * 0.4 : 0, label, { fontSize: `${fontSize}px`, fontStyle: 'bold', color })
    .setOrigin(0.5);
  const subText = text(scene, 0, fontSize * 0.4 + 10, sub, { fontSize: '17px', color: '#e8d6a8' }).setOrigin(0.5);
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
  g.fillStyle(0x231a13, 1).fillRect(0, 0, scene.scale.width, scene.scale.height);
  g.lineStyle(2, 0x5a4330, 1).strokeRect(24, 24, scene.scale.width - 48, scene.scale.height - 48);
  g.lineStyle(1, 0x5a4330, 1).strokeRect(34, 34, scene.scale.width - 68, scene.scale.height - 68);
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
