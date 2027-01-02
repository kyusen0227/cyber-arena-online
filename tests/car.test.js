import test from 'node:test';
import assert from 'node:assert/strict';
import { RoamSim } from '../src/roam.js';
import { getIn, getOut, hurtCar, shown, at } from '../src/car.js';
import { PAINTS, STICKERS, cleanPaint } from '../src/paint.js';
import { ROADS, WATER } from '../src/field.js';
import { CAR, ROAM } from '../src/config.js';
import { STEPS, Coach } from '../src/coach.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), ALL = ['bridge', 'wind', 'port', 'power', 'shrine'], wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const make = (o = {}) => { const log = [], s = new RoamSim({ seed: 7, ...o }); s.emit = (k, e) => log.push([k, e]); s.askT = s.evT = s.lull = 1e9; if (!o.wild) { s.rouse = () => {}; for (const S of [...s.sites, ...s.camps]) s.dismiss(S); } return { s, m: s.me, log, of: k => log.filter(q => q[0] === k).map(q => q[1]) }; };
const run = (s, t, cmd = {}) => { for (let i = 0; i < t * 60; i++) { Object.assign(s.me.cmd, { f: 0, r: 0, jump: false, use: false, fire: false }, cmd); s.step(1 / 60); } };
const by = (s, c, x = 1.9, z = 0) => { const p = at(c, [x, 0, z]); Object.assign(s.me, { x: p.x, z: p.z, y: s.phys.ground(p.x, p.z, c.y + 1), vx: 0, vz: 0 }); run(s, 0.1); };
const tap = s => { run(s, 1 / 60, { use: true }); run(s, 1 / 60); };
const place = (s, c, x, z, yaw) => { Object.assign(c, { x, z, y: s.phys.ground(x, z, s.map.terrain.at(x, z) + 1.5), yaw, vx: 0, vy: 0, vz: 0, u: 0, pitch: 0, roll: 0, air: false, last: null, from: null }); Object.assign(c.safe, { x, y: c.y, z, yaw }); };

