import test from 'node:test';
import assert from 'node:assert/strict';
import { ADS, NEUTRAL } from '../src/config.js';
import { AIController, aiParams } from '../src/game/AI.js';
import { World } from '../src/game/World.js';

function battle() {
  return new World({
    player: 'zhao', factions: [{ id: 'zhao' }, { id: 'wei' }], land: {},
    cities: [
      { id: 0, x: 0, y: 0, type: 'capital', owner: 'zhao', troops: 4 },
      { id: 1, x: -80, y: 0, type: 'city', owner: 'zhao', troops: 22 },
      { id: 2, x: -400, y: 0, type: 'capital', owner: 'wei', troops: 60 },
      { id: 3, x: 80, y: 0, type: 'city', owner: 'wei', troops: 40 },
      { id: 4, x: -160, y: 0, type: 'city', troops: 1 },
    ],
    roads: [[0,1], [0,2], [0,3], [1,2], [1,3], [1,4], [2,4]],
  });
}

function fall(w) {
  w.send('wei', [3,0], 20);
  w.update(1);
  assert.equal(w.result, 'lose');
  assert.equal(w.resumeAfterDefeat(), false);
}

test('援军复国解除败局，挡住攻城、火攻，允许增援和反击，保护到期可再次失守', () => {
  const w = battle();
  const [cap, city, foe] = w.cities;
  fall(w);
  assert.equal(city.owner, NEUTRAL);
  assert.ok(w.revive('zhao'));
  assert.equal(w.revive('zhao'), false);
  assert.equal(w.result, null);
  assert.equal(cap.troops, ADS.reviveTroops);
  for (const c of [cap, city]) {
    assert.equal(c.owner, 'zhao');
    assert.equal(w.protectionLeft(c), ADS.reviveProtection);
    assert.equal(w.canOrder('wei', 2, c.id), null);
    assert.equal(w.send('wei', [2,c.id], 60), null);
    assert.equal(w.castFire('wei', c.id), false);
    assert.equal(w.castFire('wei', c.id, true), false);
  }
  assert.equal(w.cooldownLeft('wei','fire'), 0);
  assert.equal(foe.troops, 60);
  assert.ok(w.send('zhao', [1,0], 2));
  assert.ok(w.orderRatio('zhao', 0, 3, 1));
  w.update(1);
  assert.equal(w.city(3).owner, 'zhao');
  assert.equal(w.protectionLeft(w.city(3)), 0);
  assert.equal(cap.troops, 4);
  w.update(ADS.reviveProtection - 1);
  assert.ok(w.castFire('wei', 0));
  assert.ok(w.orderRatio('wei', 2, 0, 0.8));
  w.update(5);
  assert.equal(w.result, 'lose');
});

test('收复残城时清除以它为中转站的旧军令，保留无关行军', () => {
  const w = battle();
  w.city(0).troops = 14;
  w.city(1).owner = 'wei';
  w.city(1).troops = 3;
  w.send('wei', [2,1,4], 9);
  w.send('wei', [2,0], 12);
  const unrelated = w.send('wei', [2,4], 10);
  w.send('zhao', [0,1], 11);
  w.update(1);
  assert.equal(w.city(1).owner, 'zhao');
  fall(w);
  assert.equal(w.armies.length, 3);
  assert.ok(w.revive('zhao'));
  assert.deepEqual(w.armies, [unrelated]);
  w.update(4);
  assert.equal(w.city(1).owner, 'zhao');
  assert.equal(w.city(4).owner, 'wei');
});

test('濒临破都的存档再战时灭火，城下敌军回撤，普通续档只恢复剩余时间', () => {
  const w = battle();
  w.castFire('wei', 0, true);
  w.send('wei', [3,0], 30);
  w.update(0.99);
  const snap = JSON.parse(JSON.stringify(w.snapshot()));
  w.update(0.02);
  assert.equal(w.result, 'lose');
  assert.ok(w.restore(snap));
  const cap = w.city(0);
  assert.equal(w.protectionLeft(cap), 0);
  assert.ok(w.resumeAfterDefeat());
  assert.equal(w.protectionLeft(cap), ADS.retryProtection);
  assert.equal(w.protectionLeft(w.city(1)), 0);
  assert.equal(cap.troops, 2);
  w.update(0.02);
  assert.equal(w.result, null);
  assert.equal(cap.troops, 2.02);
  assert.equal(w.armies[0].returning, true);
  assert.deepEqual(w.armies[0].path, [0,3]);
  const resumed = battle();
  assert.ok(resumed.restore(JSON.parse(JSON.stringify(w.snapshot()))));
  assert.equal(resumed.protectionLeft(resumed.city(0)), w.protectionLeft(cap));
  resumed.update(ADS.retryProtection);
  assert.equal(resumed.protectionLeft(resumed.city(0)), 0);
  assert.ok(resumed.canOrder('wei', 3, 0));
});

test('AI 跳过保护中的都城，改选其他可攻城池，保护结束后重新瞄准都城', () => {
  const w = battle();
  w.time = 600;
  w.faction('wei').gold = 100;
  w.city(0).troops = 25;
  w.city(4).troops = 40;
  w.resumeAfterDefeat();
  const ai = new AIController(w, 'wei', aiParams({ preset:'hard', econ:0 }), () => 0);
  ai.think();
  assert.equal(w.events.find(e => e.type === 'fire')?.city, 1);
  assert.equal(w.incomingHostile(0, 'zhao'), 0);
  assert.ok(w.incomingHostile(1, 'zhao') > 0);
  w.update(ADS.retryProtection);
  w.city(0).troops = 1;
  ai.think();
  assert.ok(w.incomingHostile(0, 'zhao') > 0);
});
