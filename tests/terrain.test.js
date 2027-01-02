// 起伏のある地面。歩く、撃つ、道を探すが、描く形と同じ高さの上で成り立つか
import test from 'node:test';
import assert from 'node:assert/strict';
import { Terrain, FieldPhysics, FieldNav } from '../src/terrain.js';
import { Physics } from '../src/physics.js';
import { Nav } from '../src/nav.js';
import { Sim, newCmd } from '../src/sim.js';
import { MOVE } from '../src/config.js';

const box = (x, z, w, d, y0, y1) => ({ k: 'wall', w, h: y1 - y0, d, x, y: (y0 + y1) / 2, z, x0: x - w / 2, x1: x + w / 2, y0, y1, z0: z - d / 2, z1: z + d / 2 });
let seed = 1; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const hill = (x, z) => 6 * Math.exp(-(x * x + z * z) / 500) - 1.5 * Math.exp(-((x - 30) ** 2) / 40);
const walker = phys => { const s = new Sim({ seed: 1, human: false }); s.phase = 'live'; s.time = 1e6; s.phys = phys; s.nav = null; for (const a of s.actors) { a.brain = null; a.alive = a === s.actors[0]; a.respawn = 1e9; } const a = s.actors[0]; Object.assign(a, { cls: 'esper', weapon: 'rifle', cmd: newCmd(), protect: 0 }); s.core.t = 1e9; return { s, a }; };
const put = (a, phys, x, z, yaw = 0) => Object.assign(a, { x, z, y: phys.ground(x, z, 99), yaw, vx: 0, vy: 0, vz: 0, air: false });
const run = (s, t) => { for (let i = 0; i < t * 60; i++) s.step(1 / 60); };

test('高さの表は、格子の点では式どおりで、間は三角形の面になる', () => {
  const T = new Terrain(hill, 40);
  for (const [x, z] of [[0, 0], [10, -6], [-38, 22]]) assert.ok(Math.abs(T.at(x, z) - hill(x, z)) < 1e-5);
  const a = T.at(10, 4), b = T.at(12, 4), c = T.at(10, 6), d = T.at(12, 6);
  assert.ok(Math.abs(T.at(10.5, 4.5) - (a + (b - a) * 0.25 + (c - a) * 0.25)) < 1e-5, '手前の三角形'); assert.ok(Math.abs(T.at(11.5, 5.5) - (d + (c - d) * 0.25 + (b - d) * 0.25)) < 1e-5, '奥の三角形');
  assert.ok(Number.isFinite(T.at(500, -500)), '外側でも値がある'); const n = T.normal(8, 0); assert.ok(n.x > 0.1 && n.y > 0.8 && Math.abs(Math.hypot(n.x, n.y, n.z) - 1) < 1e-6);
});

test('坂を歩いても、足は地面から離れず、沈みもしない', () => {
  const T = new Terrain(hill, 40), P = new FieldPhysics([], T), { s, a } = walker(P); put(a, P, 0, 24, 0); a.cmd.f = 1; a.cmd.sprint = true; let top = 0;
  for (let i = 0; i < 60 * 5; i++) { s.step(1 / 60); assert.ok(Math.abs(a.y - T.at(a.x, a.z)) < 0.02, `高さのずれ ${a.y - T.at(a.x, a.z)}`); assert.ok(!a.air); top = Math.max(top, a.y); } assert.ok(top > 5.8, '頂上を越える ' + top); assert.ok(a.z < -15, '反対側まで進む ' + a.z);
});

test('急な崖は登れないが、飛び降りることはできる', () => {
  const T = new Terrain((x, z) => z < 0 ? 5 : 0, 20), P = new FieldPhysics([], T), { s, a } = walker(P); put(a, P, 0, 6, 0); a.cmd.f = 1; run(s, 3); assert.ok(a.y < 0.6 && a.z > -0.2, `登れない ${a.y},${a.z}`);
  for (let i = 0; i < 6; i++) { a.cmd.jump = i % 2 === 0; run(s, 0.5); } assert.ok(a.y < 2, '跳んでも登れない ' + a.y); a.cmd.jump = false; put(a, P, 0, -6, Math.PI); run(s, 3); assert.ok(a.y < 0.1 && a.z > 3, `降りられる ${a.y},${a.z}`);
});

test('弾は丘で止まり、谷の上は通る', () => {
  const T = new Terrain(hill, 60), P = new FieldPhysics([], T), o = { x: 0, y: T.at(0, 40) + 1.6, z: 40 }, r = P.ray(o, { x: 0, y: 0, z: -1 }, 100);
  assert.ok(r && Math.abs(o.y - T.at(0, 40 - r.t)) < 0.02, '当たった所は地面の上'); assert.ok(r.n.y > 0.7 && r.n.z > 0, '坂の向き'); assert.equal(r.solid, null);
  assert.ok(!P.clear(o, { x: 0, y: o.y, z: -40 })); assert.ok(P.clear({ x: 0, y: 9, z: 40 }, { x: 0, y: 9, z: -40 })); assert.ok(P.clear({ x: 20, y: T.at(20, 0) + 3, z: 0 }, { x: 40, y: 1.5, z: 0 }), '川の上'); assert.equal(P.ray({ x: 0, y: 20, z: 0 }, { x: 0, y: 1, z: 0 }, 100), null);
  const d = P.ray({ x: 30, y: 8, z: 0 }, { x: 0, y: -1, z: 0 }, 20); assert.ok(Math.abs(8 - d.t - T.at(30, 0)) < 0.01, '川底に届く'); assert.ok(T.at(30, 0) < -0.4);
});

