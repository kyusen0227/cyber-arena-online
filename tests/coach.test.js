import test from 'node:test'; import assert from 'node:assert/strict';
import { Coach, STEPS, cleanTaught } from '../src/coach.js';
const man = o => ({ alive: true, mech: 0, vx: 0, vz: 0, yaw: 0, shots: 0, ammo: 30, weapon: 'rifle', cls: 'esper', charge: 0, sk: null, cloak: 0, reload: 0, slide: 0, air: false, cmd: {}, ...o }), sim = { phase: 'live', mode: 'team' };
const go = (c, a, sec, f) => { let r; for (let i = 0; i < sec * 30; i++) { f?.(i); r = c.tick(1 / 30, a, sim); } return r; };
test('まだしていない操作を1つずつ案内し、できたら次へ進む', () => {
  const t = {}, c = new Coach(t), a = man(); assert.equal(go(c, a, 1).step, null); assert.equal(go(c, a, 1).step.k, 'move');
  a.vx = 6; go(c, a, 1.2); a.vx = 0; assert.equal(t.move, 9); assert.equal(go(c, a, 1.3).step.k, 'look');
  go(c, a, 1, () => { a.yaw += 0.06; }); assert.equal(go(c, a, 1.3).step.k, 'fire'); a.shots = 5; assert.equal(c.tick(0.03, a, sim).changed, true); assert.equal(go(c, a, 1.3).step.k, 'run');
});
test('弾が減ったときと、スキルがたまったときは、その案内を先に出す', () => {
  const c = new Coach({}), a = man({ ammo: 10 }); assert.equal(go(c, a, 2).step.k, 'reload'); a.reload = 1; go(c, a, 0.1); a.reload = 0; a.ammo = 30; a.charge = 100; assert.equal(go(c, a, 1.3).step.k, 'skill');
  assert.notEqual(new Coach({}).tick(3, man({ charge: 100 }), { phase: 'live', mode: 'range' }).step?.k, 'skill');
});
test('しないままなら一度引っ込め、2回見せたら終わりにする。倒れている間とメックでは出さない', () => {
  const t = {}, c = new Coach(t), a = man(); go(c, a, 13); assert.equal(t.move, 1); assert.notEqual(go(c, a, 2).step.k, 'move'); c.start(); go(c, a, 13); assert.equal(t.move, 2); c.start(); assert.equal(go(c, a, 2).step.k === 'move', false);
  a.alive = false; assert.equal(c.tick(0.1, a, sim).step, null); a.alive = true; a.mech = 20; assert.equal(go(c, a, 3).step, null);
});
test('全部できた人には何も出さない。保存した値が壊れていても動く', () => {
  const c = new Coach(Object.fromEntries(STEPS.map(s => [s.k, 9]))); assert.equal(go(c, man({ ammo: 1, charge: 100 }), 5).step, null);
  assert.deepEqual(cleanTaught({ move: 9, look: 'x', bad: 3 }), { move: 9 }); for (const v of [null, undefined, 'a', 5, []]) assert.deepEqual(cleanTaught(v), {});
});
