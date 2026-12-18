// 广告调度。广告位编号见 docs/screens.md：
// ① revive 援军复活  ② start 开局加兵  ③ fire 急用火攻  ④ between 局间插屏  ⑤ double 刀币翻倍  ⑥ shop 看广告解锁
// 网页版（GitHub Pages 试玩）没有真广告，画一个“占位广告”走通流程；微信版调真实的激励视频 / 插屏。
// 每次展示和发奖都记进本地统计（设置面板里能看到），用来判断哪个广告位最有人点。
import { Platform } from '../platform.js';
import { ADS } from '../config.js';
import { loadProfile, updateProfile, recordAd } from '../save.js';
import { showModal } from './widgets.js';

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
    let left = rewarded ? 3 : 2;
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      timer.remove();
      modal.destroy();
      resolve(ok);
    };
    const title=()=>`模拟广告 · ${left} 秒`;
    const modal=showModal(scene,{
      title:title(), depth,
      lines:[`网页试玩 · ${AD_NAMES[placement] || placement}`,rewarded?'倒计时结束后获得奖励':'倒计时结束后自动关闭'],
      buttons:[{label:rewarded?'关闭并放弃奖励':'关闭',onClick:()=>finish(!rewarded)}],
    });
    const timer = scene.time.addEvent({
      delay: 1000,
      repeat: left - 1,
      callback: () => {
        left -= 1;
        modal.title.setText(title());
        if (left <= 0) finish(true);
      },
    });
  });
}
