import Phaser from 'phaser';
import { W, H } from './config.js';
import { BootScene } from './scenes/BootScene.js';
import { MenuScene } from './scenes/MenuScene.js';
import { StageScene } from './scenes/StageScene.js';
import { PickScene } from './scenes/PickScene.js';
import { ShopScene } from './scenes/ShopScene.js';
import { GameScene } from './scenes/GameScene.js';

// 微信小游戏：适配层（src/minigame/wechat-adapter.js）先建好屏幕画布和 WebGL 上下文，这里直接交给 Phaser
const mini = globalThis.__LIEGUO_MINIGAME__;

// 画布用 EXPAND 铺满屏幕（微信里屏幕画布总是全屏显示，FIT 会被拉伸变形），
// 各场景再用 fitCamera 把 720×1280 的设计区放在正中。
window.__game = new Phaser.Game({
  loader: { imageLoadType: 'HTMLImageElement' },
  type: mini ? (mini.webgl ? Phaser.WEBGL : Phaser.CANVAS) : Phaser.AUTO,
  audio: { noAudio: true }, // 音效和乐曲共用 audio.js 的单个上下文
  ...(mini ? { canvas: mini.canvas, context: mini.context, customEnvironment: true } : {}),
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: '#083e46',
  scale: {
    mode: Phaser.Scale.EXPAND,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  input: { activePointers: 2 },
  scene: [BootScene, MenuScene, StageScene, PickScene, ShopScene, GameScene],
});
