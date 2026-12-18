// 无头模拟：玩家位也交给 AI，跑多局检查规则能否分出胜负、单局时长、数值是否异常。
// 主线“一统天下”按七国逐一当玩家各跑一遍，用来校准选国界面上的难度标签。
// 用法：npm run sim  或  node tools/sim.mjs [局数]

import { STAGES, KINGDOMS, buildStageLevel, buildUnifyLevel } from '../src/data/levels.js';
import { World } from '../src/game/World.js';
import { AIController, aiParams } from '../src/game/AI.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RUNS = Number(process.argv[2]) || 30;
const DT = 0.1;
const LIMIT = 1500; // 25 分钟游戏时间算僵局
let failures = 0;
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const duels = [];
let unfinished = 0;

function checkConnected(world) {
  const seen = new Set([0]);
  const q = [0];
  while (q.length) {
    const c = q.pop();
    for (const { to } of world.adj[c]) if (!seen.has(to)) { seen.add(to); q.push(to); }
  }
  return seen.size === world.cities.length;
}

function simulate(label, level) {
  const probe = new World(level);
  if (!checkConnected(probe)) { console.error(`[${label}] 道路图不连通`); failures++; }
  const outcomes = { win: 0, lose: 0, stalemate: 0 };
  const durations = [];
  const kills = []; // 每局玩家灭国数
  const gaps = []; // 玩家两次灭国（或开局到第一次灭国）的间隔：相当于一次存档之间的游玩时长
  let maxArmies = 0;
  for (let run = 0; run < RUNS; run++) {
    const rng = mulberry32(run * 7919 + 17);
    const world = new World(level);
    const ais = level.factions.map((f) => new AIController(
      world, f.id, f.id === level.player ? aiParams({ preset: 'normal' }) : aiParams(f.ai), rng,
    ));
    let k = 0;
    let last = 0;
    let survivors = level.factions.length;
    let duelStart = null;
    while (!world.result && world.time < LIMIT) {
      world.update(DT);
      for (const ai of ais) ai.update(DT);
      for (const e of world.events) {
        if (e.type !== 'fall') continue;
        survivors--;
        if (level.stageId === 'stage4' && survivors === 2) duelStart = world.time;
        if (e.by === level.player) { k++; gaps.push(world.time - last); last = world.time; }
      }
      world.events.length = 0;
      maxArmies = Math.max(maxArmies, world.armies.length);
      for (const c of world.cities) {
        if (!Number.isFinite(c.troops) || c.troops < 0 || c.troops > world.capOf(c)) {
          console.error(`[${label}] 第 ${run} 局 ${c.name} 兵力异常: ${c.troops}`);
          failures++;
          world.result = 'error';
        }
      }
    }
    // 顺带检查存档往返不出错
    const copy = new World(level);
    if (!copy.restore(JSON.parse(JSON.stringify(world.snapshot())))) { console.error(`[${label}] 读档失败`); failures++; }
    kills.push(k);
    if (duelStart !== null && world.result !== 'error') {
      duels.push(world.time - duelStart);
      if (!world.result) unfinished++;
    }
    if (world.result === 'win' || world.result === 'lose') {
      outcomes[world.result]++;
      durations.push(world.time);
    } else if (world.result !== 'error') {
      outcomes.stalemate++;
    }
  }
  durations.sort((a, b) => a - b);
  gaps.sort((a, b) => a - b);
  const med = (arr) => (arr.length ? arr[Math.floor(arr.length / 2)] : 0);
  const avgKills = kills.reduce((s, x) => s + x, 0) / kills.length;
  console.log(`[${label}] 胜 ${String(outcomes.win).padStart(2)} / 负 ${String(outcomes.lose).padStart(2)} / 僵 ${outcomes.stalemate}`
    + ` | 中位时长 ${fmt(med(durations))} | 平均灭国 ${avgKills.toFixed(1)}`
    + ` | 灭国间隔中位 ${fmt(med(gaps))} | 在途部队最多 ${maxArmies}`);
}

console.log(`每种开局 ${RUNS} 局，玩家位由 normal AI 代打`);
for (const s of STAGES.slice(0, 3)) simulate(`第${s.num}关 ${s.name}`, buildStageLevel(s.id));
for (const k of KINGDOMS) simulate(`第4关 ${k.name}（标${k.difficulty}）`, buildUnifyLevel(k.id));
if (duels.length) {
  duels.sort((a, b) => a - b);
  const percentile = p => fmt(duels[Math.ceil(duels.length * p) - 1]);
  console.log(`第4关进入两国决战 ${duels.length} 局，决战中位 ${percentile(0.5)}，P95 ${percentile(0.95)}，到时仍未结束 ${unfinished} 局`);
}

if (failures) {
  console.error(`共 ${failures} 处异常`);
  process.exit(1);
}
