import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createWechatPlatform } from '../src/platforms/wechat.js';
import { Platform } from '../src/platform.js';
import { ADS } from '../src/config.js';
import { loadAdStats, loadProfile, updateProfile } from '../src/save.js';

function fakeAd() {
  const events = new EventEmitter();
  return {
    events, calls:0,
    show() { this.calls++; return Promise.resolve(); },
    onClose(fn) { events.on('close',fn); },
    onError(fn) { events.on('failure',fn); },
    offClose(fn) { events.off('close',fn); },
    offError(fn) { events.off('failure',fn); },
    close(isEnded) { events.emit('close',{isEnded}); },
    destroy() { this.destroyed=true; },
  };
}

function setup() {
  const video=fakeAd(), between=fakeAd();
  const wx=createWechatPlatform({
    createRewardedVideoAd:()=>video,
    createInterstitialAd:()=>between,
  }, {rewarded:'video', interstitial:'between'});
  wx.init();
  return { wx,video,between };
}

test('未配置、创建失败和缺失关闭回调的广告位都不能请求',async()=>{
  for(const wx of [
    createWechatPlatform({createRewardedVideoAd:fakeAd}),
    createWechatPlatform({
      createRewardedVideoAd:()=>({show(){}}),
      createInterstitialAd(){throw Error('unsupported');},
    }, {rewarded:'video',interstitial:'between'}),
  ]) {
    wx.init();
    assert.equal(wx.supportsRewarded(),false);
    assert.equal(wx.supportsInterstitial(),false);
    assert.equal(await wx.rewardedAd(),false);
    assert.equal(await wx.interstitialAd(),false);
  }
});

test('激励和插屏互斥，仅明确完整观看时发奖，重复与迟到的回调不进入下次结算',async()=>{
  const {wx,video,between}=setup();
  let shown=0;
  const first=wx.rewardedAd(()=>shown++);
  const stale=video.events.listeners('close')[0];
  assert.equal(await wx.rewardedAd(),false);
  assert.equal(await wx.interstitialAd(),false);
  assert.equal(between.calls,0);
  video.close(false);
  stale({isEnded:true});
  assert.equal(await first,false);
  for (const flag of [undefined,'true',1,true]) {
    const next=wx.rewardedAd(()=>shown++);
    stale({isEnded:true});
    video.close(flag);
    assert.equal(await next,flag===true);
    assert.equal(video.events.listenerCount('close'),0);
    assert.equal(video.events.listenerCount('failure'),1);
  }
  assert.equal(shown,5);
  assert.equal(video.calls,5);
});

test('无填充与启动异常不自动重试，用户可再次点击，清理回调抛错也能解锁',async()=>{
  const {wx,video,between}=setup();
  let shown=0;
  video.show=()=>Promise.reject(Error('no fill'));
  assert.equal(await wx.rewardedAd(()=>shown++),false);
  video.show=()=>{throw Error('unsupported');};
  assert.equal(await wx.rewardedAd(()=>shown++),false);
  assert.equal(shown,0);
  video.show=()=>Promise.resolve();
  video.offClose=()=>{throw Error('old host');};
  const result=wx.rewardedAd(()=>shown++);
  video.close(true);
  assert.ok(await result);
  assert.equal(shown,1);
  const another=wx.interstitialAd();
  between.close();
  assert.ok(await another);
});

test('启动超时和播放中失去回调都会释放锁，不再复用可能迟到的广告对象',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {wx,video,between}=setup();
  let started;
  between.show=()=>new Promise(resolve=>{started=resolve;});
  const blocked=wx.interstitialAd();
  t.mock.timers.tick(4000);
  assert.equal(await blocked,false);
  assert.ok(between.destroyed);
  assert.equal(wx.supportsInterstitial(),false);
  const reward=wx.rewardedAd();
  started();
  between.close();
  await Promise.resolve();
  assert.equal(await wx.rewardedAd(),false);
  t.mock.timers.tick(120000);
  assert.equal(await reward,false);
  video.close(true);
  assert.ok(video.destroyed);
  assert.equal(wx.supportsRewarded(),false);
});

