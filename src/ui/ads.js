// 广告调度。广告位编号见 docs/screens.md：
// 保留原统计编号。③ 战中火攻广告已下线。
// 只有显式调试模式显示网页模拟广告，未配置真实广告位时不展示入口。
import { Platform } from '../platform.js';
import { ADS } from '../config.js';
import { loadProfile, updateProfile, recordAd } from '../save.js';
import { showModal } from './widgets.js';
import { suspendAudio, resumeAudio } from '../audio.js';

export const AD_NAMES = {
  revive: '① 援军复活', start: '② 开局加兵',
  between: '④ 局间插屏', double: '⑤ 刀币翻倍', shop: '⑥ 看广告解锁',
};

let playing = false;
let lastRewardedAt = 0;
const attempted = new WeakSet();

// 激励视频入口是否显示（微信版没配广告位 ID 时隐藏）
export const rewardedAvailable = () => Platform.supportsRewarded();

// 调试弹层和原生广告共用请求锁、场景生命周期和统计。只在实际展示后计次。
async function play(scene, placement, rewarded) {
  const web = Platform.portal === 'web';
  const input = scene.input, enabled = input?.enabled;
  const events = scene.game?.events;
  let stopped = false, shown = false;
  const shutdown = () => {
    stopped = true;
    if (!web) Platform.cancelAd?.();
  };
  const onShown = () => {
    if (stopped || shown) return;
    shown = true;
    recordAd(placement, 'shown');
    if (!rewarded) updateProfile(p => { p.lastInterstitial = Date.now(); });
  };
  playing = true;
  try {
    scene.events.once('shutdown', shutdown);
    events?.on('visible', suspendAudio);
    suspendAudio();
    // 遮住原生广告打开和关闭时透传的触摸。模拟弹层仍要接收关闭按钮的点击。
    if (!web && input) input.enabled = false;
    const ok = web ? await placeholder(scene, placement, rewarded, onShown)
      : rewarded ? await Platform.rewardedAd(onShown) : await Platform.interstitialAd(onShown);
    if (stopped || ok !== true) return false;
    if (rewarded) recordAd(placement, 'rewarded');
    return true;
  } catch {
    return false;
  } finally {
    if (shown && rewarded) lastRewardedAt = Date.now();
    playing = false;
    scene.events.off('shutdown', shutdown);
    events?.off('visible', suspendAudio);
    if (!web && input) input.enabled = enabled;
    if (!globalThis.document?.hidden) resumeAudio();
  }
}

// 看完才发奖励。取消后也不在同一局结算时再弹一次插屏。
export async function showRewarded(scene, placement) {
  if (playing || !rewardedAvailable() || !['start','revive','double','shop'].includes(placement)) return false;
  if (scene.world) scene.rewardedThisGame = true;
  return play(scene, placement, true);
}

// 仅在胜利后主动回首页时考虑插屏。备战和府库的激励视频也享受间隔保护。
export async function maybeInterstitial(scene, { returningHome = false } = {}) {
  const w = scene.world;
  if (!returningHome || playing || w?.result !== 'win' || !scene.features?.ads || scene.duel ||
      scene.rewardedThisGame || attempted.has(w) || !Platform.supportsInterstitial()) return false;
  const p = loadProfile();
  if (p.games <= ADS.interstitialMinGames) return false;
  const last = Math.max(lastRewardedAt, p.lastInterstitial);
  if (last && Date.now() - last < ADS.interstitialGapMs) return false;
  attempted.add(w);
  return play(scene, 'between', false);
}

// 占位广告：激励视频倒数 3 秒后发奖，中途点关闭不发；插屏 2 秒后自动关闭
function placeholder(scene, placement, rewarded, onShown) {
  return new Promise((resolve) => {
    const depth = 1000;
    let left = rewarded ? 3 : 2;
    let done = false;
    const shutdown = () => finish(false, true);
    const finish = (ok, closing = false) => {
      if (done) return;
      done = true;
      scene.events.off('shutdown', shutdown);
      timer.remove();
      if (!closing) modal.destroy();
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
    scene.events.once('shutdown', shutdown);
    onShown();
  });
}
