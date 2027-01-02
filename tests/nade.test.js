// グレネード: 投げ方、跳ね返り、爆風、CPU、通信
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim.js';
import { GRENADE, MECH } from '../src/config.js';
import { packSnap, readSnap, packEvent, readEvent, packInputs, readInputs, quantInput } from '../src/protocol.js';
import { RangeSim } from '../src/range.js';

const T = 1 / 60;
const field = (o = {}) => { const log = [], s = new Sim({ seed: 3, emit: (k, e) => log.push([k, e]), ...o }); s.phase = 'live'; s.core.t = 1e9; for (const a of s.actors) { a.brain = null; a.protect = 0; } return { s, log, a: s.actors[0] }; };
const clear = (s, keep) => s.actors.forEach((a, i) => { if (!keep.includes(a)) Object.assign(a, { x: 60 + i * 2, z: 60, alive: false, respawn: 1e9 }); });
const run = (s, sec) => { for (let i = Math.round(sec / T); i > 0; i--) s.step(T); };
const toss = (s, a, hold = 0) => { a.cmd.nade = true; s.step(T); run(s, hold); a.cmd.nade = false; run(s, GRENADE.wind + T * 2); };

test('押している間は投げず、離すと1個だけ飛ぶ。次は cd 秒たつまで投げられない', () => {
  const { s, a, log } = field(); clear(s, [a]); a.cmd.nade = true; run(s, 1); assert.equal(s.nades.length, 0); assert.ok(a.nadeH > 0.9);
  a.cmd.fire = true; run(s, 0.3); assert.equal(a.shots, 0, '振りかぶっている間は撃てない'); a.cmd.fire = false; a.cmd.nade = false; s.step(T); assert.equal(s.nades.length, 1);
  a.cmd.nade = true; run(s, 0.5); a.cmd.nade = false; run(s, 0.5); assert.equal(log.filter(q => q[0] === 'nade').length, 1); run(s, GRENADE.cd); toss(s, a); assert.equal(log.filter(q => q[0] === 'nade').length, 2);
});
test('軽く押しただけでも投げられ、決まった秒数で爆発する', () => {
  const { s, a, log } = field(); clear(s, [a]); toss(s, a); const t0 = s.clock - T * 2; assert.equal(s.nades.length, 1); let at = 0; while (!at && s.clock < 10) { s.step(T); if (log.some(q => q[0] === 'boom')) at = s.clock; } assert.ok(Math.abs(at - t0 - GRENADE.fuse) < 0.1, `${at - t0}`); assert.equal(s.nades.length, 0);
});
test('どのステージでも、壁や床の中へ入らず、外へも出ない', () => {
  for (const stage of ['station', 'sea', 'shrine']) {
    const { s, a } = field({ stage }), B = s.map.bounds; let hits = 0; const ps = [...s.map.points, ...s.map.spawns[0], ...s.map.spawns[1]];
    for (let i = 0; i < 500; i++) {
      const p = ps[i % ps.length]; Object.assign(a, { x: p.x, y: s.phys.ground(p.x, p.z, p.y + 0.2), z: p.z, yaw: i * 2.4, pitch: -1.2 + i % 13 * 0.2, vx: 0, vy: 0, vz: 0 }); const q = s.lob(a);
      for (let n = GRENADE.fuse * 60; n > 0; n--) { if (s.fly(q) > 1) hits++; assert.ok(Number.isFinite(q.x + q.y + q.z) && q.y > -0.01, `${stage} ${i} 床の下 ${q.y}`); const inn = s.map.solids.find(b => q.x > b.x0 + 0.01 && q.x < b.x1 - 0.01 && q.y > b.y0 + 0.01 && q.y < b.y1 - 0.01 && q.z > b.z0 + 0.01 && q.z < b.z1 - 0.01); assert.ok(!inn, `${stage} ${i} めり込み`); }
      assert.ok(Math.abs(q.x) < 90 && Math.abs(q.z) < 90, `${stage} 場外 ${q.x} ${q.z}`);
    } assert.ok(hits > 400, `跳ねた回数 ${hits}`); void B;
  }
});
const blast = (s, a, e, at) => { s.nades = [{ a, team: a.team, ...at, vx: 0, vy: 0, vz: 0, t: T, still: true }]; s.step(T); return e; };
test('爆風: 近いほど強い。味方と自分には当たらず、壁とドームで防げる', () => {
  const { s, a } = field(), e = s.actors[3], m = s.actors[1]; clear(s, [a, e, m]); const o = { x: 8, y: 0, z: 30 }, put = (q, x, z) => Object.assign(q, { x, y: 0, z, hp: 100, maxHp: 100, alive: true, hurtT: 0, vx: 0, vz: 0 });
  const dmg = d => { put(a, 8, 31); put(m, 8, 29); put(e, 8 + d, 30); blast(s, a, e, { ...o, y: 0.1 }); assert.equal(a.hp, 100); assert.equal(m.hp, 100); return 100 - e.hp; };
  const v = [0.5, 1.5, 3, GRENADE.radius * 0.93, GRENADE.radius + 0.5].map(dmg); assert.ok(v[0] > 75 && v[0] < 100, v); for (let i = 1; i < 5; i++) assert.ok(v[i] < v[i - 1], v); assert.equal(v[4], 0); assert.ok(v[3] >= GRENADE.min);
  put(a, 20, 30); put(e, 10, 30); s.domes = [{ id: 1, x: 10.5, y: 0, z: 30, r: 1.5, t: 5, team: e.team }]; blast(s, a, e, { ...o, y: 0.1 }); assert.equal(e.hp, 100, 'ドームで防ぐ'); s.domes = [];
  const w = s.map.solids.find(b => b.y0 <= 0 && b.y1 > 2.4 && b.x1 - b.x0 < 2.5 && b.z1 - b.z0 > 2 && !b.air); put(e, w.x1 + 0.6, (w.z0 + w.z1) / 2); blast(s, a, e, { x: w.x0 - 0.4, y: 0.1, z: (w.z0 + w.z1) / 2 }); assert.equal(e.hp, 100, '壁で防ぐ');
});
test('撃破した人の得点になり、投げたあとに倒されても爆発する。メックにも効く', () => {
  const { s, a, log } = field(), e = s.actors[3]; clear(s, [a, e]); Object.assign(e, { x: 8, y: 0, z: 30, hp: 40 }); Object.assign(a, { x: 20, z: 30 }); s.nades = [{ a, team: 0, x: 8.5, y: 0.1, z: 30, vx: 0, vy: 0, vz: 0, t: 0.3, still: true }]; a.alive = false; a.respawn = 9; run(s, 0.4); assert.equal(e.alive, false); assert.equal(s.score[0], 1); assert.equal(log.find(q => q[0] === 'kill')[1].kind, 'nade');
  Object.assign(e, { alive: true, hp: 100, x: 8, z: 30, mech: 20, armor: MECH.armor }); blast(s, a, e, { x: 8, y: 0.1, z: 30 }); const h = MECH.armor - e.armor; assert.ok(h > 90 && h < 150, h);
});
test('メックに乗っている間とスキル中は投げられない。倒されたら構えが消える', () => {
  const { s, a, log } = field(), e = s.actors[3]; clear(s, [a, e]); s.board(a); run(s, MECH.boot + 0.2); toss(s, a); assert.ok(!log.some(q => q[0] === 'nade')); a.mech = 0; a.sk = { k: 'beam', phase: 'charge', t: 0, tick: 0 }; a.nadeCd = 0; toss(s, a); assert.ok(!log.some(q => q[0] === 'nade'));
  a.sk = null; a.cmd.nade = true; run(s, 0.3); a.protect = 0; s.damage(a, e, 999); assert.equal(a.nadeH, 0); assert.equal(a.alive, false);
});
test('CPU は隠れた相手へ投げ、落ちてきた敵のグレネードからは離れる', () => {
  const { s, log } = field({ difficulty: 'hard', human: false }); for (const k of ['score']) s[k] = [0, 0]; s.target = 1e9; const M = new Sim({ seed: 5, difficulty: 'hard', human: false, emit: (k, e) => log.push([k, e]) }); M.phase = 'live'; M.target = 1e9; M.time = 1e9; for (let i = 0; i < 60 * 120; i++) M.step(T);
  const n = log.filter(q => q[0] === 'nade').length; assert.ok(n >= 4 && n < 60, `投げた数 ${n}`);
  const D = new Sim({ seed: 6, human: false }), a = D.actors[3]; D.phase = 'live'; D.core.t = 1e9; for (const q of D.actors) { q.protect = 0; if (q !== a) Object.assign(q, { brain: null, alive: false, respawn: 1e9 }); } Object.assign(a, { x: 8, y: 0, z: 30 }); D.nades = [{ a: D.actors[0], team: 0, x: 8.5, y: 0.1, z: 30, vx: 0, vy: 0, vz: 0, t: GRENADE.fuse - 0.1, still: true }]; for (let i = 0; i < 90; i++) D.step(T); assert.ok(Math.hypot(a.x - 8.5, a.z - 30) > 3.5, '離れていない');
});
test('射撃練習では早く補充される', () => { const s = new RangeSim({ seed: 1, emit() {} }); s.phase = 'live'; const a = s.me; toss(s, a); assert.ok(a.nadeCd > 1 && a.nadeCd < 5); run(s, 5); assert.equal(a.nadeCd, 0); });
test('通信: 入力、状態、投げた知らせ、爆発が変わらずに届く。壊れた知らせは捨てる', () => {
  const { s, a } = field(); a.cmd.nade = true; const i = quantInput(a, 9, 1.5, 3); assert.deepEqual(readInputs(packInputs([i])), [i]); a.nadeH = 0.25; a.nadeCd = 7.5; const r = readSnap(packSnap(s, a)); assert.equal(r.own.st.nadeH, 0.25); assert.equal(r.own.st.nadeCd, 7.5); assert.ok(r.actors[0].nadeH > 0); assert.equal(r.actors[1].nadeH, 0);
  const q = s.lob(a), e = readEvent(s, JSON.parse(JSON.stringify(packEvent(s, 'nade', { a, q })))).q; for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz']) assert.ok(Math.abs(e[k] - q[k]) < 1e-4); assert.equal(e.team, a.team); assert.equal(readEvent(s, packEvent(s, 'boom', { a, at: q, r: 4, nade: true })).nade, true); assert.equal(packEvent(s, 'clink', { a }), null);
  for (const d of [[1, 2], [1, 2, 3, 4, 5, null], [1, 2, 3, 4, 5, 1e9], 'x']) assert.throws(() => { const v = readEvent(s, [0, 'nade', 0, d]); if (!Number.isFinite(v.q.vz) || v.q.vz === 0) throw 0; });
});
