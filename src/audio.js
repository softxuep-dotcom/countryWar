// 《列国》声部。合成短音色，只缓存单音；节拍、和声和战斗音效共用 Web Audio 时钟。
// 不在 Phaser 的逐帧循环里合成，不依赖音频文件、解码器或联网下载。
const RATE = 24000;
const D4 = 293.665;
const tau = 2 * Math.PI;
const pitch = steps => 2 ** (steps / 12);
const wave = turns => Math.sin(tau * turns);
const decay = t => Math.exp(-t);

// [长度、起音、波形]。拨弦有轻微失谐和逐渐褪去的泛音，鼓皮击中后迅速降调。
const instruments = {
  string: [1.58, .003, (t, n) => {
    const p = D4 * t;
    return decay(3.1*t) * (.49*wave(p) + .21*wave(1.003*p)) +
      decay(7*t) * (.23*wave(2.004*p) + .15*wave(3.011*p)) +
      decay(16*t) * (.13*wave(5.03*p) + .06*wave(7.08*p) + .1*n);
  }],
  flute: [1.16, .047, (t, n) => {
    const p = D4 * 2 * t + .062*wave(7.4*t) - .24*(1-decay(48*t));
    return (.75*wave(p) + .16*wave(2*p) + .05*wave(3*p) + .072*n) *
      (1 - t/1.16) ** 1.65;
  }],
  chime: [.88, .002, t => decay(5*t) * .66*wave(2*D4*t) +
    decay(9*t) * (.26*wave(4.02*D4*t) + .08*wave(6.92*D4*t))],
  drum: [.56, .0015, (t, n) => {
    const p = 104*t + 1.92*(1-decay(73*t));
    return decay(10*t)*(.74*wave(p) + .23*wave(1.53*p)) +
      decay(29*t)*.18*wave(2.12*p) + decay(76*t)*.38*n;
  }],
  wood: [.14, .001, (t, n) => decay(42*t)*(.71*wave(535*t) +
    .21*wave(842*t)) + decay(96*t)*.4*n],
  metal: [.39, .001, (t, n) => decay(12*t)*(.35*wave(940*t) +
    .32*wave(1311*t) + .24*wave(2044*t)) + decay(46*t)*.92*n],
  wind: [.48, .12, (t, n) => .98*n*(1-t/.48) ** 2],
  flame: [1.05, .025, (t, n) => n*decay(3.3*t) *
    (1.05 + .18*wave(12*t) + .1*wave(43*t)) + .26*decay(4*t)*wave(82*t+2.7*(1-decay(14*t)))],
};

const samples = new Map();
function sample(name) {
  if (samples.has(name)) return samples.get(name);
  const [length, attack, synth] = instruments[name];
  const buffer = ctx.createBuffer(1, Math.round(RATE*length), RATE);
  const out = buffer.getChannelData(0);
  let seed = 197, noise = 0;
  const filter = name === 'flame' ? .12 : name === 'wind' ? .22 : .58;
  for (let i = 0; i < out.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    noise += filter * (seed/2147483648 - 1 - noise);
    const t = i / RATE;
    out[i] = Math.min(1, t/attack, (length-t)*60) * synth(t, noise);
  }
  samples.set(name, buffer);
  return buffer;
}

// [防重间隔，...声部]，每一声部为 [乐器、延迟秒数、移调半音、音量]。
const cues = {
  tap:      [.055, ['wood',0,3,.19]],
  select:   [.07, ['wood',0,-3,.14], ['string',.014,7,.14]],
  link:     [.06, ['string',0,0,.19], ['wood',0,0,.07]],
  send:     [.1, ['wind',0,8,.36], ['drum',.026,4,.29], ['drum',.125,0,.31]],
  hit:      [.14, ['drum',0,7,.22], ['metal',.012,-2,.15], ['metal',.044,4,.063]],
  capture:  [.2, ['drum',0,0,.21], ['string',0,7,.21], ['chime',.115,4,.17]],
  loseCity: [.28, ['drum',0,-3,.28], ['string',.01,2,.2], ['string',.15,-3,.2]],
  upgrade:  [.2, ['wood',0,-6,.16], ['string',0,4,.2], ['chime',.09,0,.2], ['chime',.2,7,.19]],
  fire:     [.35, ['wind',0,4,.33], ['drum',.09,-4,.27], ['flame',.12,-2,.46], ['flame',.31,4,.32]],
  fall:     [.65, ['drum',0,3,.33], ['drum',.12,2,.24], ['drum',.24,-3,.39],
    ['metal',.26,-14,.17], ['string',.27,-5,.24], ['string',.31,0,.18]],
  reward:   [.23, ['chime',0,2,.15], ['chime',.072,7,.17], ['chime',.16,12,.11]],
  win:      [1, ['drum',0,0,.3], ['string',0,0,.22], ['string',.14,4,.22], ['string',.28,7,.22],
    ['drum',.46,-2,.32], ['string',.46,12,.24], ['flute',.47,0,.18], ['chime',.67,7,.14]],
  lose:     [1, ['drum',0,-4,.3], ['flute',0,-8,.15], ['string',.25,2,.2],
    ['string',.55,-3,.23], ['string',.58,-10,.15]],
};

let ctx, hidden = false, unlocked = false, unavailable = false;
let music = true, sound = true, scene = 'off';
let timer = null, step = 0, next = 0, link = 0, hit = 0;
const voices = new Set();
const last = new Map();

