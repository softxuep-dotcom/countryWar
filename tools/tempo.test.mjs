import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceBattle, DEFAULT_SPEED, SPEED_RATES } from '../src/game/BattleTempo.js';
import { World } from '../src/game/World.js';
import { buildStageLevel } from '../src/data/levels.js';
import { ARMY_SPEED, SKILLS } from '../src/config.js';

test('二档默认原速，三档共用行军、产兵、冷却、保护与 AI 时钟', () => {
  assert.equal(DEFAULT_SPEED, 2);
  assert.deepEqual(SPEED_RATES, [.5, 1, 2]);
  for (const [i, seconds] of SPEED_RATES.entries()) {
    const world = new World(buildStageLevel('stage3','zhao'));
    const capital = world.capitalOf(world.player);
    const target = world.cities.find(c => c.owner !== world.player);
    const next = world.adj[capital.id][0].to;
    const army = world.send(world.player, [capital.id,next], 2);
    const troops = capital.troops;
    world.resumeAfterDefeat();
    const protection = world.protectionLeft(capital);
    assert.ok(world.castFire(world.player, target.id));
    let elapsed = 0;
    const ais = [{update(dt) { elapsed += dt; }}];
    for (let frame=0; frame<60; frame++) advanceBattle(world, ais, 1/60, i+1);
    const near = (a,b) => assert.ok(Math.abs(a-b)<1e-6, `${a} != ${b}`);
    near(world.time,seconds);
    near(elapsed,seconds);
    near(capital.troops,troops + seconds*world.prodOf(capital));
    near(world.cooldownLeft(world.player,'fire'),SKILLS.fire.cooldown-seconds);
    near(world.protectionLeft(capital),protection-seconds);
    near(army.t,seconds*ARMY_SPEED);
  }
});

test('三档单帧内已分胜负就停止推进', () => {
  const world = new World(buildStageLevel('stage1','zhao'));
  world.capture(world.capitalOf(world.player),'zhongshan',2);
  advanceBattle(world,[{update(){assert.fail('结算后不再发出 AI 指令');}}],.04,3);
  assert.equal(world.result,'lose');
  assert.equal(world.time,.04);
  assert.equal(world.events.filter(e=>e.type==='end').length,1);
});
