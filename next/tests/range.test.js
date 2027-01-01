import test from 'node:test';
import assert from 'node:assert/strict';
import { RangeSim } from '../src/range.js';
import { RANGE } from '../src/config.js';
import { STAGES } from '../src/map-data.js';
const DT = 1 / 60, make = (o = {}) => { const log = [], sim = new RangeSim({ seed: 4, emit: (k, e) => log.push([k, e]), ...o }); sim.phase = 'live'; return { sim, log }; }, run = (sim, s, f) => { for (let i = 0; i < s * 60 && sim.phase !== 'end'; i++) { f?.(); sim.step(DT); } };
test('どのステージでも、的は見える場所に、決めた距離で出る', () => {
  for (const stage in STAGES) for (const difficulty of ['easy', 'normal', 'hard']) { const { sim } = make({ stage, difficulty }); assert.equal(sim.actors.length, 1 + RANGE.targets); for (let n = 0; n < 40; n++) for (const a of sim.actors.slice(1)) { sim.spawn(a); const d = Math.hypot(a.x - sim.me.x, a.z - sim.me.z); assert.ok(d >= sim.far * 0.25 && d <= sim.far, `${stage} ${d}`); assert.ok(sim.phys.clear(sim.eye(sim.me), { x: a.x, y: a.y + 1.2, z: a.z })); assert.ok(!sim.phys.blocked(a.x, a.z, a.y)); } }
});
test('倒すと加点され、頭と速さで増え、すぐ次の的が出る', () => {
  const { sim, log } = make(), [me, a] = sim.actors; a.age = 0; sim.damage(a, me, 200, { head: true }); assert.equal(sim.score[0], RANGE.kill + RANGE.head + RANGE.quick); assert.equal(log.find(q => q[0] === 'point')[1].pt, 200); a.age = 9; run(sim, RANGE.again + 0.1); assert.ok(a.alive); a.age = 9; sim.damage(a, me, 200); assert.equal(sim.score[0], 300); assert.equal(me.kills, 2);
});
test('的は撃たず、自分は倒されず、スキルもメックも出ない。60秒で終わる', () => {
  const { sim, log } = make({ difficulty: 'hard' }); sim.me.cmd.skill = true; run(sim, 61); assert.equal(sim.phase, 'end'); assert.ok(log.every(([k, e]) => !['skill', 'core', 'coreWarn'].includes(k) && !(k === 'shot' && e.a !== sim.me))); assert.equal(sim.me.hp, sim.me.maxHp);
});
test('的は動き回っても、床から落ちたり壁に入ったりしない', () => {
  for (const stage in STAGES) { const { sim } = make({ stage, difficulty: 'hard', seed: 8 }); let moved = 0; run(sim, 50, () => { for (const a of sim.actors.slice(1)) { if (!a.alive) continue; moved += Math.hypot(a.vx, a.vz) * DT; assert.ok(!sim.phys.blocked(a.x, a.z, a.y, 1.15, 0.29), `${stage} ${a.act} ${a.air} ${[a.x, a.y, a.z]}`); } }); assert.ok(moved > 60, String(moved)); }
});
test('記録の名前は、武器と強さで分かれる', () => { assert.equal(make({ weapon: 'smg', difficulty: 'hard' }).sim.bestKey, 'smg-hard'); });
test('的の距離は、武器の間合いに合わせて変わる', () => { const far = w => make({ weapon: w }).sim.far; assert.ok(far('scatter') < far('smg') && far('smg') <= far('rifle') && far('rifle') <= RANGE.far); });
