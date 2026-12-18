import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/game/World.js';
import { AIController, aiParams } from '../src/game/AI.js';

// 赵都 — 三座中转城 — 赵边城 — 魏边城 — 魏都，每条路行军一秒。
function frontier(player = 'wei') {
  const cities = [30, 2, 2, 2, 18, 24, 10].map((troops, i) => ({
    id: String(i), x: i * 80, y: 0, troops, owner: i < 5 ? 'zhao' : 'wei',
    type: i === 0 || i === 6 ? 'capital' : 'city',
  }));
  const w = new World({
    cities, land: {}, player, factions: [{ id: 'zhao' }, { id: 'wei' }],
    roads: cities.slice(1).map((c,i) => [cities[i].id, c.id]),
  });
  const ai = new AIController(w, 'zhao', aiParams({ econ: 0 }), () => 0.5);
  return { w, ai, front:w.cities[4], enemy:w.cities[5] };
}

test('多路增援共享空位，出发城只扣实际派出的兵，产兵不挤占在途名额', () => {
  const { w, front } = frontier();
  front.troops = 36.3;
  assert.equal(w.send('zhao', [3,4], 2).count, 2);
  assert.equal(w.orderRatio('zhao', 0, 4, 0.5).count, 2);
  assert.equal(w.cities[0].troops, 28);
  assert.equal(w.orderRatio('zhao', 0, 4, 0.5), null);
  for (let i=0; i<4; i++) w.update(1);
  assert.equal(front.troops, 40);
  assert.equal(w.reinforcementRoom(front), 0);
  w.faction('zhao').gold = 100;
  assert.ok(w.upgrade('zhao', front.id));
  assert.equal(w.reinforcementRoom(front), 20);
});

test('在途减员释放名额，旧档超编按对应等级修正', () => {
  const { w, front } = frontier();
  const a = w.orderRatio('zhao', 0, 4, 0.5);
  assert.equal(w.reinforcementRoom(front), 7);
  a.count -= 5;
  assert.equal(w.reinforcementRoom(front), 12);
  const snap = w.snapshot();
  snap.cities[4] = ['zhao', 500, 2, false];
  assert.ok(w.restore(snap));
  assert.equal(front.troops, 60);
  assert.equal(w.reinforcementRoom(front), 0);
});

test('合攻夺城后超员的部队原路返回，不重复计入派兵统计', () => {
  const { w, front, enemy } = frontier('zhao');
  front.troops = 30;
  enemy.troops = 1;
  w.send('zhao', [4,5], 28);
  w.send('zhao', [4,5], 2);
  w.orderRatio('zhao', 0, 5, 0.9);
  for (let i=0; i<5; i++) w.update(1);
  assert.equal(enemy.owner, 'zhao');
  assert.equal(enemy.troops, 40);
  assert.equal(w.armies.length, 1);
  assert.deepEqual(w.armies[0].path, [5,4,3,2,1,0]);
  assert.equal(w.armies[0].t, 0);
  for (let i=0; i<5; i++) w.update(1);
  assert.equal(w.armies.length, 0);
  assert.equal(w.stats.sent, 57);
});

test('敌方在边境集结时，AI 主动从四段路外增援且不重复补满', () => {
  const { w, ai, enemy, front } = frontier();
  enemy.troops = 39;
  front.troops = 5;
  w.cities[0].troops = 55;
  ai.think();
  assert.deepEqual(w.armies[0].path, [0,1,2,3,4]);
  const sent = w.incomingOwn(4, 'zhao');
  assert.ok(sent > 20);
  ai.think();
  assert.equal(w.incomingOwn(4, 'zhao'), sent);
});

test('AI 跨五段路联攻同一边城，切断己方通路后无法穿越', () => {
  const { w, ai } = frontier();
  ai.think();
  assert.deepEqual(w.armies.map(a => a.path), [[4,5], [0,1,2,3,4,5]]);
  const blocked = frontier();
  blocked.w.cities[2].owner = 'wei';
  blocked.ai.think();
  assert.equal(blocked.w.armies.some(a => a.target === 5), false);
});

test('攻城估算计入行军耗时、停产和抵达前的援军，不计更晚抵达的友军', () => {
  const { w, enemy } = frontier('zhao');
  assert.equal(w.troopsNeeded('zhao',enemy,5),28);
  enemy.burnUntil = 8;
  assert.equal(w.troopsNeeded('zhao',enemy,5),25);
  w.send('wei',[6,5],5);
  const army = w.orderRatio('zhao',0,5,0.8);
  assert.equal(army.count,24);
  assert.equal(w.troopsNeeded('zhao',enemy,0.5),25);
  assert.equal(w.troopsNeeded('zhao',enemy,2),30);
  assert.equal(w.troopsNeeded('zhao',enemy,5),6);
  w.update(1.5);
  assert.equal(w.travelTime(army.path,army.seg,army.t),3.5);
  assert.equal(w.troopsNeeded('zhao',enemy,3.5),6);
});