function play(bg, when, kind, semitones, volume) {
  // 部分小游戏环境没有 onended 回调，按音频时钟兜底清理。
  const now = ctx.currentTime;
  for (const v of voices) {
    if (v.end > now) continue;
    try { v.gain.disconnect(); } catch { /* 老版本微信 */ }
    voices.delete(v);
  }
  if (voices.size >= 24) return;
  const buffer = sample(kind);
  const source = ctx.createBufferSource(), gain = ctx.createGain();
  const rate = pitch(semitones);
  source.buffer = buffer;
  source.playbackRate.value = rate;
  gain.gain.value = volume;
  source.connect(gain);
  gain.connect(ctx.destination);
  source.start(when);
  voices.add({ source, gain, bg, end: Math.max(when,ctx.currentTime) + buffer.duration/rate + .01 });
}

function stop(bg) {
  if (bg && timer !== null) {
    clearInterval(timer);
    timer = null;
  }
  if (!bg) last.clear();
  for (const v of voices) {
    if (v.bg !== bg) continue;
    voices.delete(v);
    try { v.source.stop(); } catch { /* 音符已播放完 */ }
    try { v.gain.disconnect(); } catch { /* 老版本微信 */ }
  }
}

// 两组八小节问答。数字是 D 宫五声音阶，空拍给战场提示留出空间。
const scale = [0,2,4,7,9,12,14,16,19];
const song = [
  '3-42--1-', '0---1-2-', '4-35--3-', '2-------',
  '1-20--1-', '3---2-1-', '0---3-4-', '5-------',
  '5---6-7-', '6-53--4-', '2---3-5-', '4-------',
  '3-21--0-', '1---3-2-', '1-20----', '--------',
];
const roots = [0,0,-3,-3,-5,-5,0,0,0,0,-3,-3,-5,-5,0,0];
function beat() {
  const battle = scene === 'battle';
  const interval = 30 / (battle ? 96 : 76);
  const now = ctx.currentTime;
  if (next < now) next = now + .01; // 手机掉帧时跳过积压的时值，不同时补播
  while (next < now + .38) {
    const bar = Math.floor(step/8) % song.length, i = step % 8;
    const note = song[bar][i], root = roots[bar];
    if (i === 0 || i === 4) {
      play(true, next, 'string', root - (i ? 5 : 12), i ? .049 : .078);
      if (battle) play(true, next, 'drum', i ? 4 : -2, i ? .061 : .09);
    }
    if (battle && i === 6 && bar%2) play(true, next, 'wood', -9, .04);
    if (!battle && (i === 2 || (i === 6 && bar%2))) {
      play(true, next, 'string', root + (i === 2 ? -5 : 0), .038);
    }
    if (note !== '-') {
      const lead = (bar >= 8) !== (step >= 128) ? 'flute' : 'string';
      const key = scale[note] - (lead === 'flute' ? 12 : 0);
      play(true, next+.018, lead, key, battle ? .052 : .077);
      if (i === 0) play(true, next+.31, 'string', scale[note], .021);
    }
    if (!battle && bar%4 === 3 && i === 4) play(true, next, 'chime', -5, .032);
    next += interval;
    step = (step+1) % 256;
  }
}

function disable() {
  unavailable = true;
  stop(true);
  stop(false);
  try { ctx?.close?.()?.catch?.(() => {}); } catch { /* 音频不可用时保留游戏 */ }
  ctx = null;
  samples.clear();
}

function tick() {
  try { beat(); } catch { disable(); }
}

function startMusic() {
  if (!ctx || !music || hidden || scene === 'off' || timer !== null) return;
  next = ctx.currentTime + .04;
  timer = setInterval(tick, 140);
  tick();
}

export function unlockAudio() {
  unlocked = true;
  if (hidden || unavailable || (!music && !sound)) return;
  try {
    if (!ctx) {
      const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
      ctx = globalThis.wx?.createWebAudioContext?.() || new Ctx();
    }
    if (ctx.state !== 'running') ctx.resume?.()?.catch?.(() => {});
    startMusic();
  } catch { disable(); }
}

export function cue(name) {
  if (!ctx || hidden || !sound || !Array.isArray(cues[name])) return;
  const [gap, ...layers] = cues[name];
  const now = ctx.currentTime, ago = now - (last.get(name) ?? -10);
  if (ago < gap) return;
  last.set(name, now);
  let shift = 0;
  if (name === 'link') {
    link = ago > .85 ? 0 : Math.min(5, link+1);
    shift = scale[link];
  }
  if (name === 'hit') shift = [0, 1, -2, .5][hit++ % 4];
  try {
    for (const [kind, delay, note, level] of layers) {
      play(false, now+delay, kind, note+shift, level);
    }
  } catch { disable(); }
}

export function setAudioOptions(options) {
  sound = options.sound ?? sound;
  music = options.music ?? music;
  if (!music) stop(true);
  if (!sound) stop(false);
  if (unlocked) unlockAudio();
}

export function setMusicScene(name) {
  if (scene === name) return;
  stop(true);
  scene = name;
  step = 0;
  startMusic();
}

export function suspendAudio() {
  hidden = true;
  stop(true);
  stop(false);
  try { ctx?.suspend?.()?.catch?.(() => {}); } catch { /* 微信可没有挂起接口 */ }
}

export function resumeAudio() {
  hidden = false;
  if (unlocked) unlockAudio();
}
