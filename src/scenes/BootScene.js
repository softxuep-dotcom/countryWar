import Phaser from 'phaser';
import { W, H, VERSION } from '../config.js';
import { Platform } from '../platform.js';
import { loadProfile } from '../save.js';
import { text, backdrop, fitCamera } from '../ui/widgets.js';

// 国内上架要求的健康游戏忠告（适龄提示等评定后再加）
const ADVICE = [
  '抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。',
  '适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。',
].join('\n');

// 启动页：标题 + 进度条 + 健康游戏忠告。没有要加载的资源，进度条只是给忠告留出展示时间。
// 第一次打开直接进新手教学，之后进首页。
export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload() {
    this.load.image('atlas-relief', 'atlas-relief.jpg');
  }

  create() {
    fitCamera(this);
    if (!this.registry.get('platformReady')) {
      this.registry.set('platformReady', true);
      Platform.init();
    }
    backdrop(this);
    text(this, W / 2, 470, '列国', {
      fontSize: '120px', fontStyle: 'bold', color: '#f3e3b5', stroke: '#5a3a1a', strokeThickness: 8,
    }).setOrigin(0.5);
    text(this, W / 2, 580, '拖线出兵 · 灭都即灭国', { fontSize: '32px', color: '#e0c58a' }).setOrigin(0.5);

    const bw = 420;
    const g = this.add.graphics();
    const label = text(this, W / 2, 770, '', { fontSize: '22px', color: '#a8957a' }).setOrigin(0.5);
    const draw = (k) => {
      g.clear();
      g.fillStyle(0x3a2c1f, 1).fillRoundedRect((W - bw) / 2, 720, bw, 14, 7);
      g.fillStyle(0xe0c58a, 1).fillRoundedRect((W - bw) / 2, 720, Math.max(14, bw * k), 14, 7);
      label.setText(`正在加载 ${Math.round(k * 100)}%`);
    };
    draw(0);
    const prog = { k: 0 };
    this.tweens.add({ targets: prog, k: 1, duration: 1100, ease: 'Sine.InOut', onUpdate: () => draw(prog.k), onComplete: () => this.next() });

    text(this, W / 2, 1090, '健康游戏忠告', { fontSize: '22px', fontStyle: 'bold', color: '#c9b48c' }).setOrigin(0.5);
    text(this, W / 2, 1150, ADVICE, { fontSize: '19px', color: '#a8957a', align: 'center', lineSpacing: 8 }).setOrigin(0.5);
    text(this, W / 2, 1232, `v${VERSION}`, { fontSize: '16px', color: '#6f5f48' }).setOrigin(0.5);
    // 微信：game.js 打开的“正在启动”提示在第一帧画出来后关掉
    Platform.loadingStop();
  }

  next() {
    const debug = new URLSearchParams(globalThis.location?.search || '').get('play');
    if (!loadProfile().tutorialSeen && !debug) this.scene.start('Game', { stageId: 'stage1', player: 'zhao' });
    else this.scene.start('Menu');
  }
}
