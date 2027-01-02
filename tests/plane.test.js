// 飛行機。飛ぶ、下りる、飛び降りる、空の輪
import test from 'node:test';
import assert from 'node:assert/strict';
import { RoamSim, cleanRoam } from '../src/roam.js';
import { getIn, hurtCar, shown } from '../src/car.js';
import { above, spotOn } from '../src/plane.js';
import { HALF, WATER } from '../src/field.js';
import { PLANE, ROAM, CHIPS } from '../src/config.js';
import { STEPS, Coach } from '../src/coach.js';

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const make = (o = {}) => { const log = [], s = new RoamSim({ seed: 7, ...o }); s.emit = (k, e) => log.push([k, e]); s.askT = s.evT = s.lull = 1e9; s.rouse = () => {}; for (const S of [...s.sites, ...s.camps]) s.dismiss(S); return { s, m: s.me, c: s.cars.find(c => c.kind === 'plane'), log, of: k => log.filter(q => q[0] === k).map(q => q[1]) }; };
const run = (s, t, cmd = {}) => { for (let i = 0; i < t * 60; i++) { Object.assign(s.me.cmd, { f: 0, r: 0, jump: false, crouch: false, use: false, fire: false }, cmd); s.step(1 / 60); } };
const board = o => { const { s, m, c } = o; Object.assign(m, { x: c.x + 1, z: c.z + 1.6, y: c.y }); s.mates.forEach((a, i) => Object.assign(a, { x: c.x - 2 + i * 4, z: c.z + 3, y: c.y })); run(s, 0.1); assert.ok(s.car === c, '乗れる所'); run(s, 1 / 60, { use: true }); run(s, 3); assert.ok(m.ride === c, '乗っている'); return o; };
const put = (c, x, y, z, yaw = 0, u = PLANE.cruise) => Object.assign(c, { x, y, z, yaw, u, air: true, pitch: 0, roll: 0, spin: 0, bump: 0, climb: 0 });
// 輪や場所へ向けて飛ぶ
const steer = (c, r) => { const d = wrap(Math.atan2(c.x - r.x, c.z - r.z) - c.yaw), dy = r.y - 1.5 - c.y, h = dist(c, r); return { f: 0, r: clamp(-d * 2, -1, 1), jump: dy > h * 0.15 + 1, crouch: dy < -h * 0.15 - 1 }; };

