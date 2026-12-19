import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadProfile, dailyOrder, recordConquest, recordBestTime, saveCampaign, clearCampaign, clearAll,
  loadCampaign, markCampaignDefeated, loadCleared, unifiedCount, loadBestTimes, recordAd, loadAdStats,
} from '../src/save.js';

function localSave(t) {
  const data = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{
    configurable:true,
    value:{ getItem:key=>data.get(key), setItem:(key,v)=>data.set(key,v), removeItem:key=>data.delete(key) },
  });
  t.after(()=>{
    if (original) Object.defineProperty(globalThis,'localStorage',original);
    else delete globalThis.localStorage;
  });
  return data;
}

test('军令跨战役累计，当天只发一次，次日本地零点重新计数', t=>{
  localSave(t);
  const day = new Date(2026,11,31,23,59);
  const next = new Date(2027,0,1,0,0);
  assert.equal(dailyOrder(day).count,0);
  recordConquest(day);
  saveCampaign('zhao', { time:10 });
  recordConquest(day);
  clearCampaign();
  assert.equal(dailyOrder(day).count,2);
  assert.equal(loadProfile().coins,0);
  const earned = recordConquest(day);
  assert.ok(earned.done);
  assert.equal(recordConquest(day),null);
  assert.equal(loadProfile().coins,40);
  assert.equal(dailyOrder(next).count,0);
  for (let i=0;i<5;i++) recordConquest(next);
  assert.equal(loadProfile().coins,80);
  clearAll();
  assert.equal(dailyOrder(next).count,0);
});

test('最快成绩按结算页显示的整秒比较，同秒不重复破纪录', t=>{
  localSave(t);
  assert.equal(recordBestTime('stage1',61.9).best,61);
  assert.equal(recordBestTime('stage1',61.1).improved,false);
  assert.deepEqual(recordBestTime('stage1',58.6),{ previous:61,best:58,improved:true });
  assert.equal(recordBestTime('stage1',70).best,58);
});

test('无效 JSON、空值与错误容器类型均不阻断启动，读档不改写原数据', t=>{
  const data = localSave(t);
  for (const raw of ['{', 'null', 'false', '"abc"', '42', '[]', '{}']) {
    for (const key of ['profile','best','cleared','unify','adstats']) data.set('lieguo.'+key+'.v1', raw);
    assert.deepEqual(loadProfile().skins, ['plain']);
    assert.deepEqual(loadBestTimes(), {});
    assert.equal(unifiedCount(), 0);
    assert.equal(loadCampaign(), null);
    assert.deepEqual(loadAdStats(), {});
    assert.ok([...data.values()].every(value => value === raw));
  }
});

test('坏字段单独回退，保留老档的通关记录、已购装扮和一统奖励', t=>{
  const data = localSave(t);
  data.set('lieguo.cleared.v1', JSON.stringify([
    'tutorial', 'unify:qin', null, {}, 'unify:wei', 'unify:han', 'unify:unknown',
  ]));
  data.set('lieguo.profile.v1', JSON.stringify({
    skin:'tally', flag:'k_qin', skins:['jade','jade',null,'missing'], flags:{},
    coins:250, games:-1, music:false, vibrate:'false', lastKingdom:'qin',
    adProgress:{ pottery:2, fang:'bad' }, order:{ day:'2026-12-31', count:'broken' },
  }));
  const p = loadProfile();
  assert.ok(loadCleared().has('tutorial'));
  assert.equal(unifiedCount(),3);
  assert.deepEqual(p.skins,['plain','jade']);
  assert.deepEqual(p.flags,['plain']);
  assert.equal(p.skin,'tally');
  assert.equal(p.flag,'k_qin');
  assert.equal(p.lastKingdom,'qin');
  assert.equal(p.games,0);
  assert.equal(p.music,false);
  assert.equal(p.vibrate,true);
  assert.deepEqual(p.adProgress,{pottery:2});
  assert.equal(recordConquest(new Date(2026,11,31)).count,1);
  assert.equal(loadProfile().coins,250);
  data.set('lieguo.profile.v1', JSON.stringify({ skin:'missing', flag:7, skins:{}, coins:'250' }));
  assert.equal(loadProfile().skin,'plain');
  assert.equal(loadProfile().flag,'plain');
  assert.equal(loadProfile().coins,0);
});

test('错误数字不会卡住最快成绩与广告计数', t=>{
  const data = localSave(t);
  data.set('lieguo.best.v1', JSON.stringify({ stage1:'fast', stage2:75, stage3:-1 }));
  assert.equal(recordBestTime('stage1',46).best,46);
  assert.deepEqual(loadBestTimes(),{stage1:46,stage2:75});
  data.set('lieguo.adstats.v1', JSON.stringify({ revive:2, shop:{shown:3,rewarded:'x'} }));
  recordAd('revive','shown');
  recordAd('shop','rewarded');
  assert.deepEqual(loadAdStats(),{revive:{shown:1,rewarded:0},shop:{shown:3,rewarded:1}});
});

test('只标记同关同国的败局，保留快照和保存时刻，下一次保存自动清除标记', t=>{
  localSave(t);
  assert.equal(markCampaignDefeated('stage3','zhao'),false);
  const snap = { time:37, cities:[['zhao',15,1]], boosts:{ revived:true } };
  assert.ok(saveCampaign('zhao',snap,'wei',20,'stage3'));
  const previous = loadCampaign();
  assert.equal(markCampaignDefeated('stage4','zhao'),false);
  assert.equal(markCampaignDefeated('stage3','qin'),false);
  assert.deepEqual(loadCampaign(),previous);
  assert.ok(markCampaignDefeated('stage3','zhao'));
  assert.deepEqual(loadCampaign(),{...previous,defeated:true});
  assert.ok(saveCampaign('zhao',{...snap,time:39},'wei',20,'stage3'));
  assert.ok(!('defeated' in loadCampaign()));
});

test('旧一统档仍可标记，写入失败返回 false 并保留原进度', t=>{
  const data = localSave(t);
  const legacy = { player:'qin', snap:{time:36,cities:[['qin',25,1]]}, savedAt:1234 };
  data.set('lieguo.unify.v1', JSON.stringify(legacy));
  assert.ok(markCampaignDefeated('stage4','qin'));
  assert.deepEqual(loadCampaign(),{...legacy,stageId:'stage4',coins:0,defeated:true});
  data.set('lieguo.unify.v1', JSON.stringify(legacy));
  globalThis.localStorage.setItem = () => { throw new Error('quota'); };
  assert.equal(markCampaignDefeated('stage4','qin'),false);
  assert.deepEqual(loadCampaign(),{...legacy,stageId:'stage4',coins:0});
});
