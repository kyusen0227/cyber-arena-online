import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim.js';
import { MECH, MATCH, MOVE } from '../src/config.js';

const live = (o = {}) => { const s = new Sim({ seed: 1, ...o }); s.phase = 'live'; s.log = []; s.emit = (k, e) => s.log.push([k, e]); return s; };
const idle = s => { for (const a of s.actors) a.brain = null; return s; };
const run = (s, sec, f, dt = 1 / 60) => { for (let t = 0; t < sec - 1e-9; t += dt) { f?.(t); s.step(dt); } };
const away = (s, ...keep) => s.actors.forEach((a, i) => { if (!keep.includes(a)) Object.assign(a, { x: -20 + i, y: 0, z: 34 * (a.team ? -1 : 1) }); });
const count = (s, k) => s.log.filter(q => q[0] === k).length;
// 平らな場所で乗せて、起動が終わった状態にする
const ride = (o = {}) => { const s = idle(live(o)), a = s.actors[0], e = s.actors.find(q => q.team !== a.team); away(s, a, e); Object.assign(a, { x: 8, y: 0, z: 34, yaw: 0, hp: 60 }); s.board(a); run(s, MECH.boot + 0.05); Object.assign(e, { x: 8, y: 0, z: 24, protect: 0, hp: 100, maxHp: 100 }); s.log.length = 0; return { s, a, e }; };

