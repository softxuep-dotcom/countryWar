// 列国争霸平衡实验。每轮七雄依次坐玩家位，保留该位置的开局资源与敌方策略。
// node tools/balance.mjs --runs 10 --seed 17
// --uniform 全部使用普通 AI，不加载各国微调。--source 可指定另一份 src 目录。
// --players yue,shu 单独测其他玩家位置。--json 保留逐局数据。
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const step = 0.1;
const limit = 2400; // 游戏秒。超时单列，不能拿领先者或击败玩家的一方当冠军。

function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function simulate(world, controllers) {
  const alive = new Set(world.factions.keys());
  let finalists = [], opening, continued = false;
  for (let tick = 1; tick <= limit / step; tick++) {
    world.update(step);
    for (const e of world.events) {
      if (e.type !== 'fall') continue;
      alive.delete(e.faction);
      if (alive.size === 2) finalists = [...alive];
    }
    world.events.length = 0;
    if (alive.size === 1) break;
    // 玩家灭亡后解除战败停表，保留原来的玩家标记，避免把保护偏好转移给其他国家。
    if (world.result === 'lose') {
      continued = true;
      world.result = null;
    }
    if (tick === 120 / step) opening = Object.fromEntries(world.shares());
    for (const ai of controllers) ai.update(step);
  }
  return {
    player: world.player, winner: alive.size === 1 ? [...alive][0] : null,
    finalists, continued, seconds: Math.round(world.time), opening,
  };
}

export function summarize(rows, ids) {
  const completed = rows.filter(r => r.winner);
  const times = completed.map(r => r.seconds).sort((a, b) => a - b);
  const openings = rows.filter(r => r.opening);
  return {
    games: rows.length,
    timeouts: rows.length - times.length,
    playerWins: completed.filter(r => r.winner === r.player).length,
    afterPlayerOut: completed.filter(r => r.continued).length,
    median: times[Math.ceil(times.length * .5) - 1] ?? null,
    p95: times[Math.ceil(times.length * .95) - 1] ?? null,
    factions: ids.map(id => ({
      id, wins: completed.filter(r => r.winner === id).length,
      finalists: rows.filter(r => r.finalists.includes(id)).length,
      seatGames: rows.filter(r => r.player === id).length,
      seatWins: rows.filter(r => r.player === id && r.winner === id).length,
      citiesAt120: openings.length
        ? Number((openings.reduce((sum,r) => sum + (r.opening[id] || 0), 0) / openings.length).toFixed(2))
        : null,
    })).sort((a, b) => b.wins - a.wins || b.finalists - a.finalists),
  };
}

async function main() {
  const { values } = parseArgs({ options: {
    runs: { type: 'string', default: '10' }, seed: { type: 'string', default: '17' },
    players: { type: 'string', default: 'qin,chu,yan,zhao,qi,wei,han' },
    source: { type: 'string' }, uniform: { type: 'boolean' }, json: { type: 'boolean' },
  } });
  const runs = Number(values.runs), seed = Number(values.seed);
  if (!Number.isSafeInteger(runs) || runs < 1 || !Number.isSafeInteger(seed)) {
    throw new Error('--runs 需要正整数，--seed 需要整数');
  }
  const source = values.source ? pathToFileURL(resolve(values.source) + '/') : new URL('../src/', import.meta.url);
  const { buildUnifyLevel } = await import(new URL('data/levels.js', source));
  const { World } = await import(new URL('game/World.js', source));
  const { AIController, aiParams } = await import(new URL('game/AI.js', source));
  const rows = [];
  const levels = values.players.split(',').map(id => buildUnifyLevel(id.trim()));
  for (let i = 0; i < runs; i++) {
    for (const level of levels) {
      const world = new World(level);
      const rng = mulberry32(seed + i * 7919);
      const ais = level.factions.map(f => new AIController(world, f.id,
        aiParams(values.uniform || f.id === level.player ? { preset: 'normal' } : f.ai), rng));
      rows.push({ seed: seed + i * 7919, ...simulate(world, ais) });
    }
  }
  const summary = summarize(rows, levels[0].factions.map(f => f.id));
  const settings = { runs, seed, step, limit, uniform: !!values.uniform };
  if (values.json) console.log(JSON.stringify({ settings, summary, rows }, null, 2));
  else {
    const { factions, ...stats } = summary;
    console.log(settings, stats);
    console.table(factions);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main();
