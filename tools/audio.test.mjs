import test from 'node:test';
import assert from 'node:assert/strict';

test('声部按手势初始化、按需合成，场景切换和后台停止已调度的声音', async (t) => {
  let timer = null, opens = 0, suspended = false;
  const voices = [], buffers = [];
  const context = {
    currentTime: 0,
    resume() { suspended = false; },
    suspend() { suspended = true; },
    createBuffer(channels, frames, hz) {
      const data = new Float32Array(frames);
      buffers.push(data);
      return { duration: frames / hz, getChannelData: () => data };
    },
    createGain() { return { gain: {}, connect() {}, disconnect() {} }; },
    createBufferSource() {
      return {
        playbackRate: {}, connect() {},
        start(when) { this.when = when; voices.push(this); },
        stop() { this.stopped = true; },
      };
    },
  };
  globalThis.wx = { createWebAudioContext() { opens++; return context; } };
  t.after(() => { delete globalThis.wx; });
  t.mock.method(globalThis, 'setInterval', fn => { timer = fn; return 1; });
  t.mock.method(globalThis, 'clearInterval', () => { timer = null; });
  const a = await import('../src/audio.js');
  a.setMusicScene('menu');
  a.cue('tap');
  assert.equal(opens, 0);
  a.unlockAudio();
  a.unlockAudio();
  assert.equal(opens, 1);
  assert.ok(voices.length > 0);
  const menu = voices.slice();
  a.setMusicScene('battle');
  assert.ok(menu.every(v => v.stopped));
  assert.ok(timer);
  a.setAudioOptions({ music: false });
  assert.equal(timer, null);
  assert.ok(voices.every(v => v.stopped));

  for (const name of ['tap','select','link','send','hit','capture','loseCity','upgrade','fire','fall','reward','win','lose']) {
    context.currentTime += 3;
    const n = voices.length;
    a.cue(name);
    const count = voices.length;
    assert.ok(count > n, name);
    a.cue(name);
    assert.equal(voices.length, count, name);
  }
  for (const data of buffers) {
    assert.ok(data.every(Number.isFinite));
    assert.ok(data.some(x => Math.abs(x) > .05));
    assert.ok(Math.abs(data[0]) < .001 && Math.abs(data.at(-1)) < .001);
  }
  const cached = buffers.length;
  a.setAudioOptions({ sound: false, music: true });
  assert.ok(voices.at(-1).stopped === undefined);
  const n = voices.length;
  a.cue('hit');
  assert.equal(voices.length, n);
  a.setAudioOptions({ sound: true });
  a.cue('fire');
  a.suspendAudio();
  assert.equal(timer, null);
  assert.ok(suspended && voices.at(-1).stopped);
  const hidden = voices.length;
  a.cue('tap');
  assert.equal(voices.length, hidden);
  a.resumeAudio();
  assert.ok(!suspended && timer);
  context.currentTime += 5;
  timer();
  assert.ok(voices.at(-1).when >= context.currentTime);
  assert.equal(buffers.length, cached);
  a.setMusicScene('off');
  assert.equal(timer, null);
});

test('旧版宿主缺少 Web Audio 时无声运行', async () => {
  const a = await import('../src/audio.js?unsupported');
  a.unlockAudio();
  a.setMusicScene('battle');
  a.cue('win');
  a.suspendAudio();
  a.resumeAudio();
});
