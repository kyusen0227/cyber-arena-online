import test from 'node:test';
import assert from 'node:assert/strict';
import { assist } from '../src/assist.js';
import { Sim } from '../src/sim.js';

// 自分と敵1人だけを、見通しのよい通りに向かい合わせる
const scene = () => { const sim = new Sim({ seed: 3 }); for (const a of sim.actors) a.alive = false; const me = sim.actors[0], e = sim.actors[3]; Object.assign(me, { alive: true, x: 8, y: 0, z: 30, yaw: 0, pitch: 0 }); Object.assign(e, { alive: true, x: 8, y: 0, z: 18, protect: 0, cloak: 0 }); return { sim, me, e, S: { id: -1 } }; };
test('敵の近くでは視点がゆるみ、離れていれば変わらない', () => {
  const { sim, me, S } = scene(); assert.ok(assist(sim, me, S, 'mid', true) < 0.7); me.yaw = 0.5; assert.equal(assist(sim, me, S, 'mid', true), 1); me.yaw = 0; assert.equal(assist(sim, me, S, 'off', true), 1);
});
test('止まっている敵には吸い付かず、動いた分の一部だけ追う', () => {
  const { sim, me, e, S } = scene(); me.yaw = 0.02; for (let i = 0; i < 60; i++) assist(sim, me, S, 'high', true); assert.equal(me.yaw, 0.02);
  me.yaw = 0; assist(sim, me, S, 'high', true); e.x += 0.1; assist(sim, me, S, 'high', true); const turn = -Math.atan(0.1 / 12); assert.ok(me.yaw < turn * 0.3 && me.yaw > turn, String(me.yaw));
});
test('何も操作していなければ、敵が動いても向きは変わらない', () => { const { sim, me, e, S } = scene(); assist(sim, me, S, 'high', false); e.x += 0.1; assist(sim, me, S, 'high', false); assert.equal(me.yaw, 0); });
test('壁の向こう、姿を消した敵、復帰直後の敵、味方には働かない', () => {
  for (const f of [q => { q.e.cloak = 2; }, q => { q.e.protect = 1; }, q => { q.e.team = 0; }, q => { q.me.z = 36; q.me.x = 0; q.e.x = 0; q.e.z = 28; }]) { const q = scene(); f(q); assert.equal(assist(q.sim, q.me, q.S, 'high', true), 1); }
});
