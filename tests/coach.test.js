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
test('オープンワールドの案内は、オープンワールドで、その場に来たときだけ出る', () => {
  const world = o => ({ phase: 'live', mode: 'roam', chests: [], opened: new Set(), save: { chests: 0 }, map: { pads: [{ from: { x: 90, y: 0, z: 0 } }] }, sites: [], clock: 5, heat: 0, ...o }), a = man({ x: 0, y: 0, z: 0, hop: null, low: false }), first = (o, t = {}, went = 6) => { const c = new Coach(t), s = world(o); c.went = went; let r; for (let i = 0; i < 60; i++) r = c.tick(1 / 30, a, s); return r.step.k; };
  const box = { chests: [{ id: 'a', x: 0, y: 0, z: 4 }] }; assert.equal(first({}), 'look'); assert.equal(first(box), 'chest'); assert.equal(first({ ...box, mode: 'team' }), 'look', 'ほかのルールでは出さない'); assert.equal(first({ ...box, opened: new Set(['a']) }), 'look'); const t = {}; first({ ...box, save: { chests: 1 } }, t); assert.equal(t.chest, 9, '一度開けた人には出さない');
  const pad = { map: { pads: [{ from: { x: 6, y: 0, z: 0 } }] } }; assert.equal(first(pad), 'pad'); for (const o of [pad, box]) assert.equal(first(o, {}, 0), 'move', 'まだ歩いていない人には、移動のしかたが先'); assert.equal(first({ sites: [{ on: true, hot: 0, x: 0, z: 40, r: 20 }] }), 'sneak'); assert.equal(first({ sites: [{ on: true, hot: 5, x: 0, z: 40, r: 20 }] }), 'look', '気づかれたあとは出さない'); assert.equal(first({ clock: 30 }), 'map'); assert.equal(first({ clock: 30, mapped: true }), 'look');
});
