import Phaser from 'phaser';
import { W, H, VERSION } from '../config.js';
import { Platform } from '../platform.js';
import { loadProfile } from '../save.js';
import { unlockAudio, setAudioOptions, setMusicScene, suspendAudio, resumeAudio } from '../audio.js';
import { bindChallenges } from '../ui/duel.js';
import { text } from '../ui/widgets.js';
import { backdrop, crest, label } from '../ui/lobbyArt.js';

// 国内上架要求的健康游戏忠告（适龄提示等评定后再加）
const ADVICE = [
  '抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。',
  '适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。',
].join('\n');

// 启动页：标题 + 进度条 + 健康游戏忠告。资源加载完成后播放短暂的入场动效。
// 第一次打开直接进新手教学，之后进首页。
export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload() {
    this.load.image('atlas-relief', 'atlas-relief.jpg');
    this.load.image('royal-landscape', 'royal-landscape.jpg');
    this.load.spritesheet('royal-items', 'royal-items.png', { frameWidth: 300, frameHeight: 300 });
  }

  create() {
    setAudioOptions(loadProfile());
    setMusicScene('menu');
    if (!this.registry.get('platformReady')) {
      this.registry.set('platformReady', true);
      Platform.init();
      bindChallenges(this.game);
      const {canvas, events} = this.game;
      for (const event of ['touchstart','touchend','mousedown','pointerdown']) {
        canvas.addEventListener(event, unlockAudio, { passive:true, capture:true });
      }
      events.on('hidden', suspendAudio);
      events.on('visible', resumeAudio);
      events.once('destroy', suspendAudio);
    }
    backdrop(this);
    const logo=crest(this,W/2,356);
    this.tweens.add({targets:logo,y:340,duration:620,ease:'Sine.Out'});
    this.add.image(W/2,609,'royal-items',6).setDisplaySize(206,206);
    const bar=this.add.graphics();
    label(this,W/2,816,'整军待发',29,'#ffffff','#0b453e');
    const prog={k:0};
    const draw=()=>{
      bar.clear().fillStyle(0x17404a).fillRoundedRect(134,746,452,33,17);
      bar.lineStyle(4,0xffe484).strokeRoundedRect(134,746,452,33,17);
      bar.fillStyle(0x91ef62).fillRoundedRect(140,752,Math.max(20,440*prog.k),21,11);
    };
    draw();
    this.tweens.add({targets:prog,k:1,duration:990,ease:'Sine.InOut',onUpdate:draw,onComplete:()=>this.next()});
    this.add.rectangle(W/2,1195,760,330,0x064749,.88);
    label(this,W/2,1078,'健康游戏忠告',24,'#ffecb0');
    text(this,W/2,1149,ADVICE,{fontSize:'20px',align:'center',lineSpacing:9}).setOrigin(.5);
    text(this,W/2,1223,`v${VERSION}`,{fontSize:'17px',color:'#b7ede4'}).setOrigin(.5);
    // 微信：game.js 打开的“正在启动”提示在第一帧画出来后关掉
    Platform.loadingStop();
  }

  next() {
    const debug = import.meta.env.DEV && new URLSearchParams(globalThis.location?.search || '').get('play');
    if (!loadProfile().tutorialSeen && !debug && !this.registry.get('duel')) this.scene.start('Game', { stageId: 'stage1', player: 'zhao' });
    else this.scene.start('Menu');
  }
}