for (const stage of ['station', 'sea', 'shrine']) test('オーバーコアは40秒で中央に出て、近づいた人が乗る。同時に1機だけ: ' + stage, () => {
  const s = idle(live({ stage })), M = s.map.mech, [a, b] = s.actors; away(s); run(s, MECH.first - MECH.warn - 0.1); assert.equal(count(s, 'coreWarn'), 0); run(s, 0.3); assert.equal(count(s, 'coreWarn'), 1); assert.equal(s.core.on, false);
  run(s, MECH.warn); assert.equal(s.core.on, true); assert.equal(count(s, 'core'), 1);
  // 床の上から届く場所があること
  let spot = null; for (let i = 0; i < 64 && !spot; i++) { const t = i / 64 * Math.PI * 2, x = M.x + Math.cos(t) * (M.r - 0.1), z = M.z + Math.sin(t) * (M.r - 0.1); if (!s.phys.blocked(x, z, M.y) && Math.abs(s.phys.ground(x, z, M.y) - M.y) < 0.1) spot = { x, z }; } assert.ok(spot);
  Object.assign(a, spot, { y: M.y }); s.step(1 / 60); assert.ok(a.mech > 0); assert.equal(s.core.rider, a.id); assert.equal(s.core.on, false); assert.equal(a.armor, MECH.armor); assert.ok(!s.phys.blocked(a.x, a.z, a.y, MECH.height, MECH.radius), '壁にめり込んでいる');
  run(s, 20); assert.equal(s.core.on, false); Object.assign(b, spot, { y: M.y }); s.step(1 / 60); assert.ok(!(b.mech > 0));
});
test('試合の終わりぎわには出ない', () => { const s = idle(live()); away(s); s.time = MECH.last - 1; s.core.t = 0.5; run(s, 3); assert.equal(s.core.on, false); });
test('起動中は動けず無敵、時間が来たら体力そのままで降りる', () => {
  const s = idle(live()), a = s.actors[0], e = s.actors.find(q => q.team !== a.team); away(s, a); Object.assign(a, { x: 8, y: 0, z: 34, hp: 60, hurtT: -99 }); s.board(a); a.cmd.f = 1; a.cmd.fire = true; run(s, MECH.boot - 0.1); assert.ok(Math.abs(a.z - 34) < 0.05); assert.equal(count(s, 'shell'), 0); s.damage(a, e, 50); assert.equal(a.armor, MECH.armor);
  a.cmd.f = 0; a.cmd.fire = false; a.hurtT = -99; run(s, MECH.time + 0.3); assert.ok(!(a.mech > 0)); assert.equal(a.hp, 60); assert.ok(a.alive); const q = s.log.find(q => q[0] === 'mechEnd'); assert.equal(q[1].why, 'time'); assert.equal(s.core.rider, -1); assert.ok(s.core.t > MECH.again - 2);
});
test('装甲が体力の代わりに受け、壊れると乗っていた人は生きたまま飛び出す', () => {
  const { s, a, e } = ride(); a.hp = 60; e.charge = 0; s.damage(a, e, 300, { kind: 'rifle', head: true }); assert.equal(a.hp, 60); assert.equal(a.armor, MECH.armor - 300); s.damage(a, e, 9999); assert.ok(!(a.mech > 0)); assert.ok(a.alive); assert.equal(a.hp, 60); assert.ok(e.charge >= MECH.reward); assert.ok(a.protect > 0); assert.equal(s.score[e.team], 0);
  assert.equal(s.log.find(q => q[0] === 'mechEnd')[1].why, 'break'); run(s, 2); s.damage(a, e, 999); assert.equal(a.alive, false);
});
test('リロードを押し続けると降りる。短く押しただけでは降りない', () => { const { s, a } = ride(); a.cmd.reload = true; run(s, MECH.eject - 0.2); a.cmd.reload = false; run(s, 0.1); assert.ok(a.mech > 0); a.cmd.reload = true; run(s, MECH.eject + 0.1); assert.ok(!(a.mech > 0)); assert.equal(s.log.find(q => q[0] === 'mechEnd')[1].why, 'eject'); });
test('キャノン: 直撃は中心の威力、そばは弱く、壁の裏と味方と自分には当たらない', () => {
  const { s, a, e } = ride(), mate = s.actors.find(q => q.team === a.team && q !== a), foe = s.actors.find(q => q.team !== a.team && q !== e); Object.assign(mate, { x: 9.5, y: 0, z: 24 }); Object.assign(foe, { x: 10.5, y: 0, z: 24, hp: 100, protect: 0 });
  a.yaw = 0; a.pitch = Math.atan2(1 - MECH.eye, 10); const hp = [a.hp, mate.hp]; a.cmd.fire = true; run(s, 0.3); a.cmd.fire = false; assert.equal(count(s, 'shell'), 1, '連射の間隔'); assert.equal(Math.round(100 - e.hp), MECH.gun.dmg); assert.ok(100 - foe.hp >= MECH.gun.min && 100 - foe.hp < MECH.gun.dmg, 'そば ' + foe.hp); assert.equal(mate.hp, hp[1]); assert.ok(a.hp >= hp[0]);
});
test('パンチは前だけに当たり、大きく飛ばす。押し続けても1回', () => {
  const { s, a, e } = ride(); Object.assign(e, { x: 8, z: 31.5, hp: 100 }); a.yaw = 0; a.cmd.skill = true; run(s, 0.7); assert.equal(100 - e.hp, MECH.fist.dmg); assert.ok(e.z < 27.5, 'z ' + e.z); assert.equal(count(s, 'swing'), 1); run(s, 2.5); assert.equal(count(s, 'swing'), 1); a.cmd.skill = false; run(s, 0.1);
  Object.assign(e, { x: 8, y: 0, z: 36.5, hp: 100, vx: 0, vz: 0, protect: 0 }); a.cmd.skill = true; run(s, 0.3); assert.equal(e.hp, 100, '後ろには当たらない');
});
test('大きな体: 弾は体の横幅と高さに当たり、頭への上乗せはない。低い通路には入れない', () => {
  const { s, a } = ride(), o = { x: 8 + MECH.hitR - 0.05, y: 2.5, z: 20 }, h = s.rayActor(o, { x: 0, y: 0, z: 1 }, a); assert.ok(h); assert.equal(h.head, false); assert.equal(s.rayActor({ ...o, y: MECH.height + 0.1 }, { x: 0, y: 0, z: 1 }, a), null);
  const d = s.rayActor({ x: a.x, y: 8, z: a.z }, { x: 0, y: -1, z: 0 }, a); assert.ok(Math.abs(8 - d.t - MECH.height) < 0.01);
  const n = s.nav.nodes.filter(q => !q.big), ok = n.find(q => !s.phys.blocked(q.x, q.z, q.y) && s.phys.blocked(q.x, q.z, q.y, MECH.height, MOVE.radius)); assert.ok(ok, '人だけが通れる低い場所がある');
});
for (const stage of ['station', 'sea', 'shrine']) test('CPU が乗ったメックは、中央から両チームの側まで歩いて行ける: ' + stage, () => {
  const s = live({ stage }), M = s.map.mech; for (const team of [0, 1]) { const p = s.map.spawns[team].map(q => s.nav.path(M, q, true)).filter(Boolean); assert.ok(p.length, '道がない ' + team); for (const q of p) for (const n of q) assert.ok(!s.phys.blocked(n.x, n.z, n.y, MECH.height, MECH.radius)); }
});
for (const stage of ['station', 'sea', 'shrine']) test('CPU だけの試合で、メックが取られ、使われ、終わる: ' + stage, () => {
  let boards = 0, shells = 0, ends = 0, stuck = 0, walk = 0, by = [0, 0];
  for (let seed = 1; seed <= 4; seed++) { const s = live({ stage, seed, human: false }); let px = 0, pz = 0, n = 0, still = 0; for (let i = 0; i < 300 * 60 && s.phase === 'live'; i++) { s.step(1 / 60); const r = s.actors[s.core.rider]; if (r && !r.boot) { assert.ok(!s.phys.blocked(r.x, r.z, r.y + 0.01, MECH.height, MECH.radius - 0.02), 'めり込み'); if (++n % 60 === 0) { const d = Math.hypot(r.x - px, r.z - pz); walk += d; still = d < 0.3 ? still + 1 : 0; if (still > 8) stuck++; px = r.x; pz = r.z; } } }
    boards += count(s, 'board'); shells += count(s, 'shell'); ends += count(s, 'mechEnd'); for (const q of s.log) if (q[0] === 'board') by[q[1].a.team]++; }
  console.log(stage, { boards, shells, ends, stuck, walk: Math.round(walk), by }); assert.ok(boards >= 4); assert.ok(shells > boards * 3); assert.ok(ends >= boards - 4); assert.ok(stuck < 5, '動けない ' + stuck);
});
