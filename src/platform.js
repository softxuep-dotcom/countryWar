// 平台层（网页版：GitHub Pages 试玩）。微信版构建时，tools/build-wechat.mjs 用别名把本文件换成
// src/platforms/wechat-entry.js，所以游戏代码只 import 这里，不直接碰 wx。
// 网页版没有真广告：supportsRewarded 返回 true，由 ui/ads.js 画“占位广告”，方便试玩时走通流程。

export const Platform = {
  portal: 'web',
  init() {},
  loadingStop() {},
  supportsRewarded() { return true; },
  supportsInterstitial() { return true; },
  async rewardedAd() { return false; },
  async interstitialAd() { return false; },
  supportsShare() { return false; },
  share() { return false; },
  enableShare() {},
  vibrate() {
    try { return !!globalThis.navigator?.vibrate?.(15); } catch { return false; }
  },
};
