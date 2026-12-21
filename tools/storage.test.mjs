import test from 'node:test';
import assert from 'node:assert/strict';

// 每个测试都是独立的游戏会话。只在替身上读写，不触碰宿主存档。
async function session(t) {
  const data = new Map();
  const flags = { denyRead:false, full:false, ignore:false, denyRemove:false };
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable:true,
    value:{
      getItem(key) {
        if (flags.denyRead) throw Error('denied');
        return data.get(key) ?? null;
      },
      setItem(key, raw) {
        if (flags.full) throw Error('quota');
        if (!flags.ignore) data.set(key, raw);
      },
      removeItem(key) {
        if (flags.denyRemove) throw Error('denied');
        if (!flags.ignore) data.delete(key);
      },
    },
  });
  t.after(()=>{
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  const game = await import('../src/save.js?session=' + encodeURIComponent(t.name));
  return { data, flags, game };
}

const profile = 'lieguo.profile.v1';

test('已知老档在空间不足时保留购买、装备和军令奖励，恢复写入后只结算一次', async t=>{
  const { data, flags, game } = await session(t);
  const old = JSON.stringify({ coins:450, flags:['fang'], flag:'fang', adProgress:{ pottery:2 } });
  data.set(profile, old);
  flags.full = true;
  game.updateProfile(p=>{
    p.coins -= 200;
    p.skins.push('jade');
    p.skin = 'jade';
  });
  const day = new Date(2026, 11, 30);
  for (let i=0;i<4;i++) game.recordConquest(day);
  assert.equal(game.loadProfile().coins, 290);
  assert.equal(game.loadProfile().skin, 'jade');
  assert.equal(game.recordConquest(day), null);
  game.markCleared('stage1');
  game.recordBestTime('stage1', 42);
  assert.equal(game.isStageUnlocked('stage2'), true);
  assert.equal(game.hasPendingProgress(), true);
  assert.equal(data.get(profile), old);
  flags.full = false;
  game.updateProfile(p=>{ p.sound=false; });
  const saved = JSON.parse(data.get(profile));
  assert.equal(saved.coins, 290);
  assert.deepEqual(saved.skins, ['plain','jade']);
  assert.equal(saved.flag, 'fang');
  assert.equal(saved.adProgress.pottery, 2);
  assert.equal(game.loadBestTimes().stage1, 42);
  assert.equal(game.isStageUnlocked('stage2'), true);
  assert.equal(game.hasPendingProgress(), false);
});

test('第一次读取失败或原文损坏时，默认档和后续奖励均不能覆盖旧数据', async t=>{
  const { data, flags, game } = await session(t);
  const old = JSON.stringify({ coins:527, skins:['jade'], skin:'jade' });
  data.set(profile, old);
  data.set('lieguo.cleared.v1', '{');
  flags.denyRead = true;
  game.updateProfile(p=>{ p.tutorialSeen=true; });
  flags.denyRead = false;
  game.markCleared('stage1');
  game.addCoins(20);
  assert.equal(game.loadProfile().coins, 20);
  assert.equal(game.loadProfile().tutorialSeen, true);
  assert.equal(game.isStageUnlocked('stage2'), true);
  assert.equal(data.get(profile), old);
  assert.equal(data.get('lieguo.cleared.v1'), '{');
  assert.equal(game.hasPendingProgress(), true);
});

test('暂存期间另一窗口改变余额时，补写不能冲掉新记录', async t=>{
  const { data, flags, game } = await session(t);
  game.addCoins(400);
  flags.full = true;
  game.addCoins(20);
  const other = JSON.stringify({ coins:200, skins:['jade'], skin:'jade' });
  data.set(profile, other);
  flags.full = false;
  game.addCoins(10);
  assert.equal(game.loadProfile().coins, 430);
  assert.equal(data.get(profile), other);
  assert.equal(game.hasPendingProgress(), true);
});

test('战役读失败时不能用新局覆盖或清除尚未读到的旧一统档', async t=>{
  const { data, flags, game } = await session(t);
  const old = JSON.stringify({ player:'qin', snap:{ time:97 } });
  data.set('lieguo.unify.v1', old);
  flags.denyRead = true;
  assert.equal(game.loadCampaign(), null);
  assert.equal(game.saveCampaign('zhao', {time:0}), false);
  flags.denyRead = false;
  assert.equal(game.saveCampaign('zhao', {time:10}), false);
  assert.equal(game.clearCampaign(), false);
  assert.equal(data.get('lieguo.unify.v1'), old);
  assert.equal(game.loadCampaign().stageId, 'stage4');
  assert.equal(game.saveCampaign('qin', {time:100}), true);
});

test('禁用本机存储后仍可在会话内积累解锁进度，战役保存与清档明确失败', async t=>{
  const { game } = await session(t);
  Object.defineProperty(globalThis, 'localStorage', { configurable:true, get(){ throw Error('denied'); } });
  for (let i=0;i<3;i++) game.updateProfile(p=>{
    p.adProgress.pottery=(p.adProgress.pottery||0)+1;
    if (p.adProgress.pottery===3) p.skins.push('pottery');
  });
  game.updateProfile(p=>{ p.skin='pottery'; });
  assert.equal(game.loadProfile().adProgress.pottery, 3);
  assert.ok(game.loadProfile().skins.includes('pottery'));
  assert.equal(game.loadProfile().skin, 'pottery');
  assert.equal(game.hasPendingProgress(), true);
  assert.equal(game.saveCampaign('qin',{time:2}), false);
  assert.equal(game.loadCampaign(), null);
  assert.equal(game.clearAll(), false);
});

test('拒绝静默丢弃的写入与删除，通关释放空间后补存奖励，清空后不再回写', async t=>{
  const { data, flags, game } = await session(t);
  assert.ok(game.saveCampaign('qin',{time:45}));
  flags.ignore = true;
  assert.equal(game.saveCampaign('qin',{time:91}), false);
  assert.equal(game.loadCampaign().snap.time, 45);
  game.addCoins(100);
  assert.equal(game.hasPendingProgress(), true);
  assert.equal(game.clearCampaign(), false);
  flags.ignore = false;
  assert.ok(game.clearCampaign());
  assert.equal(game.hasPendingProgress(), false);
  assert.equal(JSON.parse(data.get(profile)).coins,100);
  flags.full = true;
  game.addCoins(20);
  flags.denyRemove = true;
  assert.equal(game.clearAll(), false);
  flags.denyRemove = false;
  assert.ok(game.clearAll());
  flags.full = false;
  game.markCleared('stage1');
  assert.equal(game.hasPendingProgress(), false);
  assert.equal(game.loadProfile().coins,0);
  assert.equal(data.has(profile),false);
});
