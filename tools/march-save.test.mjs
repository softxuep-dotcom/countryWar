import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/game/World.js';
import { buildStageLevel } from '../src/data/levels.js';

const save = w => JSON.parse(JSON.stringify(w.snapshot()));
function campaign() {
  return new World({
    player:'zhao', factions:[{id:'zhao'}, {id:'wei'}], land:{},
    cities:[50, 12, 25, 1, 22].map((troops, i) => ({
      id:i, x:i*80, y:0, owner:i<3?'zhao':'wei', troops,
      type:['capital','city','city','granary','capital'][i],
    })),
    roads:[[0,1],[1,2],[2,3],[3,4]],
  });
}

test('中途读档后路段、驻军空位、火攻、冷却和资源与连续推进一致', () => {
  const w = campaign(), resumed = campaign();
  w.send('zhao', [0,1,2], 15);
  w.castFire('wei', 1, true);
  w.update(1.231);
  assert.ok(resumed.restore(save(w)));
  assert.deepEqual(resumed.events, []);
  assert.deepEqual(resumed.armies, w.armies);
  assert.equal(resumed.armies[0].edge, resumed.edgeBetween(1,2));
  assert.equal(resumed.reinforcementRoom(resumed.cities[2]), 0);
  assert.equal(resumed.reserved[2], 15);
  for (const dt of [1, 3, 1, 15]) {
    w.update(dt);
    resumed.update(dt);
    assert.deepEqual(save(resumed), save(w));
  }
  assert.equal(resumed.events.filter(e=>e.type==='reinforce').length, 1);
});

test('攻城超编回撤时退出，续玩不重扣兵、不重复回撤', () => {
  const w = campaign(), resumed = campaign();
  w.send('zhao', [0,1,2,3], 46);
  w.update(3.21);
  assert.ok(w.armies[0].returning);
  assert.ok(resumed.restore(save(w)));
  assert.deepEqual(resumed.armies, w.armies);
  w.update(3);
  resumed.update(3);
  assert.deepEqual(save(resumed), save(w));
  assert.equal(resumed.armies.length, 0);
  assert.equal(resumed.stats.sent, 46);
});

test('忽略损坏路径、重复编号、溃散及亡国军队，新军编号不与旧军冲突', () => {
  const w = campaign();
  w.send('zhao',[0,1],1).dead = true;
  w.send('zhao',[0,1,2],10);
  const snap = save(w);
  assert.equal(snap.armies.length, 1);
  const [a] = snap.armies;
  snap.factions.wei[0] = false;
  snap.armies.push(a, null, ...[{path:[0,4]}, {path:[-1,0]}, {t:80}, {seg:2}, {dead:true},
    {count:0}, {owner:'wei'}, {owner:'unknown'}].map((bad,i)=>({...a,id:10+i,...bad})));
  assert.ok(w.restore(snap));
  assert.deepEqual(w.armies.map(a=>a.id), [2]);
  assert.equal(w.send('zhao',[0,1],1).id, 3);
});

test('旧版战役地图可载入不含行军与着火字段的存档，并按原图继续行军', () => {
  for (const [legacy, original] of [[true,false], [false,true], [false,false]]) {
    const w = new World(buildStageLevel('stage4','zhao',legacy,original));
    const old = save(w);
    delete old.armies;
    old.cities.forEach(row => row.length = 3);
    assert.ok(w.restore(old));
    assert.equal(w.city('handan').burnUntil, -1);
    w.orderRatio('zhao', w.city('handan').id, w.city('jinyang').id, .5);
    w.update(.15);
    const resumed = new World(w.level);
    assert.ok(resumed.restore(save(w)));
    assert.deepEqual(resumed.armies, w.armies);
    assert.equal(resumed.armies.length, 1);
  }
});

test('拒绝缺失国家或存活国已丢都城的存档，读档失败不污染当前战局', () => {
  const w = new World(buildStageLevel('stage3'));
  const fresh = save(w);
  w.capture(w.capitalOf('wei'), w.player, 10);
  const copy = new World(w.level);
  const broken = save(w);
  delete broken.factions.wei;
  assert.equal(copy.restore(broken), false);
  broken.factions.wei = [true, 10];
  assert.equal(copy.restore(broken), false);
  assert.deepEqual(save(copy), fresh);
  assert.ok(copy.restore(save(w)));
  assert.equal(copy.faction('wei').alive, false);
});
