import { VERSION } from '../config.js';
import { Platform } from '../platform.js';
import { loadProfile, updateProfile, clearAll } from '../save.js';
import { showModal } from './widgets.js';
import { cue, setAudioOptions } from '../audio.js';

export function feedbackSwitches(scene) {
  const p = loadProfile();
  return [['sound','音效'],['music','音乐'],['vibrate','震动']].map(([key,label])=>({
    label, enabled:p[key],
    toggle(enabled) {
      const next = updateProfile(profile=>{ profile[key]=enabled; });
      if (key==='vibrate') {
        scene.vibrateOn=enabled;
        if (enabled) Platform.vibrate('light');
      } else {
        setAudioOptions(next);
        if (enabled && key==='sound') cue('select');
      }
    },
  }));
}

export function openSettings(scene) {
  scene.inSettings=true;
  let modal = null;
  const close = () => { modal?.destroy(); modal=null; };
  const reopen = () => { close(); openSettings(scene); };
  const sub = (title, lines) => {
    close();
    modal = showModal(scene,{title,lines,buttons:[['返回设置',reopen]]});
  };
  const ads=Platform.supportsRewarded() || Platform.supportsInterstitial();
  modal = showModal(scene,{
    title:'设置',
    switches:feedbackSwitches(scene),
    lines:['列国   v'+VERSION],
    buttons:[
      ['游戏说明',()=>sub('游戏说明',[
        '拖动己方城池到敌城出兵，途经多座己方城池可以合攻。拖到友城可增援。',
        '攻破都城即可灭国，其余城池变为野城。保护好自己的都城。',
        '战斗中的金币用于升级和火攻。刀币可在府库换装，只能在游戏内使用。',
      ])],
      ['隐私说明',()=>sub('隐私说明',[
        '战役、刀币、装扮和偏好保存在本机。清除本地数据会失去这些进度。',
        '主动发出战书时，链接包含关卡、出战国家与用时。战报图片还会显示攻占和失守的城池数。',
        '选择国家无需提供地理位置。',
        ...(ads?['广告由微信广告平台提供。']:[]),
      ])],
      {label:'清除存档',variant:'muted',onClick:()=>{
        close();
        modal=showModal(scene,{
          title:'清除存档？',tone:'red',
          lines:['本机的刀币、装扮、战役和通关纪录将全部删除，无法恢复。'],
          buttons:[
            {label:'保留进度',primary:true,onClick:reopen},
            {label:'确认清除',variant:'danger',onClick:()=>{clearAll();scene.scene.start('Boot');}},
          ],
        });
      }},
      {label:'完成',primary:true,onClick:()=>{
        close();scene.inSettings=false;scene.game.events.emit('invitation');
      }},
    ],
  });
}