test('広い場所用の判定は、全部の箱を調べたときと同じ答えを返す', () => {
  const solids = []; for (let i = 0; i < 260; i++) { const y = R() * 3, h = 0.3 + R() * 5; solids.push(box((R() - 0.5) * 110, (R() - 0.5) * 110, 0.3 + R() * 9, 0.3 + R() * 9, y, y + h)); }
  const flat = new Terrain(() => 0, 60), A = new Physics(solids), B = new FieldPhysics(solids, flat); let hits = 0;
  for (let i = 0; i < 4000; i++) { const o = { x: (R() - 0.5) * 112, y: R() * 6, z: (R() - 0.5) * 112 }, t = R() * 6.283, p = (R() - 0.5) * 1.2, axis = i % 20 === 0, d = axis ? { x: i % 40 ? 1 : 0, y: 0, z: i % 40 ? 0 : -1 } : { x: Math.cos(t) * Math.cos(p), y: Math.sin(p), z: Math.sin(t) * Math.cos(p) }, max = 5 + R() * 120, a = A.ray(o, d, max), b = B.ray(o, d, max); if (a) hits++;
    assert.equal(!!a, !!b, `${i}`); if (a) { assert.ok(Math.abs(a.t - b.t) < 1e-3, `${a.t} ${b.t}`); assert.equal(a.solid, b.solid); } }
  assert.ok(hits > 1000);
  for (let i = 0; i < 2000; i++) { const x = (R() - 0.5) * 110, z = (R() - 0.5) * 110, y = R() * 4; assert.equal(A.blocked(x, z, y), B.blocked(x, z, y)); assert.equal(A.ground(x, z, y), B.ground(x, z, y)); }
});

test('経路は坂を越え、壁をよけ、歩いた先で本当に通れる', () => {
  const T = new Terrain(hill, 40), P = new FieldPhysics([box(0, -12, 30, 1, 0, 8)], T), N = new FieldNav(P, { x: 38, z: 38 }), a = { x: 2, y: P.ground(2, 20, 99), z: 20 }, b = { x: 0, y: P.ground(0, -26, 99), z: -26 }, p = N.path(a, b);
  assert.ok(p && Math.hypot(p.at(-1).x - b.x, p.at(-1).z - b.z) < 1.5, '着く'); assert.ok(p.some(n => Math.abs(n.x) > 14), '壁を回る'); for (let i = 1; i < p.length; i++) assert.ok(Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z) < 1.5 && p[i].y - p[i - 1].y < 1);
  assert.ok(N.straight(a, { x: 2, y: P.ground(2, 8, 99), z: 8 }), '坂をまっすぐ歩ける'); assert.ok(!N.straight({ x: 0, y: P.ground(0, -8, 99), z: -8 }, { x: 0, y: P.ground(0, -16, 99), z: -16 }), '壁は通れない');
});

test('歩いて行けない所を目指したら、いちばん近い所までの道を返し、調べる量も決まった数で止まる', () => {
  const T = new Terrain(() => 0, 100), P = new FieldPhysics([box(0, 0, 6, 6, 0, 10)], T), N = new FieldNav(P, { x: 98, z: 98 }), p = N.path({ x: 60, y: 0, z: 0 }, { x: 0, y: 10, z: 0 });
  assert.ok(p && Math.hypot(p.at(-1).x, p.at(-1).z) < 6, '根元まで行く'); assert.ok(N.made < 16000, '作った点の数 ' + N.made); const t = performance.now(); for (let i = 0; i < 10; i++) N.path({ x: -60, y: 0, z: 30 }, { x: 0, y: 10, z: 0 }); assert.ok((performance.now() - t) / 10 < 40, '時間 ' + (performance.now() - t) / 10);
});

test('これまでのステージの経路と判定は、作り替えても変わらない', () => {
  const s = new Sim({ seed: 3, stage: 'shrine', human: false }), N = s.nav; assert.ok(N instanceof Nav && N.nodes.length > 3000); const p = N.path({ x: 0, y: 2, z: 27 }, { x: 0, y: 2, z: -27 }); assert.ok(p.length > 40); assert.equal(s.phys.ground(25, 3, 0), 0); const r = s.phys.ray({ x: 7.5, y: 3, z: 9 }, { x: 0, y: -1, z: 0 }, 9); assert.ok(Math.abs(r.t - 3) < 1e-9 && r.solid === null && r.n.y === 1);
  assert.ok(MOVE.step > 0);
});
