import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadProfile, dailyOrder, recordConquest, recordBestTime, saveCampaign, clearCampaign, clearAll,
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
