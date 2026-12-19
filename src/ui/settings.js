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
    modal = showModal(scene,{
      title, lines, guide:true, width:640,
      buttons:[{label:'返回设置',primary:true,onClick:reopen}],
    });
  };
  const ads=Platform.supportsRewarded() || Platform.supportsInterstitial();
  modal = showModal(scene,{
    title:'设置', width:610,
    switches:feedbackSwitches(scene),
    lines:['列国  ·  v'+VERSION],
    buttons:[
      ['游戏说明',()=>sub('游戏说明',[
        '从己方城池拖向敌城，松手出兵。\n途中经过多座友城，可合力进攻。',
        '拖到友城即可增援。\n敌军逼近时，优先守住都城。',
        '攻破敌方都城即可灭国。\n敌国其余城池会变成野城。',
        '用战场金币升级城池、发动火攻。\n刀币仅限游戏内使用，可到府库换装。',
      ])],
      ['隐私说明',()=>sub('隐私说明',[
        '战役、刀币、装扮和偏好保存在本机。\n清除本地数据后，这些进度无法恢复。',
        '你发出的战书链接会包含关卡、\n出战国家和通关用时。',
        '战报图片还会显示攻占和失守的城数。',
        '选择国家无需提供地理位置。',
        ...(ads?['广告由微信广告平台提供。']:[]),
      ])],
      {label:'清除存档',variant:'quietDanger',onClick:()=>{
        close();
        modal=showModal(scene,{
          title:'清除存档？',tone:'red',
          lines:['本机的刀币、装扮、战役和通关记录\n将全部删除，无法恢复。'],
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
