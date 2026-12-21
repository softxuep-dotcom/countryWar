// 微信小游戏平台实现。广告做法沿用已上线的 survios2：
// - 激励视频只在 onClose 明确 isEnded === true 时发奖；取消、无填充、出错、超时都不发
// - 同一时间只允许一个广告请求；超时后本次会话不再用这个广告对象，防止迟到的回调误发奖励
// 广告位 ID 由构建时注入（config/wechat.json），没有配置时对应入口隐藏。

export function createWechatPlatform(api, ids = {}, timeoutMs = 120000) {
  let rewarded = null;
  let interstitial = null;
  let pending = null;
  let initialized = false;

  function createAd(factory, adUnitId) {
    if (!adUnitId || typeof factory !== 'function') return null;
    try {
      const video = factory.call(api, { adUnitId });
      if (typeof video?.show !== 'function' || typeof video.onClose !== 'function' ||
          typeof video.onError !== 'function') return null;
      video.onError(() => {}); // 预加载阶段的无填充不影响游戏启动。
      return video;
    } catch { return null; }
  }

  function play(video, isRewarded, onShown) {
    if (!video || pending) return Promise.resolve(false);
    return new Promise(resolve => {
      let settled = false, shown = false;
      const cancel = () => finish(false, true);
      pending = { cancel };
      // 启动失败时及时放行。已经展示后，另给观看和关闭留足时间。
      let timer = setTimeout(cancel, Math.min(timeoutMs, isRewarded ? 8000 : 4000));
      function markShown() {
        if (settled || shown) return;
        shown = true;
        clearTimeout(timer);
        timer = setTimeout(cancel, isRewarded ? timeoutMs : Math.min(timeoutMs, 60000));
        try { onShown?.(); } catch { /* 统计失败不影响结算 */ }
      }
      function finish(ok, retire = false) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { video.offClose?.(onClose); } catch { retire = true; }
        try { video.offError?.(onError); } catch { retire = true; }
        if (retire) {
          // 超时、场景退出等情况下仍可能收到旧的关闭事件，不能把它算到下一次。
          if (isRewarded) rewarded = null;
          else interstitial = null;
          try { video.destroy?.(); } catch { /* 旧宿主不支持释放 */ }
        }
        pending = null;
        resolve(ok);
      }
      function onClose(res) {
        markShown(); // 某些宿主先回调关闭，再完成 show() 的 Promise。
        finish(!isRewarded || res?.isEnded === true);
      }
      function onError() { finish(false, shown); }
      try {
        video.onClose(onClose);
        if (settled) return;
        video.onError(onError);
        if (settled) return;
        // 明确失败后仅允许用户重新发起，不自动二次弹出。
        Promise.resolve(video.show()).then(markShown, onError);
      } catch { onError(); }
    });
  }

  return {
    portal: 'wechat',
    init() {
      if (initialized) return;
      initialized = true;
      rewarded = createAd(api?.createRewardedVideoAd, ids.rewarded);
      interstitial = createAd(api?.createInterstitialAd, ids.interstitial);
      this.enableShare('我在《列国》里一统天下，你选哪国？');
    },
    // game.js 启动时打开的“正在启动”提示，在第一个界面画出来后关掉
    loadingStop() { api?.hideLoading?.(); },
    supportsRewarded() { return !!rewarded; },
    supportsInterstitial() { return !!interstitial; },

    rewardedAd(onShown) { return play(rewarded, true, onShown); },
    interstitialAd(onShown) { return play(interstitial, false, onShown); },
    cancelAd() { pending?.cancel(); },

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
