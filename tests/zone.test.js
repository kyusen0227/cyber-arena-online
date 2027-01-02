import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim.js';
import { ZONE, MODES } from '../src/config.js';
import { STAGES } from '../src/map-data.js';
import { packSnap, readSnap, packEvent, readEvent } from '../src/protocol.js';
import { RemoteSim } from '../src/remote.js';
import { HostSession } from '../src/session.js';

const DT = 1 / 60, quiet = (o = {}) => { const log = [], sim = new Sim({ seed: 5, mode: 'zone', emit: (k, e) => log.push([k, e]), ...o }); for (const a of sim.actors) { a.brain = null; a.protect = 99; } sim.phase = 'live'; return { sim, log }; };
const put = (sim, a, i = sim.zone.i) => { const q = sim.map.zones[i]; Object.assign(a, { x: q.x + (q.r > 4.5 ? 3 : 1), y: q.y, z: q.z, vx: 0, vz: 0 }); };
const run = (sim, s) => { for (let i = 0; i < s * 60; i++) sim.step(DT); };
test('エリアは、どの場所も両チームからほぼ同じ距離で、立てる場所が十分ある', () => {
  for (const stage in STAGES) { const { sim } = quiet({ stage }); sim.map.zones.forEach((q, i) => { assert.ok(sim.stand[i].length >= 20, `${stage} ${i} ${sim.stand[i].length}`); const d = [0, 1].map(t => { const s = sim.map.spawns[t][2]; return Math.hypot(s.x - q.x, s.z - q.z); }); assert.ok(Math.abs(d[0] - d[1]) < 3, `${stage} ${i} ${d}`); }); }
});
test('始まるまでは得点にならず、片方だけなら1秒1点、両方いれば止まる', () => {
  const { sim } = quiet(), [a, , , b] = sim.actors; put(sim, a); run(sim, ZONE.first - 0.5); assert.deepEqual(sim.score, [0, 0]); run(sim, 0.6); const s0 = sim.score[0]; run(sim, 3); assert.ok(Math.abs(sim.score[0] - s0 - 3) < 0.05); assert.equal(sim.zone.own, 0); assert.ok(a.cap > 3);
  put(sim, b); run(sim, 0.1); const s1 = sim.score[0]; run(sim, 2); assert.ok(sim.score[0] - s1 < 0.05 && sim.score[1] === 0); assert.ok(sim.zone.both); a.x += 20; run(sim, 1); assert.ok(sim.score[1] > 0.9); assert.equal(sim.zone.own, 1);
});
test('時間がたつと次の場所へ移り、最後まで行くと最初に戻る', () => {
  const { sim, log } = quiet(); run(sim, ZONE.first + 0.1); assert.equal(sim.zone.i, 0); const n = sim.map.zones.length; for (let i = 1; i <= n; i++) { run(sim, ZONE.stay); assert.equal(sim.zone.i, i % n); } assert.equal(log.filter(q => q[0] === 'zone').length, n + 1);
});
test('撃破では得点にならず、100点で終わる', () => {
  const { sim, log } = quiet(), [a, , , b] = sim.actors; b.protect = 0; sim.damage(b, a, 999); assert.deepEqual(sim.score, [0, 0]); assert.equal(a.kills, 1); sim.zone.open = true; sim.zone.t = 30; sim.score = [MODES.zone.target - 0.5, 3.9]; put(sim, a); run(sim, 1); assert.equal(sim.phase, 'end'); assert.deepEqual(sim.score, [100, 3]); assert.equal(log.at(-1)[1].winner, 0);
});
test('どの難しさでも、CPUがエリアを取り合って得点が入る', () => {
  for (const stage in STAGES) { const sim = new Sim({ seed: 9, mode: 'zone', human: false, stage }); for (let i = 0; i < 60 * 100 && sim.phase !== 'end'; i++) sim.step(DT); assert.ok(sim.score[0] + sim.score[1] > 35, `${stage} ${sim.score}`); }
});
test('エリアの様子と守った秒数が、通信で同じ形のまま届く', () => {
  const { sim } = quiet(); put(sim, sim.actors[0]); run(sim, 20); for (const both of [false, true]) for (const own of [-1, 0, 1]) { Object.assign(sim.zone, { both, own }); const s = readSnap(packSnap(sim, sim.actors[1])); assert.deepEqual({ ...s.zone, t: 0 }, { ...sim.zone, t: 0 }); assert.ok(Math.abs(s.zone.t - sim.zone.t) < 1e-3); assert.equal(s.actors[0].cap, Math.floor(sim.actors[0].cap)); assert.equal(s.score[0], Math.floor(sim.score[0])); }
  assert.deepEqual(readEvent(sim, JSON.parse(JSON.stringify(packEvent(sim, 'zone', { i: 2 })))), { i: 2 }); assert.deepEqual(readEvent(sim, JSON.parse(JSON.stringify(packEvent(sim, 'zoneOwn', { own: 1, both: false })))), { own: 1, both: false });
  const team = new Sim({ seed: 1 }); assert.equal(readSnap(packSnap(team, team.actors[0])).zone, null);
  const r = new RemoteSim({ id: 1, stage: 'station', mode: 'zone', gen: sim.actors[1].gen || 0, actors: sim.actors, send() {}, emit() {}, now: () => 0 }); r.onSnap(packSnap(sim, sim.actors[1])); assert.equal(r.mode, 'zone'); assert.equal(r.target, 100); assert.equal(r.zones[0], r.map.zones[sim.zone.i]);
});
test('部屋のルールは待っている間だけ変えられ、ランダムマッチでは2試合ごとに替わる', () => {
  const h = new HostSession({ code: 'A', name: 'a', mode: 'zone' }); assert.equal(h.info().mode, 'zone'); h.setMode('team'); assert.equal(h.start(() => {}).mode, 'team'); h.setMode('zone'); assert.equal(h.mode, 'team');
  const q = new HostSession({ code: 'B', random: true, name: 'a' }), list = []; for (let i = 0; i < 12; i++) { const s = q.start(() => {}); list.push(s.mode + s.stage); s.phase = 'end'; } assert.deepEqual(list.slice(0, 6), ['teamstation', 'teamsea', 'zoneshrine', 'zonestation', 'teamsea', 'teamshrine']); assert.deepEqual([...list].sort(), ['team', 'zone'].flatMap(m => ['sea', 'shrine', 'station'].flatMap(k => [m + k, m + k]))); // 12試合で、どの組み合わせも同じ回数
});