test('滑走路から、仲間を乗せて飛び立てる。拠点を取らなくても乗れる', () => {
  const o = board(make()), { s, c, of } = o; assert.ok(shown(s, c)); assert.ok(s.mates.every(a => a.ride === c), '仲間も乗る'); const x = c.x; run(s, 4, { f: 1 }); assert.equal(of('takeoff').length, 1); assert.ok(c.air && c.hp === PLANE.hp); assert.ok(above(s, c) > 2.5, `${above(s, c)}`); assert.ok(c.x > x);
  for (const a of s.actors) if (a.ride) { const p = spotOn(c, PLANE.seats[a.seat]); assert.ok(Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z) < 1.2, '席からずれない'); }
});
test('手を離せば水平に飛び、上下左右へ動かせて、遅くても落ちない', () => {
  const { s, c } = board(make()); put(c, 0, 40, 0); run(s, 2); assert.ok(Math.abs(c.y - 40) < 1.5, `${c.y}`); put(c, 0, 40, 0); run(s, 1.5, { jump: true }); assert.ok(c.y > 46); put(c, 0, 40, 0); run(s, 1.5, { crouch: true }); assert.ok(c.y < 36);
  put(c, 0, 40, 0); run(s, 1, { r: 1 }); assert.ok(wrap(c.yaw) < -0.5 && c.roll < -0.3, '右へ曲がり、右へ傾く'); put(c, 0, 40, 0); run(s, 3, { f: 1 }); assert.ok(c.u > PLANE.cruise + 4); run(s, 4, { f: -1 }); assert.ok(c.u >= PLANE.slow - 0.6, `${c.u}`); assert.ok(c.y > 34, `${c.y}`);
});
test('見ている方へ機首が向く', () => { const { s, m, c } = board(make()); put(c, 0, 40, 0); m.yaw = 0; run(s, 0.1); m.yaw = 1; for (let i = 0; i < 90; i++) { m.yaw = 1 + (i % 2) * 0.01; run(s, 1 / 60); } assert.ok(Math.abs(wrap(c.yaw - 1)) < 0.25, `${c.yaw}`); });
test('空の輪は、上から順に全部くぐれて、時間が記録に残り、次は最高だけが変わる', () => {
  const o = board(make()), { s, c, of } = o; const lap = () => { for (let i = 0; i < 60 * 90 && of('lap').filter(e => e.st === 'done').length === n; i++) { const r = s.map.rings[s.lap.n]; run(s, 1 / 60, c.air ? steer(c, r) : { f: 1 }); } n++; }; let n = 0; lap(); const d = of('lap').filter(e => e.st === 'done'); assert.equal(d.length, 1, `${s.lap.n}`); assert.equal(c.hp, PLANE.hp, '何にも当たらない'); assert.ok(d[0].first && d[0].t > 20 && d[0].t < 90, `${d[0].t}`); assert.equal(s.save.air, Math.round(d[0].t * 10)); assert.equal(of('chip').length, 1); assert.ok(CHIPS[of('chip')[0].k]);
  s.save.air = 1; put(c, 100, 10, 27, -1.57); lap(); assert.equal(of('lap').filter(e => e.st === 'done').length, 2); assert.equal(s.save.air, 1, '遅い記録では変わらない'); assert.equal(of('chip').length, 1, '強化は最初だけ'); assert.equal(cleanRoam(s.data()).air, 1); assert.equal(cleanRoam({ air: 'x' }).air, 0);
});
test('輪は、空いた所にあり、地面からも建物からも離れている', () => { const { s } = make(); for (const r of s.map.rings) { assert.ok(Math.abs(r.x) < HALF - 10 && Math.abs(r.z) < HALF - 8, `${r.x},${r.z}`); assert.ok(r.y - s.map.terrain.at(r.x, r.z) > PLANE.ring, `${r.x},${r.z}`); for (const [x, y] of [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]]) assert.ok(!s.phys.solid(r.x + x, r.z, r.y + y, 0.5, 1), `${r.x},${r.z}`); assert.ok(r.y < PLANE.ceil - 5); } });
test('輪の途中で降りるとやり直し、時間がかかりすぎても止まる', () => { const { s, c, of } = board(make()); const r = s.map.rings[0]; put(c, r.x, r.y - 1.5, r.z + 8, 0); run(s, 1.2); assert.equal(s.lap.n, 1); s.lap.t = PLANE.lap; run(s, 0.1); assert.equal(s.lap.n, 0); assert.equal(of('lap').at(-1).st, 'gone'); });
test('ゆるやかに下りれば、地面にも水の上にも傷まず止まれて、また飛べる', () => {
  for (const [x, z, yaw, n] of [[136, 27, 1.57, '滑走路'], [130, 14, 0, '海']]) { const { s, c, of, log } = board(make()); put(c, x, 7, z, yaw, 13); for (let i = 0; i < 60 * 9 && c.air; i++) run(s, 1 / 60, { f: -1, crouch: above(s, c) > 3 }); assert.ok(!c.air, n); assert.equal(c.hp, PLANE.hp, n); assert.ok(of('carLand').length, n + ' ' + log.filter(q => ['crash', 'wreck', 'edge', 'carLand', 'takeoff'].includes(q[0])).map(q => q[0])); assert.equal(!!of('carLand')[0].wet, n === '海'); run(s, 6); assert.ok(Math.abs(c.u) < 2, `${n} ${c.u}`); assert.ok(Math.abs(c.y - Math.max(WATER, s.phys.ground(c.x, c.z, c.y + 0.5))) < 0.2); if (n === '海') { c.yaw = 3.14; run(s, 2.2, { f: 1 }); assert.ok(c.air, '水からも飛び立てる'); } }
});
test('建物には1回で壊れず、2回で壊れる。急に落ちると傷む', () => {
  const { s, c, of } = board(make()); const real = s.phys.solid; s.phys.solid = (x, z) => z < -10; put(c, 0, 40, 0); for (let i = 0; i < 90 && !of('crash').length; i++) run(s, 1 / 60); s.phys.solid = real; assert.equal(of('crash').length, 1); assert.ok(c.hp < PLANE.hp && c.hp > 40, `${c.hp}`); assert.equal(c.gone, 0);
  const b = board(make()); put(b.c, 132, 14, 100, 0, PLANE.top); b.c.pitch = -0.8; for (let i = 0; i < 90 && !b.of('crash').length && b.c.air; i++) { b.c.pitch = -0.8; run(b.s, 1 / 60, { crouch: true, f: 1 }); } assert.ok(b.c.hp < PLANE.hp, '水面でも、急なら傷む');
});
test('空で降りると落下傘で下り、無人の機体は落ちて、滑走路に戻る', () => {
  const o = board(make()), { s, m, c, of } = o; put(c, -20, 50, -20, 2.6); run(s, 0.1); run(s, 1 / 60, { use: true }); assert.ok(!m.ride && m.chute && s.mates.every(a => a.chute && !a.ride)); let low = 0; for (let i = 0; i < 60 * 20 && m.chute; i++) { run(s, 1 / 60, { f: 1 }); if (m.chute?.t > 2) low = Math.min(low, m.vy); } assert.ok(low > -6.5 && low < -4, `${low}`); assert.ok(!m.chute && m.hp === m.maxHp && !m.air); assert.ok(!s.phys.blocked(m.x, m.z, m.y), '立てる所に下りる'); run(s, 6); assert.ok(s.mates.every(a => !a.chute)); assert.equal(of('wreck').length, 1); assert.ok(!of('wreck')[0].mine); run(s, 26); assert.ok(shown(s, c)); assert.ok(dist(c, c.home) < 0.1 && c.hp === PLANE.hp && !c.lost && !c.air);
});
test('海の上へ下りても、岸に着く', () => { const { s, m, c } = board(make()); put(c, 131, 30, 90, 0.2); run(s, 0.1); run(s, 1 / 60, { use: true }); for (let i = 0; i < 60 * 15 && m.chute; i++) run(s, 1 / 60); assert.ok(!m.chute); run(s, 2); assert.ok(m.y > ROAM.deep && !s.phys.blocked(m.x, m.z, m.y) && m.alive, `${m.x},${m.y},${m.z}`); });
test('低い空と深い水の上では降りられず、止まった地面では普通に降りる', () => {
  const { s, m, c, of } = board(make()); put(c, 105, 2.8, 27, 1.57); c.climb = 0; run(s, 1 / 60); run(s, 1 / 60, { use: true }); assert.ok(m.ride === c, '乗っている'); assert.ok(of('afloat')[0].low); Object.assign(c, { x: 133, z: 120, y: WATER, air: false, u: 0, vx: 0, vz: 0 }); run(s, 0.1); run(s, 1 / 60, { use: true }); assert.ok(m.ride === c, '乗っている'); assert.ok(!of('afloat')[1].low);
  const b = board(make()); run(b.s, 1 / 60, { use: true }); assert.ok(!b.m.ride && !b.m.chute && !b.s.phys.blocked(b.m.x, b.m.z, b.m.y));
});
test('地図の外へは出ず、どんな操作でも値が壊れない', () => {
  for (let k = 0; k < 4; k++) { const { s, m, c } = board(make({ seed: 20 + k })); put(c, 0, 50, 0, k * 1.57); let out = 0; for (let i = 0; i < 60 * 20; i++) { run(s, 1 / 60, k ? { f: 1 } : { f: Math.sin(i / 40), r: Math.sin(i / 33), jump: Math.sin(i / 50) > 0.3, crouch: Math.sin(i / 50) < -0.6 }); out = Math.max(out, Math.abs(c.x), Math.abs(c.z)); assert.ok([c.x, c.y, c.z, c.yaw, c.pitch, c.roll, c.u, m.x, m.y, m.z].every(Number.isFinite)); assert.ok(c.y < PLANE.ceil + 1); if (!m.ride) break; } assert.ok(out <= HALF - 3 + 1e-6); }
});
test('壊れると、乗っている人は落下傘で逃れる。高く飛ぶ間は敵に見えない', () => {
  const { s, m, c, of } = board(make()); put(c, 0, 45, 0); run(s, 0.1); const e = s.actors.find(a => a.team !== m.team); Object.assign(e, { x: 4, y: 45 - PLANE.hide - 4, z: 4, alive: true, yaw: Math.atan2(4 - m.x, 4 - m.z) }); assert.equal(e.brain.visible(m), false); hurtCar(s, c, 1e6); assert.ok(of('wreck')[0].mine && m.chute && m.alive); });
test('飛行機の案内は、乗っている間だけ、順に出る', () => {
  const k = STEPS.filter(s => s.fly).map(s => s.k); assert.deepEqual(k, ['lift', 'rise', 'bank', 'sink', 'ring', 'bail']); const o = make(), t = new Coach({}), seen = new Set(); Object.assign(o.m, { x: o.c.x + 1, z: o.c.z + 1.6, y: o.c.y }); run(o.s, 0.1); const go = (sec, cmd) => { for (let i = 0; i < sec * 20; i++) { run(o.s, 1 / 20, cmd); const r = t.tick(1 / 20, o.m, o.s); if (r.step) seen.add(r.step.k); } }; go(3); assert.ok(seen.has('plane')); assert.ok(!seen.has('car')); getIn(o.s, o.m, o.c, 0); go(3); assert.ok(seen.has('lift')); go(6, { f: 1 }); go(3); assert.ok(seen.has('rise')); for (const x of seen) assert.ok(!STEPS.find(s => s.k === x).car, x);
});
