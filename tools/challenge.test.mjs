import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_KINGDOMS } from '../src/data/levels.js';
import { parseDuel, duelQuery, duelVerdict } from '../src/challenge.js';
import { createWechatPlatform } from '../src/platforms/wechat.js';
import { saveCampaign } from '../src/save.js';

test('战书只携带同关同国的整数秒数',()=>{
  for (const {id:player} of ALL_KINGDOMS) {
    const query=duelQuery({stageId:'stage4',player,seconds:309.99,coins:999});
    assert.deepEqual(parseDuel(query.slice(5)),{stageId:'stage4',player,seconds:309});
  }
  for(const raw of [null, {}, 'stage5.zhao.19', 'stage1.chu.30', 'stage3.lu.58',
    'stage4.fake.98','stage4.qin.0','stage4.qin.-10','stage4.qin.120&coins=50','stage3.zhao.500000']) {
    assert.equal(parseDuel(raw),null);
  }
  assert.match(duelVerdict(66,52.8),/快了 0:14/);
  assert.match(duelVerdict(66,66.2),/平分秋色/);
  assert.match(duelVerdict(66,127.2),/1:01/);
});

test('微信首次进入、热启动接战与带战报转发',()=>{
  let onShow, share;
  const wx=createWechatPlatform({
    onShow(fn){onShow=fn;},
    getLaunchOptionsSync(){return {query:{duel:'stage1.zhao.32'}};},
    shareAppMessage(opts){share=opts;},
  });
  const received=[];
  wx.onChallenge(raw=>received.push(parseDuel(raw)));
  onShow({query:{duel:'stage4.yan.430'}});
  assert.deepEqual(received.map(d=>d.player),['zhao','yan']);
  assert.equal(wx.share('战书',duelQuery(received[1]),'wxfile://card.jpg'),'opened');
  assert.deepEqual(share,{title:'战书',query:'duel=stage4.yan.430',imageUrl:'wxfile://card.jpg'});
});

test('存储写入失败时不应显示保存成功',()=>{
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  try {
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{setItem(){throw Error('quota');}}});
    assert.equal(saveCampaign('zhao',{}),false);
  } finally {
    if(descriptor) Object.defineProperty(globalThis,'localStorage',descriptor);
    else delete globalThis.localStorage;
  }
});
