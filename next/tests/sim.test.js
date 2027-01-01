import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMap } from '../src/map-data.js';
import { Physics } from '../src/physics.js';
import { Nav } from '../src/nav.js';
import { Sim } from '../src/sim.js';
import { MATCH, RIFLE, MOVE } from '../src/config.js';

const live = (o = {}) => { const s = new Sim({ seed: 1, ...o }); s.phase = 'live'; return s; };
const idleBots = s => { for (const a of s.actors) a.brain = null; return s; };
const run = (s, sec, dt = 1 / 60) => { for (let t = 0; t < sec; t += dt) s.step(dt); };

test('ステージは点対称', () => {
  const { solids } = buildMap();
  const key = (b, s) => [b.w, b.h, b.d, (s * b.x).toFixed(2), b.y.toFixed(2), (s * b.z).toFixed(2)].join().replace(/-0\.00/g, '0.00');
  const all = new Set(solids.map(b => key(b, 1)));
  for (const b of solids) assert.ok(all.has(key(b, -1)), b.k + ' ' + key(b, -1));
});

test('湧き地点と見回り地点は、どこからでも行き来できる', () => {
  const m = buildMap(), p = new Physics(m.solids), nav = new Nav(p);
  const all = [...m.spawns[0], ...m.spawns[1], ...m.points];
  for (const s of all) {
    assert.ok(!p.blocked(s.x, s.z, s.y), 'ふさがっている ' + JSON.stringify(s));
    const n = nav.nearest(s);
    assert.ok(Math.abs(n.y - s.y) < 0.1, '高さが違う ' + JSON.stringify(s));
    assert.ok(nav.path(all[0], s) && nav.path(s, all[0]), '到達できない ' + JSON.stringify(s));
  }
});

test('階段を歩いて中央の高台へ上がれる', () => {
  const s = idleBots(live()), a = s.actors[0];
  Object.assign(a, { x: -3, y: 0, z: 13, yaw: 0 });
  a.cmd.f = 1; run(s, 1.35);
  assert.ok(Math.abs(a.y - 3) < 0.01, 'y=' + a.y);
});

test('壁を通り抜けない', () => {
  const s = idleBots(live()), a = s.actors[0];
  Object.assign(a, { x: 0, y: 0, z: 35, yaw: -Math.PI / 2 });
  Object.assign(a.cmd, { f: 1, sprint: true }); run(s, 8, 1 / 30);
  assert.ok(a.x < 25, 'x=' + a.x);
});

test('射撃: 胴体と頭のダメージ、撃破、得点、復活', () => {
  const s = idleBots(live()), [a] = s.actors, e = s.actors[3];
  const pose = () => { Object.assign(a, { x: 0, y: 0, z: 30, yaw: 0, pitch: -0.2, vx: 0, vz: 0, bloom: 0 }); Object.assign(e, { x: 0, y: 0, z: 27, protect: 0 }); };
  for (const o of s.actors) if (o !== a && o !== e) Object.assign(o, { x: 20, z: 36 });
  a.cmd.ads = true; pose();
  s.shoot(a); assert.equal(e.hp, MATCH.hp - RIFLE.body);
  pose(); a.pitch = 0.006; s.shoot(a); assert.equal(e.hp, MATCH.hp - RIFLE.body - RIFLE.head);
  while (e.alive) { pose(); s.shoot(a); }
  assert.deepEqual([a.kills, e.deaths, s.score[0]], [1, 1, 1]);
  run(s, MATCH.respawn + 0.1); assert.ok(e.alive && e.hp === MATCH.hp);
});

test('味方には当たらず、壁越しにも当たらない', () => {
  const s = idleBots(live()), a = s.actors[0], f = s.actors[1], e = s.actors[3];
  Object.assign(a, { x: 0, y: 0, z: 35, yaw: 0, pitch: 0 }); Object.assign(f, { x: 0, z: 33 });
  Object.assign(e, { x: 0, y: 0, z: 29, protect: 0 }); // 間に壁がある
  a.cmd.ads = true; for (let i = 0; i < 5; i++) s.shoot(a);
  assert.equal(f.hp, MATCH.hp); assert.equal(e.hp, MATCH.hp);
});

test('弾切れで自動リロードし、体力は時間で回復する', () => {
  const s = idleBots(live()), a = s.actors[0];
  a.cmd.fire = true; a.pitch = 1; run(s, RIFLE.mag * 0.12 + 0.3); assert.ok(a.reload > 0);
  a.cmd.fire = false; run(s, RIFLE.reload + 0.1); assert.equal(a.ammo, RIFLE.mag);
  a.hp = 20; a.hurtT = 0; run(s, MATCH.regenDelay + 4); assert.equal(a.hp, MATCH.hp);
});

test('スライディング中は低くなり、終わると立つ', () => {
  const s = idleBots(live()), a = s.actors[0];
  Object.assign(a, { x: 10, z: 35 }); a.cmd.f = 0; a.cmd.r = -1; a.cmd.slide = true; s.step(1 / 60); a.cmd.slide = false;
  assert.ok(a.low); run(s, MOVE.slideTime + 0.2); assert.ok(!a.low);
});

for (const difficulty of ['easy', 'normal', 'hard'])
  test('CPUだけの試合が最後まで進む: ' + difficulty, () => {
    for (let seed = 1; seed <= 4; seed++) {
      let end = null; const moved = {};
      const s = new Sim({ human: false, difficulty, seed, emit: (t, e) => { if (t === 'end') end = e; } });
      let still = 0, samples = 0;
      const last = s.actors.map(a => [a.x, a.z]);
      for (let i = 0; i < 60 * (MATCH.time + 5) && !end; i++) {
        s.step(1 / 60);
        for (const a of s.actors) assert.ok(Number.isFinite(a.x + a.y + a.z + a.yaw + a.pitch) && Math.abs(a.x) < 25 && Math.abs(a.z) < 38 && a.y >= 0 && a.y < 12);
        if (i && i % 180 === 0) s.actors.forEach((a, k) => { samples++; if (a.alive && !a.brain.target && Math.hypot(a.x - last[k][0], a.z - last[k][1]) < 0.5) still++; last[k] = [a.x, a.z]; });
      }
      assert.ok(end, '終わらない'); assert.ok(s.score[0] + s.score[1] >= 10, '撃破が少ない ' + s.score);
      assert.ok(still / samples < 0.06, '立ち止まりが多い ' + still + '/' + samples);
      if (process.env.VERBOSE) console.log(difficulty, seed, s.score.join('-'), 'time', (MATCH.time - s.time).toFixed(0), 'still', still + '/' + samples, 'acc', (s.actors.reduce((v, a) => v + a.hits, 0) / s.actors.reduce((v, a) => v + a.shots, 0)).toFixed(2));
    }
  });
