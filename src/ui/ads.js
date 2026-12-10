// 广告调度。广告位编号见 docs/screens.md：
// ① revive 援军复活  ② start 开局加兵  ③ fire 急用火攻  ④ between 局间插屏  ⑤ double 刀币翻倍  ⑥ shop 看广告解锁
// 网页版（GitHub Pages 试玩）没有真广告，画一个“占位广告”走通流程；微信版调真实的激励视频 / 插屏。
// 每次展示和发奖都记进本地统计（设置面板里能看到），用来判断哪个广告位最有人点。
import { Platform } from '../platform.js';
import { W, H, ADS } from '../config.js';
import { loadProfile, updateProfile, recordAd } from '../save.js';
import { text, button } from './widgets.js';

export const AD_NAMES = {
  revive: '① 援军复活', start: '② 开局加兵', fire: '③ 急用火攻',
  between: '④ 局间插屏', double: '⑤ 刀币翻倍', shop: '⑥ 看广告解锁',
};

const isWeb = () => Platform.portal === 'web';

// 激励视频入口是否显示（微信版没配广告位 ID 时隐藏）
export const rewardedAvailable = () => isWeb() || Platform.supportsRewarded();

// 看激励视频：看完返回 true（才发奖励），取消 / 失败返回 false
export async function showRewarded(scene, placement) {
  recordAd(placement, 'shown');
  const ok = isWeb() ? await placeholder(scene, placement, true) : await Platform.rewardedAd();
  if (ok) recordAd(placement, 'rewarded');
  return ok;
}

// ④ 局间插屏：新手前两局不放，两次之间至少隔 3 分钟。结束后才继续跳转。
export async function maybeInterstitial(scene) {
  const p = loadProfile();
  if (p.games <= ADS.interstitialMinGames) return false; // 前两局不放
  if (Date.now() - p.lastInterstitial < ADS.interstitialGapMs) return false;
  if (!isWeb() && !Platform.supportsInterstitial()) return false;
  updateProfile((q) => { q.lastInterstitial = Date.now(); });
  recordAd('between', 'shown');
  return isWeb() ? placeholder(scene, 'between', false) : Platform.interstitialAd();
}

// 占位广告：激励视频倒数 3 秒后发奖，中途点关闭不发；插屏 2 秒后自动关闭
function placeholder(scene, placement, rewarded) {
  return new Promise((resolve) => {
    const depth = 1000;
    const objs = [];
    let left = rewarded ? 3 : 2;
    let done = false;
    objs.push(scene.add.rectangle(W / 2, H / 2, W, H, 0x0b0806, 0.92).setDepth(depth).setInteractive());
    objs.push(scene.add.rectangle(W / 2, H / 2 - 60, 560, 380, 0x2a2018, 1).setStrokeStyle(3, 0x8d7a5c).setDepth(depth + 1));
    objs.push(text(scene, W / 2, H / 2 - 200, rewarded ? '激励视频广告（占位）' : '插屏广告（占位）', {
      fontSize: '34px', fontStyle: 'bold', color: '#f3e3b5',
    }).setOrigin(0.5).setDepth(depth + 2));
    objs.push(text(scene, W / 2, H / 2 - 140, `广告位 ${AD_NAMES[placement] || placement}`, {
      fontSize: '24px', color: '#e0c58a',
    }).setOrigin(0.5).setDepth(depth + 2));
    const count = text(scene, W / 2, H / 2 - 40, String(left), {
      fontSize: '96px', fontStyle: 'bold', color: '#ffd54a',
    }).setOrigin(0.5).setDepth(depth + 2);
    objs.push(count);
    objs.push(text(scene, W / 2, H / 2 + 60, rewarded ? '看完可得奖励（网页试玩版不放真广告）' : '网页试玩版不放真广告', {
      fontSize: '20px', color: '#a8957a',
    }).setOrigin(0.5).setDepth(depth + 2));
    const finish = (ok) => {
      if (done) return;
      done = true;
      timer.remove();
      objs.forEach((o) => o.destroy());
      resolve(ok);
    };
    const close = button(scene, W / 2, H / 2 + 220, 380, 72, {
      label: rewarded ? '关闭（不要奖励）' : '关闭', fontSize: 26, onClick: () => finish(!rewarded),
    }).setDepth(depth + 3);
    objs.push(close);
    scene.toHud?.(objs);
    const timer = scene.time.addEvent({
      delay: 1000,
      repeat: left - 1,
      callback: () => {
        left -= 1;
        count.setText(String(Math.max(0, left)));
        if (left <= 0) finish(true);
      },
    });
  });
}
