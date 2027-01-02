import test from 'node:test';
import assert from 'node:assert/strict';
import { SONGS, CHORD, barNotes, lengthOf, stepSec, levelOf } from '../src/score.js';
import { Deck, Music } from '../src/music.js';

const pc = m => ((m % 12) + 12) % 12, all = (name, o) => Array.from({ length: lengthOf(SONGS[name]) }, (_, b) => barNotes(name, b, o));
const modes = [0, 1, 2].flatMap(level => [false, true].map(mech => ({ level, mech })));

test('どの曲も、音が小節の中で始まり、長さと強さが正しい', () => {
  for (const n in SONGS) for (const o of modes) for (const bar of all(n, o)) for (const [t, id, m, l, v] of bar) { assert.ok(Number.isInteger(t) && t >= 0 && t < 16, `${n} ${id} ${t}`); assert.ok(l > 0 && l <= 32 && v > 0 && v <= 1.01, `${n} ${id} 長さ${l} 強さ${v}`); assert.ok(m === null || m >= 28 && m <= 88, `${n} ${id} ${m}`); }
});
test('伸びるメロディは、鳴っている和音と半音でぶつからない', () => {
  for (const n in SONGS) { const S = SONGS[n], k = S.parts[S.form[0]].ch.length; for (let b = 0; b < lengthOf(S); b++) { const P = S.parts[S.form[Math.floor(b / k)]], ch = CHORD[P.ch[b % k]]; for (const L of [P.lead, P.bell]) for (const [t, m, l] of L ? L[b % L.length] : []) if (l >= 4) for (const q of ch.v) assert.notEqual(pc(m - q), 1, `${n} ${b}小節 ${t}: ${m} と ${q}`); } }
});
test('激しいほど音が増え、メックでは低い太鼓とギターが加わる', () => {
  for (const n of ['station', 'sea', 'shrine', 'roam']) { const c = [0, 1, 2].map(level => all(n, { level }).flat().length); assert.ok(c[0] < c[1] && c[1] < c[2], c.join()); const has = (o, id) => all(n, o).every(b => b.some(q => q[1] === id)); assert.ok(has({ level: 2, mech: true }, 'gtr') && has({ level: 2, mech: true }, 'tom')); }
  assert.deepEqual([levelOf({ heat: 0 }), levelOf({ heat: 0.4 }), levelOf({ heat: 0.9 }), levelOf({ heat: 0, final: true }), levelOf({ heat: 0, mech: true })], [0, 1, 2, 2, 2]);
});
test('オープンワールドの曲は、歩いている間は太鼓が鳴らず、戦うと加わる', () => {
  const DRUM = ['kick', 'snare', 'clap', 'hat', 'open', 'ride', 'crash', 'tom', 'rise'], n = level => all('roam', { level }).flat().filter(q => DRUM.includes(q[1])).length; assert.equal(n(0), 0); assert.ok(n(1) > 200 && n(2) > n(1)); assert.ok(all('roam', { level: 0 }).every(b => b.length > 4), '静かな間も伴奏は続く');
});
test('残り1分の転調で、打楽器以外がそろって上がる', () => {
  const a = barNotes('station', 20, { level: 2 }), b = barNotes('station', 20, { level: 2, key: 2 }); a.forEach((q, i) => assert.equal(b[i][2], q[2] === null ? null : q[2] + 2));
});

// 音を出さない代わりの部品。鳴らした時刻だけを記録する
function fake() {
  const log = [], P = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} }), N = () => ({ gain: P(), frequency: P(), Q: P(), pan: P(), delayTime: P(), playbackRate: P(), connect() {}, disconnect() {}, start(t) { log.push(t); }, stop() {} });
  const c = { currentTime: 0, state: 'running', destination: {} }; for (const k of ['Gain', 'BiquadFilter', 'Convolver', 'Delay', 'StereoPanner', 'BufferSource']) c['create' + k] = N; return { c, log };
}
const bank = new Proxy({}, { get: () => [[60, {}]] });
const music = () => { const f = fake(), m = new Music(); Object.assign(m, { c: f.c, bank, dip: f.c.createGain(), wall: f.c.createBiquadFilter(), gain: f.c.createGain() }); return { m, ...f }; };
const pass = (m, c, sec, dt = 0.06) => { for (let t = 0; t < sec; t += dt) { c.currentTime += dt; m.tick(); } };

test('細かく予約しても、まとめて予約しても、同じ音が同じ時刻に1回ずつ鳴る', () => {
  const run = dt => { const { c, log } = fake(), D = new Deck(c, bank, 'station', {}, 0); for (let t = dt; t < 12; t += dt) D.run(t, () => ({ level: 1 })); D.run(12, () => ({ level: 1 })); return log.map(t => t.toFixed(4)).sort(); };
  const a = run(0.05); assert.deepEqual(a, run(3)); assert.ok(a.length > 200);
});
test('画面が止まっていても、戻ったときに音がまとめて鳴らない', () => {
  const { m, c, log } = music(); m.play('station'); pass(m, c, 2); const n = log.length; c.currentTime += 5; m.tick(); assert.ok(log.length - n < 25, String(log.length - n)); assert.ok(log.slice(n).every(t => t >= c.currentTime));
});
test('GO までは溜めだけで、合図と同時に1拍目が来る', () => {
  const { m, c, log } = music(); m.play('station', { hold: true }); const n = log.length; pass(m, c, 3); assert.equal(log.length, n); m.drop(); m.tick(); assert.ok(log.length > n && log[n] - c.currentTime < 0.05); assert.equal(m.deck.bar, 0); m.drop(); assert.equal(m.want, 'station');
});
test('勝ちの曲は4小節で終わり、タイトルの曲へつながる', () => {
  const { m, c } = music(); m.play('win'); pass(m, c, 5); assert.equal(m.want, 'win'); pass(m, c, 5); assert.equal(m.want, 'title'); assert.equal(m.deck.name, 'title'); const d = m.deck; m.play('title'); assert.equal(m.deck, d);
});
test('戦うと激しくなり、離れると静まる', () => {
  const m = new Music(); m.feel(0.1, { add: 0.9 }); assert.equal(levelOf(m.m), 2); for (let i = 0; i < 50; i++) m.feel(0.1, {}); assert.equal(levelOf(m.m), 1); for (let i = 0; i < 100; i++) m.feel(0.1, {}); assert.equal(levelOf(m.m), 0);
});
test('1音も途切れずに、曲の最後から頭へ戻る', () => { const S = SONGS.sea, { c } = fake(), D = new Deck(c, bank, 'sea', {}, 0), sec = lengthOf(S) * 16 * stepSec(S); D.run(sec + 1, () => ({ level: 1 })); assert.equal(D.bar, lengthOf(S)); });
test('試合のあいだ、曲が止まらず拍もずれない', () => { const { m, c, log } = music(); m.play('station'); pass(m, c, 30); const bar = 16 * stepSec(SONGS.station); assert.ok(Math.abs(m.deck.bar - 30 / bar) < 1.5, String(m.deck.bar)); assert.ok(Math.abs(m.deck.t - 0.05 - m.deck.bar * bar) < 1e-6); let gap = 0; log.sort((a, b) => a - b).forEach((t, i) => { if (i) gap = Math.max(gap, t - log[i - 1]); }); assert.ok(gap < 0.3, String(gap)); });
