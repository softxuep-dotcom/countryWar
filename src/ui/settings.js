// 设置面板（首页左上角）：震动开关、用户协议、隐私政策、清除存档、版本号。
// 还没有音乐和音效，所以暂时不放这两个开关。
// 网页试玩版额外显示占位广告统计，看哪个广告位点得多。
import { VERSION } from '../config.js';
import { Platform } from '../platform.js';
import { loadProfile, updateProfile, clearAll, loadAdStats } from '../save.js';
import { showModal } from './widgets.js';
import { AD_NAMES } from './ads.js';

const AGREEMENT = [
  '《列国》是一款单机策略小游戏，游戏内容和进度只保存在你的设备上。',
  '游戏中的刀币、皮肤和国旗只在本游戏内使用，没有现实价值，不能兑换或转让。',
  '游戏会在你主动点击时播放广告，看完后发放对应奖励。',
  '（草稿：上线前按正式文本替换）',
];

const PRIVACY = [
  '本游戏不收集你的姓名、手机号等个人信息。',
  '游戏进度、刀币和设置只保存在本机（微信小游戏的本地存储），删除小游戏即清除。',
  '广告由微信广告平台提供，相关数据处理遵循微信的隐私政策。',
  '（草稿：上线前需与微信后台填写的隐私保护指引保持一致）',
];

export function openSettings(scene) {
  let modal = null;
  const close = () => { modal?.destroy(); modal = null; };
  const reopen = () => { close(); openSettings(scene); };
  const sub = (title, lines) => {
    close();
    modal = showModal(scene, { title, tone: 'plain', lines, buttons: [['返回', reopen]] });
  };
  const p = loadProfile();
  const buttons = [
    { label: `震动  ·  ${p.vibrate ? '已开启' : '已关闭'}`, variant: p.vibrate?'jade':'muted',
      onClick: () => { updateProfile((q) => { q.vibrate = !q.vibrate; }); reopen(); } },
    ['用户协议', () => sub('用户协议', AGREEMENT)],
    ['隐私政策', () => sub('隐私政策', PRIVACY)],
  ];
  if (Platform.portal === 'web') {
    const stats = loadAdStats();
    const lines = ['网页试玩版 · 模拟广告统计'];
    for (const [id, name] of Object.entries(AD_NAMES)) {
      const s = stats[id] || { shown: 0, rewarded: 0 };
      lines.push(id === 'between' ? `${name}：展示 ${s.shown}` : `${name}：点开 ${s.shown} · 看完 ${s.rewarded}`);
    }
    buttons.push(['查看广告统计', () => sub('试玩数据', lines)]);
  }
  modal = showModal(scene, {
    title: '设置',
    tone: 'plain',
    lines:[`列国   v${VERSION}`],
    buttons: [
      ...buttons,
      ['清除存档', () => {
        close();
        modal = showModal(scene, {
          title: '清除存档？',
          tone: 'red',
          lines: ['刀币、皮肤和国旗、一统记录、主线进度都会删除，不能恢复。'],
          buttons: [
            { label: '确认清除', variant: 'danger', onClick: () => { clearAll(); scene.scene.start('Boot'); } },
            ['取消', reopen],
          ],
        });
      }],
      { label: '关闭', primary: true, onClick: close },
    ],
  });
}
