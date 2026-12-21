import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/game/World.js';
import { buildUnifyLevel } from '../src/data/levels.js';
import { simulate, summarize } from './balance.mjs';

test('越先灭玩家，秦随后灭越，统一与决赛统计各归其主', () => {
  const ids = ['han', 'yue', 'qin'];
  const w = new World({
    player: 'han', factions: ids.map(id => ({ id })),
    cities: ids.map((id, i) => ({
      id, owner: id, x: [0, 80, 320][i], y: 0, type: 'capital', troops: [1, 12, 40][i],
    })),
    roads: [['han', 'yue'], ['yue', 'qin']],
  });
  w.send('yue', [1, 0], 10);
  w.send('qin', [2, 1], 30);
  const result = simulate(w, []);
  assert.equal(result.winner, 'qin');
  assert.deepEqual(result.finalists, ['yue', 'qin']);
  const stats = summarize([result], ids);
  assert.equal(stats.afterPlayerOut, 1);
  assert.equal(stats.factions.find(f => f.id === 'yue').wins, 0);
});

test('超时局不计为任何一国取胜，统一时间也不含超时局', () => {
  const stats = summarize([{ player: 'han', winner: null, finalists: ['qin','yue'], seconds: 2400 }], ['qin','yue']);
  assert.equal(stats.timeouts, 1);
  assert.equal(stats.median, null);
  assert.ok(stats.factions.every(f => !f.wins));
});

test('旧版 51 城存档保留故鄣的归属、驻军和会稽经故鄣到吴的在途部队', () => {
  const w = new World(buildUnifyLevel('qin'));
  const snap = w.snapshot();
  assert.equal(snap.cities.length, 51);
  assert.deepEqual([36, 37, 27].map(i => w.cities[i].key), ['kuaiji','guzhang','wu']);
  snap.cities[37] = ['yue', 80, 3, false, -1, 0];
  snap.armies.push({ id: 7, owner: 'yue', count: 10, path: [36, 37, 27], seg: 1, t: 25 });
  assert.ok(w.restore(snap));
  assert.equal(w.city('guzhang').owner, 'yue');
  assert.equal(w.city('guzhang').troops, 80);
  assert.deepEqual(JSON.parse(JSON.stringify(w.snapshot())).armies, snap.armies);
});
