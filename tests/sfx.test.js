import test from 'node:test';
import assert from 'node:assert/strict';
import { IDS, lengthOf } from '../src/sfx.js';
import { LV, Audio3 } from '../src/audio.js';
import { WEAPONS } from '../src/config.js';

test('作った音にはすべて大きさが決めてある', () => {
  for (const id of IDS) assert.ok(LV[id.replace(/F$/, '')]?.length === 5, id); for (const id in LV) assert.ok(IDS.includes(id), id);
});
test('どの銃にも、自分用とほかの人用の銃声、時間の合うリロード音がある', () => {
  for (const w in WEAPONS) { assert.ok(IDS.includes(w) && IDS.includes(w + 'F'), w); const d = lengthOf('rl_' + w) - WEAPONS[w].reload; assert.ok(d > -0.2 && d < 0.1, `${w} ${d}`); }
});
const fake = () => { const log = [], P = () => ({ value: 1 }), N = () => ({ gain: P(), frequency: P(), pan: P(), playbackRate: P(), connect() {}, start(t) { log.push([this.buffer, t]); }, stop() { log.push('stop'); } }), ctx = { currentTime: 0, state: 'running' }; for (const k of ['Gain', 'BiquadFilter', 'StereoPanner', 'BufferSource']) ctx['create' + k] = N;
  const a = new Audio3(); a.ctx = ctx; a.master = {}; a.verb = {}; a.bank = Object.fromEntries(IDS.map(id => [id, [id + 0, id + 1, id + 2]])); return { a, log }; };
test('同じ音が2回続かず、命中の音は銃声の後に鳴る', () => {
  const { a, log } = fake(); for (let i = 0; i < 40; i++) { a.n = 0; a.play('shot', null, true, 'rifle'); } for (let i = 1; i < log.length; i++) assert.notEqual(log[i][0], log[i - 1][0]); log.length = 0; a.play('hit'); assert.ok(log[0][1] > 0);
});
test('倒されたりスキルを使ったりしたら、リロードの音を止める', () => {
  for (const k of ['die', 'sk_tank']) { const { a, log } = fake(); a.tn = a.ns = () => {}; a.play('reload', null, true, 'rifle'); a.play('reload', { x: 1, y: 0, z: 0 }, false, 'smg'); a.play(k, null, true); assert.equal(log.filter(x => x === 'stop').length, 1, k); }
});
test('車の音はどれも鳴り、エンジンの音は乗っている間だけ。部品は作り直さない', () => {
  for (const k of ['door', 'ignite', 'horn', 'crash', 'ram', 'bump', 'chute', 'put', 'unput', 'no']) { const { a } = fake(); let n = 0; a.tn = a.ns = () => n++; a.out = () => ({}); a.play(k, null, true, 9); assert.ok(n > 1, k); }
  const P = () => ({ value: 0, setTargetAtTime(v) { this.value = v; } }), a = new Audio3(); let made = 0; const N = () => { made++; return { gain: P(), frequency: P(), Q: P(), connect() {}, start() {} }; }; a.ctx = { state: 'running', currentTime: 0, createGain: N, createBiquadFilter: N, createOscillator: N, createBufferSource: N }; a.master = {};
  a.engine(null); assert.equal(made, 0, '乗るまでは何も作らない'); a.engine({ k: 0, gas: 0, skid: 0, air: false }); const n = made, slow = a.mot.osc[0][0].value; for (let i = 0; i < 100; i++) a.engine({ k: 1, gas: 1, skid: 9, air: false }); assert.equal(made, n); assert.ok(a.mot.osc[0][0].value > slow); assert.ok(a.mot.g.value > 0 && a.mot.sk.value > 0); a.engine(null); assert.equal(a.mot.g.value, 0); assert.equal(a.mot.sk.value, 0);
});
