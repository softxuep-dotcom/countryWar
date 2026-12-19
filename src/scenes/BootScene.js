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
    this.load.spritesheet('regalia', 'regalia.png', { frameWidth: 288, frameHeight: 288 });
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
    this.add.graphics().fillStyle(0x113844,.94).fillRoundedRect(106,735,508,120,24);
    label(this,W/2,777,'整军待发',29,'#fff9e9',null);
    const prog={k:0};
    const draw=()=>{
      bar.clear().fillStyle(0x466572).fillRoundedRect(140,814,440,13,6);
      bar.fillStyle(0xffc353).fillRoundedRect(140,814,Math.max(13,440*prog.k),13,6);
    };
    draw();
    this.tweens.add({targets:prog,k:1,duration:990,ease:'Sine.InOut',onUpdate:draw,onComplete:()=>this.next()});
    this.add.rectangle(W/2,1030,W*6,H,0x103443,.93).setOrigin(.5,0);
    label(this,W/2,1078,'健康游戏忠告',24,'#ffdc96',null);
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
