// 平台层（网页版：GitHub Pages 试玩）。微信版构建时，tools/build-wechat.mjs 用别名把本文件换成
// src/platforms/wechat-entry.js，所以游戏代码只 import 这里，不直接碰 wx。
const mockAds = import.meta.env?.DEV && new URLSearchParams(globalThis.location?.search).get('debug') === '1';

export const Platform = {
  portal: 'web',
  init() {},
  loadingStop() {},
  supportsRewarded() { return !!mockAds; },
  supportsInterstitial() { return !!mockAds; },
  async rewardedAd() { return false; },
  async interstitialAd() { return false; },
  supportsShare() { return !!(navigator.share || navigator.clipboard?.writeText); },
  onChallenge(receive) {
    receive(new URLSearchParams(location.search).get('duel'));
  },
  async share(title, query) {
    const url = new URL(location.pathname, location.origin);
    url.search = query;
    if (navigator.share) {
      try { await navigator.share({ title: '列国 · 好友战书', text: title, url: url.href }); return 'opened'; }
      catch (err) { if (err.name === 'AbortError') return 'cancel'; }
    }
    try { await navigator.clipboard.writeText(url.href); return 'copied'; }
    catch { return 'failed'; }
  },
  enableShare() {},
  vibrate() {
    try { return !!globalThis.navigator?.vibrate?.(15); } catch { return false; }
  },
};