// UI 调度只接触内存替身，时间由测试控制。
async function session(t) {
  const platform=setup();
  const old={...Platform};
  Object.assign(Platform,platform.wx);
  const saved=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const store=new Map();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:k=>store.get(k), setItem:(k,v)=>store.set(k,v), removeItem:k=>store.delete(k),
  }});
  t.after(()=>{
    delete Platform.cancelAd;
    Object.assign(Platform,old);
    if(saved) Object.defineProperty(globalThis,'localStorage',saved);
    else delete globalThis.localStorage;
  });
  let now=1000000;
  t.mock.method(Date,'now',()=>now);
  const ads=await import('../src/ui/ads.js?case='+encodeURIComponent(t.name));
  return {...platform,...ads,advance:ms=>{now+=ms;}};
}

const scene=()=>({
  events:new EventEmitter(), game:{events:new EventEmitter()}, input:{enabled:true},
  features:{ads:true}, world:{result:'win'},
});
const home = { returningHome:true };

test('仅胜利后主动回首页有插屏，前三局、挑战局、同局重复与间隔内均跳过',async t=>{
  const {between,maybeInterstitial,advance}=await session(t);
  const s=scene();
  updateProfile(p=>{p.games=3;});
  assert.equal(await maybeInterstitial(s,home),false);
  updateProfile(p=>{p.games=4;});
  assert.equal(await maybeInterstitial(s),false);
  assert.equal(await maybeInterstitial({...s,duel:{}},home),false);
  assert.equal(await maybeInterstitial({...s,world:{result:'lose'}},home),false);
  assert.equal(await maybeInterstitial({...s,features:{ads:false}},home),false);
  assert.equal(between.calls,0);
  const first=maybeInterstitial(s,home);
  between.close();
  assert.ok(await first);
  assert.equal(loadProfile().lastInterstitial,Date.now());
  advance(299999);
  assert.equal(await maybeInterstitial(scene(),home),false);
  advance(1);
  assert.equal(await maybeInterstitial(s,home),false);
  const second=maybeInterstitial(scene(),home);
  between.close();
  assert.ok(await second);
  assert.equal(between.calls,2);
  assert.equal(loadAdStats().between.shown,2);
});

test('激励取消也避免连播，展示统计排除失败和重复点击，退出场景不发奖',async t=>{
  const {video,showRewarded,maybeInterstitial,advance}=await session(t);
  const s=scene();
  updateProfile(p=>{p.games=8;});
  assert.equal(await showRewarded(s,'fire'),false);
  const failed=showRewarded(s,'double');
  video.events.emit('failure');
  assert.equal(await failed,false);
  assert.deepEqual(loadAdStats(),{});
  const attempt=showRewarded(s,'double');
  assert.equal(s.input.enabled,false);
  assert.equal(await showRewarded(scene(),'shop'),false);
  video.close(false);
  assert.equal(await attempt,false);
  assert.equal(s.input.enabled,true);
  assert.equal(await maybeInterstitial(scene(),home),false);
  advance(ADS.interstitialGapMs);
  assert.equal(await maybeInterstitial(s,home),false);
  const retry=showRewarded(s,'double');
  video.close(true);
  assert.ok(await retry);
  assert.deepEqual(loadAdStats().double,{shown:2,rewarded:1});
  const abandoned=showRewarded(s,'shop');
  await Promise.resolve();
  s.events.emit('shutdown');
  video.close(true);
  assert.equal(await abandoned,false);
  assert.deepEqual(loadAdStats().shop,{shown:1,rewarded:0});
  assert.equal(s.events.listenerCount('shutdown'),0);
  assert.equal(s.game.events.listenerCount('visible'),0);
  assert.equal(s.input.enabled,true);
});
