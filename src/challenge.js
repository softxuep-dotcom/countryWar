import { kingdom, stageById } from './data/levels.js';

// 邀约只携带关卡、阵营和目标秒数，绝不接受存档、奖励或任意文案。
export function parseDuel(value) {
  if (typeof value !== 'string') return null;
  const match = /^stage([1-4])\.([a-z]{2,5})\.([1-9]\d{0,4})$/.exec(value);
  if (!match) return null;
  const [, num, player, time] = match;
  const stageId = 'stage' + num;
  if (!kingdom(player) || (num !== '4' && stageById(stageId).level.player !== player)) return null;
  return { stageId, player, seconds: Number(time) };
}

export function duelQuery({stageId,player,seconds}) {
  const code = [stageId, player, Math.floor(seconds)].join('.');
  return parseDuel(code) ? 'duel=' + code : '';
}

export function clock(seconds) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2,'0');
}

export function duelTitle({stageId, player, seconds}) {
  const k = kingdom(player);
  const score = clock(seconds);
  return stageId === 'stage4'
    ? '我用' + k.name + '国 ' + score + ' 一统天下！为家乡出战，你能更快吗？'
    : '《列国》' + stageById(stageId).name + '，我用了 ' + score + '。同一关，你能更快吗？';
}

export function duelVerdict(goal, actual) {
  const diff = Math.floor(actual) - goal;
  return diff === 0 ? '平分秋色 · 与好友用时相同' : diff < 0
    ? '挑战成功 · 快了 ' + clock(-diff) : '惜差 ' + clock(diff) + ' · 再试一次';
}
