// 微信小游戏平台实现。广告做法沿用已上线的 survios2：
// - 激励视频只在 onClose 明确 isEnded === true 时发奖；取消、无填充、出错、超时都不发
// - 同一时间只允许一个广告请求；超时后本次会话不再用这个广告对象，防止迟到的回调误发奖励
// 广告位 ID 由构建时注入（config/wechat.json），没有配置时对应入口隐藏。

export function createWechatPlatform(api, ids = {}, timeoutMs = 120000) {
  let rewarded = null;
  let interstitial = null;
  let pending = null;

  // 展示一次广告：只结算一次；isRewarded 为真时必须明确看完才算成功
  function play(video, isRewarded, ms, onTimeout) {
    let resolveResult;
    const result = new Promise((resolve) => { resolveResult = resolve; });
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.offClose?.(onClose);
      video.offError?.(onError);
      pending = null;
      resolveResult(ok);
    };
    const onClose = (res) => finish(isRewarded ? res?.isEnded === true : true);
    const onError = () => finish(false);
    const timer = setTimeout(() => { onTimeout?.(); finish(false); }, ms);
    pending = result;
    try {
      video.onClose(onClose);
      video.onError(onError);
      // 不自动重试第二次展示：失败或迟到的请求不能在玩家已经回到游戏后再弹广告
      Promise.resolve(video.show()).catch(onError);
    } catch { onError(); }
    return result;
  }

  return {
    portal: 'wechat',
    init() {
      if (ids.rewarded && api?.createRewardedVideoAd) {
        try {
          rewarded = api.createRewardedVideoAd({ adUnitId: ids.rewarded });
          rewarded.onError?.(() => {});
        } catch (e) { console.warn('[wechat] rewarded unavailable', e); }
      }
      if (ids.interstitial && api?.createInterstitialAd) {
        try {
          interstitial = api.createInterstitialAd({ adUnitId: ids.interstitial });
          interstitial.onError?.(() => {});
        } catch (e) { console.warn('[wechat] interstitial unavailable', e); }
      }
      this.enableShare('我在《列国》里一统天下，你选哪国？');
    },
    // game.js 启动时打开的“正在启动”提示，在第一个界面画出来后关掉
    loadingStop() { api?.hideLoading?.(); },
    supportsRewarded() { return !!rewarded; },
    supportsInterstitial() { return !!interstitial; },

    rewardedAd() {
      if (!rewarded || pending) return Promise.resolve(false);
      // 超时后本次会话不再用这个广告对象，防止迟到的 onClose 给下一次请求误发奖励
      return play(rewarded, true, timeoutMs, () => { rewarded = null; });
    },

    interstitialAd() {
      if (!interstitial || pending) return Promise.resolve(false);
      return play(interstitial, false, 60000);
    },

    supportsShare() { return typeof api?.shareAppMessage === 'function'; },
    onChallenge(receive) {
      const accept = (opts) => receive(opts?.query?.duel);
      try { accept(api?.getLaunchOptionsSync?.()); } catch { /* 旧基础库 */ }
      api?.onShow?.(accept);
    },
    share(title, query, imageUrl) {
      try { api.shareAppMessage({ title, query, ...(imageUrl ? { imageUrl } : {}) }); return 'opened'; }
      catch { return 'failed'; }
    },
    // 右上角菜单的转发
    enableShare(title) {
      try { api?.showShareMenu?.({ withShareTicket: false, menus: ['shareAppMessage', 'shareTimeline'] }); } catch { /* 忽略 */ }
      try { api?.onShareAppMessage?.(() => ({ title })); } catch { /* 忽略 */ }
      try { api?.onShareTimeline?.(() => ({ title })); } catch { /* 忽略 */ }
    },
    vibrate(type = 'light') {
      if (typeof api?.vibrateShort !== 'function') return false;
      try { api.vibrateShort({ type, fail() {} })?.catch?.(() => {}); return true; } catch { return false; }
    },
  };
}

/* global __WECHAT_REWARDED_AD_UNIT_ID__, __WECHAT_INTERSTITIAL_AD_UNIT_ID__ */
export const Wechat = createWechatPlatform(globalThis.wx, {
  rewarded: typeof __WECHAT_REWARDED_AD_UNIT_ID__ === 'string' ? __WECHAT_REWARDED_AD_UNIT_ID__ : '',
  interstitial: typeof __WECHAT_INTERSTITIAL_AD_UNIT_ID__ === 'string' ? __WECHAT_INTERSTITIAL_AD_UNIT_ID__ : '',
});