test('車は街と拠点に置いてあり、どれも周りが空いている', () => {
  const { s } = make(); assert.equal(s.cars.filter(c => c.at === 'town').length, 2); for (const c of s.cars.filter(c => c.kind === 'car')) { assert.equal(shown(s, c), c.at === 'town', c.at); for (const z of [-1.25, 0, 1.25]) { const p = at(c, [0, 0, z]); assert.ok(!s.phys.blocked(p.x, p.z, c.y + 0.12, 1.3, CAR.r), `${c.at} の車が何かに重なっている`); } assert.ok([-1.55, 1.55].some(x => { const p = at(c, [x, 0, 0]); return !s.phys.blocked(p.x, p.z, s.phys.ground(p.x, p.z, c.y + 0.5)); }), 'ドアの横に立てる'); }
  const all = make({ save: { own: ALL } }).s; for (const c of all.cars.filter(c => c.kind === 'car')) assert.equal(shown(all, c), c.at === 'town' || ALL.includes(c.at), c.at);
});
test('そばで押すと乗り、仲間も乗りこみ、止まって押すと全員降りる', () => {
  const { s, m, of } = make(), c = s.cars[0]; by(s, c, 6); assert.equal(s.car, null); tap(s); assert.ok(!m.ride); by(s, c); assert.equal(s.car, c); tap(s); assert.equal(m.ride, c); assert.equal(m.seat, 0); run(s, 2.5); assert.deepEqual(s.mates.map(a => a.ride), [c, c]); assert.equal(new Set(c.riders).size, 4, '同じ席に二人は座らない');
  const ammo = m.ammo; run(s, 0.5, { fire: true }); assert.equal(m.ammo, ammo, '運転中は撃てない'); assert.equal(of('horn').length, 1, '押しっぱなしでも警笛は1回');
  tap(s); assert.ok(!m.ride && s.mates.every(a => !a.ride)); assert.ok(c.riders.every(r => !r)); for (const a of [m, ...s.mates]) { assert.ok(!a.low || a.brain); assert.ok(!s.phys.blocked(a.x, a.z, a.y), '降りた先は空いている'); assert.ok(dist(a, c) > 1.2 && dist(a, c) < 4); } assert.ok(dist(s.mates[0], s.mates[1]) > 0.6);
});
test('走る、曲がる、止まる。歩くより速く、速すぎない', () => {
  const { s, m } = make(), c = s.cars[0]; getIn(s, m, c, 0); place(s, c, 102, 30, 0); const z = c.z; run(s, 0.3, { f: 1 }); assert.ok(c.z < z, '前へ進む'); place(s, c, -20, 2, 1.57); let top = 0; for (let i = 0; i < 70; i++) { run(s, 1 / 60, { f: 1 }); top = Math.max(top, Math.hypot(c.vx, c.vz)); } assert.ok(top > 11, `1秒少しで ${top}`); const v = c.u; run(s, 0.9, { jump: true }); assert.ok(c.u < v - 6, 'ブレーキが効く');
  place(s, c, 3 + 6, -3, 0); const yaw = c.yaw; run(s, 0.6, { f: 1, r: 1 }); assert.ok(wrap(c.yaw - yaw) < -0.1, '右へ切ると右へ曲がる'); for (let i = 0; i < 1200; i++) { run(s, 1 / 60, { f: 1, r: Math.sin(i / 50) }); assert.ok(Math.hypot(c.vx, c.vz) < CAR.speed + 5); assert.ok([c.x, c.y, c.z, c.yaw, c.pitch, c.roll].every(Number.isFinite)); c.hp = CAR.hp; if (!m.ride) break; }
});
test('動いている車からは、止まってから降りる', () => { const { s, m } = make(), c = s.cars[0]; getIn(s, m, c, 0); place(s, c, -20, 2, 1.57); run(s, 1.2, { f: 1 }); assert.ok(c.u > CAR.hop); tap(s); assert.equal(m.ride, c, '走っている間は降りない'); run(s, 1); assert.ok(!m.ride); assert.ok(Math.hypot(c.vx, c.vz) < 1); });
test('どの道も、車の幅で通り抜けられる', () => {
  const { s } = make({ save: { own: ALL } }), P = s.phys, memo = new Map(), cell = (x, z, y) => { const Y = P.ground(x, z, y + 0.3, 0.2), k = `${x},${z},${Math.round(Y * 2)}`; let v = memo.get(k); if (v === undefined) memo.set(k, v = Y < ROAM.deep + 0.3 || P.blocked(x, z, Y + 0.12, 1.3, 1.1) ? null : { x, z, y: Y, k }); return v; };
  const seen = new Set(), q = [cell(6, 33, 2)], pts = []; while (q.length) { const n = q.pop(); if (seen.has(n.k)) continue; seen.add(n.k); pts.push(n); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const m = Math.abs(n.x + dx) < 137 && Math.abs(n.z + dz) < 137 && cell(n.x + dx, n.z + dz, n.y); if (m && m.y - n.y < 0.85 && n.y - m.y < 1.5 && !seen.has(m.k)) q.push(m); } }
  const near = (x, z) => pts.some(p => Math.hypot(p.x - x, p.z - z) < 2.5); for (const [i, o] of ROADS.entries()) for (let k = 0; k < o.p.length - 1; k++) { const [a, b] = [o.p[k], o.p[k + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = 0; t < l; t += 2) { const x = a[0] + (b[0] - a[0]) * t / l, z = a[1] + (b[1] - a[1]) * t / l; assert.ok(near(x, z), `道${i} の ${x | 0},${z | 0} に車で行けない`); } } for (const c of s.cars) assert.ok(near(c.x, c.z), `${c.at} の車が道に出られない`);
});
test('強くぶつけると傷み、ゆっくりなら傷まない', () => {
  const { s, m, of } = make(), c = s.cars[0]; getIn(s, m, c, 0); for (const [v, hurt] of [[4, false], [15, true]]) { c.hp = CAR.hp; c.bump = 0; place(s, c, 102, 30, 0); c.vz = 0; const w = s.phys; const real = w.blocked; w.blocked = (x, z) => z < 24; c.vz = -v; for (let i = 0; i < 100; i++) { if (c.z > 26.5) { c.vz = -v; c.vx = 0; } run(s, 1 / 60); if (of('crash').length) break; } w.blocked = real; assert.equal(c.hp < CAR.hp, hurt, `${v}m/s`); } assert.ok(m.hp === m.maxHp, '乗っている人は無事');
});
test('壊れると全員が投げ出され、車は時間がたつと元の場所に戻る', () => {
  const { s, m, of } = make(), c = s.cars[0]; by(s, c); tap(s); run(s, 2.5); place(s, c, -20, 2, 1.57); run(s, 0.1); hurtCar(s, c, 1e6); assert.equal(of('wreck').length, 1); assert.ok(of('wreck')[0].mine); assert.ok(!m.ride && m.alive && m.hp >= 1 && m.hp < m.maxHp); assert.ok(s.mates.every(a => !a.ride && a.alive)); assert.ok(!shown(s, c)); m.hp = 1; c.gone = 0; getIn(s, m, c, 0); hurtCar(s, c, 1e6); assert.ok(m.alive, '爆発では倒れない');
  Object.assign(m, { x: -60, z: 2 }); run(s, CAR.again + 1); assert.ok(shown(s, c)); assert.ok(dist(c, c.home) < 0.1); assert.equal(c.hp, CAR.hp);
});
test('乗っている間に撃たれると、車も傷み、自分の傷は軽い', () => { const { s, m } = make(), c = s.cars[0], e = s.actors.find(a => a.team); getIn(s, m, c, 0); m.protect = 0; s.damage(m, e, 40); assert.equal(m.maxHp - m.hp, 40 * CAR.share); assert.ok(Math.abs(CAR.hp - c.hp - 40 * (1 - CAR.share)) < 0.01); m.protect = 0; s.damage(m, e, 1e6); assert.ok(!m.ride); assert.equal(c.riders[0], null); });
test('敵をはね、味方ははねない。ゆっくりなら押しのけるだけ', () => {
  const { s, m, of } = make(), c = s.cars[0], e = s.actors.find(a => a.team), set = (a, v) => { place(s, c, -20, 2, 1.57); run(s, 0.05); c.vx = -v; c.vz = 0; Object.assign(a, { x: c.x - 3.2, y: c.y, z: c.z, alive: true, away: false, protect: 0, hp: a.maxHp, mech: 0, vx: 0, vz: 0, ramT: -9 }); }; getIn(s, m, c, 0); e.brain.update = () => {}; set(e, 14); run(s, 0.3); assert.equal(of('ram').length, 1); assert.ok(e.hp < e.maxHp || !e.alive); set(e, 3); run(s, 0.5); assert.equal(of('ram').length, 1); assert.ok(Math.abs(dist(e, c)) > 1, '重ならない');
  const a = s.mates[0]; if (a.ride) getOut(s, a); a.brain.update = () => {}; Object.assign(e, { alive: false, x: 90, z: 30 }); set(a, 14); const hp = a.hp; run(s, 0.2); assert.equal(a.hp, hp); assert.equal(of('ram').length, 1);
});
test('深い水に落ちると、少し前の場所へ戻る。前にも後ろにも動けないときも戻る', () => {
  const { s, m, of } = make(), c = s.cars[0]; getIn(s, m, c, 0); place(s, c, -20, 2, 1.57); Object.assign(c, { x: -40, z: 30, y: -3 }); run(s, 0.05); assert.equal(of('splash').length, 1); assert.ok(Math.abs(c.x + 20) < 2 && c.y > WATER); assert.ok(c.hp < CAR.hp && m.ride === c);
  Object.assign(c, { x: -24 }); c.from = null; const real = s.phys.blocked; s.phys.blocked = () => true; run(s, 1.2, { f: 1 }); run(s, 1.2, { f: -1 }); s.phys.blocked = real; assert.ok(Math.abs(c.x + 20) < 2, `戻った x=${c.x}`);
});
test('車の中では、宝箱、飛び台、おみくじ、地図の移動、メックが働かない', () => { const { s, m, of } = make({ save: { own: ['bridge'] } }), c = s.cars[0], q = s.chests.find(q => !q.lock), L = s.map.luck[0].box; getIn(s, m, c, 0); for (const p of [q, L, s.map.pads[0].from]) { Object.assign(c, { x: p.x, y: p.y, z: p.z, vx: 0, vz: 0 }); const d = s.cars[0]; for (let i = 0; i < 90; i++) { Object.assign(d, { x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0 }); run(s, 1 / 60); } } assert.deepEqual([of('chest').length, of('omi').length, of('hop').length], [0, 0, 0]); assert.equal(s.travel('bridge'), false); });
test('乗り捨てた車は、離れてしばらくすると戻る。エンジンの音は敵に聞こえる', () => {
  const { s, m } = make(), c = s.cars[0]; getIn(s, m, c, 0); place(s, c, -20, 2, 1.57); run(s, 0.1); getOut(s, m); const far = () => Object.assign(m, { x: 100, z: 30, y: s.phys.ground(100, 30, 50) }); for (let i = 0; i < CAR.idle + 2; i++) { far(); run(s, 1); } assert.ok(dist(c, c.home) < 0.1);
  const e = s.actors.find(a => a.team); let heard = 0; e.brain.update = () => {}; e.brain.hear = () => heard++; getIn(s, m, c, 0); place(s, c, -20, 2, 1.57); Object.assign(e, { x: -38, z: 8, y: 1, alive: true, away: false }); run(s, 1, { f: 1 }); assert.ok(heard > 0);
});
test('仲間は荷台から撃てる', () => { const { s, m, of } = make({ save: { own: [] } }), c = s.cars[0], e = s.actors.find(a => a.team); by(s, c); tap(s); run(s, 2.5); place(s, c, -20, 2, 1.57); run(s, 0.1); e.brain.update = () => {}; let n = 0; for (let i = 0; i < 420; i++) { Object.assign(e, { x: -34, z: 2, y: s.phys.ground(-34, 2, 20), alive: true, away: false, protect: 0, hp: 1e6, maxHp: 1e6, vx: 0, vz: 0 }); s.heat = 5; run(s, 1 / 60); } n = of('shot').filter(q => q.a.team === 0).length; assert.ok(n > 3, `${n}発`); assert.ok(m.ride); });
test('色とステッカーは、知らない値でも読める', () => { for (const bad of [null, 5, 'x', {}, { c: 'nope', s: 7 }, { c: 'toString', s: '__proto__' }]) { const p = cleanPaint(bad); assert.ok(PAINTS[p.c] && STICKERS[p.s]); } assert.deepEqual(cleanPaint({ c: 'aqua', s: 'cat', x: 1 }), { c: 'aqua', s: 'cat' }); let n = 0; const g = new Proxy({}, { get: () => () => { n++; }, set: () => true }); for (const k in STICKERS) { const was = n; STICKERS[k].draw(g, 512, 160); assert.equal(n > was, k !== 'none', k); } });
test('車の中の案内は、車のことだけ', () => { const c = new Coach({}), a = { alive: true, mech: 0, vx: 0, vz: 0, yaw: 0, shots: 0, cmd: {}, ride: {}, ammo: 1, weapon: 'rifle', cls: 'esper', charge: 100, nadeCd: 0 }, s = { mode: 'roam', phase: 'live', chests: [], map: { pads: [] }, sites: [], save: { chests: 0 }, clock: 0, heat: 0, opened: new Set() }; let step = null; for (let i = 0; i < 300; i++) step = c.tick(1 / 60, a, s).step; assert.ok(step.car); a.ride = null; step = c.tick(1 / 60, a, s).step; assert.ok(!step); assert.ok(STEPS.some(q => q.k === 'car')); });
