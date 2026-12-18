import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/game/World.js';
import { AIController, aiParams } from '../src/game/AI.js';

// 魏都可打两城：赵都前的要道、远离赵都的空粮仓。每段路 1 秒。
function scenario(stageId, third = false) {
  const factions = [{ id: 'zhao' }, { id: 'wei' }];
  const cities = [
    { id: 'wei', type: 'capital', owner: 'wei', x: 0, y: 0, troops: 50 },
    { id: 'road', type: 'city', owner: 'zhao', x: 80, y: 0, troops: 10 },
    { id: 'zhao', type: 'capital', owner: 'zhao', x: 160, y: 0, troops: 6 },
    { id: 'grain', type: 'granary', owner: 'zhao', x: -80, y: 0, troops: 1 },
  ];
  const roads = [['wei', 'road'], ['road', 'zhao'], ['wei', 'grain']];
  if (third) {
    factions.push({ id: 'han' });
    cities.push({ id: 'han', type: 'capital', owner: 'han', x: -160, y: 0, troops: 20 });
    roads.push(['grain', 'han']);
  }
  const w = new World({ stageId, player: 'zhao', factions, cities, roads });
  w.time = 600;
  const ai = new AIController(w, 'wei', aiParams({ econ: 0 }), () => 0.5);
  return { w, ai };
}

test('决战带兵取要道，实际拿下要道后才能攻都，仍由攻都触发灭国', () => {
  const { w, ai } = scenario('stage4');
  ai.think();
  assert.equal(w.armies.length, 1);
  assert.deepEqual(w.armies[0].path, [0, 1]);
  assert.ok(w.armies[0].count >= 17);
  w.update(1);
  assert.equal(w.city('road').owner, 'wei');
  assert.equal(w.result, null);
  ai.think();
  assert.ok(w.armies.some(a => a.target === w.city('zhao').id));
  for (let n = 0; n < 4 && !w.result; n++) w.update(1);
  assert.equal(w.result, 'lose');
  assert.ok(w.city('grain').wild);
});

test('教学关及第四关多国存活时仍优先收取低成本的粮仓', () => {
  for (const { w, ai } of [scenario('stage1'), scenario('stage4', true)]) {
    ai.think();
    assert.deepEqual(w.armies[0].path, [0, 3]);
  }
});
