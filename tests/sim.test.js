import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMap, STAGES } from '../src/map-data.js';
import { Physics } from '../src/physics.js';
import { Nav } from '../src/nav.js';
import { Sim } from '../src/sim.js';
import { MATCH, WEAPONS, CLASSES, SKILL, MOVE, BOT_GUNS, DIFFICULTY } from '../src/config.js';

const RIFLE = WEAPONS.rifle;
const live = (o = {}) => { const s = new Sim({ seed: 1, ...o }); s.phase = 'live'; return s; };
const idleBots = s => { for (const a of s.actors) a.brain = null; return s; };
const run = (s, sec, dt = 1 / 60) => { for (let t = 0; t < sec; t += dt) s.step(dt); };

for (const stage of Object.keys(STAGES)) test('ステージは点対称: ' + stage, () => {
  const { solids } = buildMap(stage);
  const key = (b, s) => [b.w, b.h, b.d, (s * b.x).toFixed(2), b.y.toFixed(2), (s * b.z).toFixed(2)].join().replace(/-0\.00/g, '0.00');
  const all = new Set(solids.map(b => key(b, 1)));
  for (const b of solids) assert.ok(all.has(key(b, -1)), b.k + ' ' + key(b, -1));
});

for (const stage of Object.keys(STAGES)) test('湧き地点と見回り地点は、どこからでも行き来できる: ' + stage, () => {
  const m = buildMap(stage), p = new Physics(m.solids), nav = new Nav(p, m.bounds);
  const all = [...m.spawns[0], ...m.spawns[1], ...m.line[0], ...m.line[1], ...m.points];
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

test('海上基地: 外階段から屋上へ上がり、橋を渡ってヘリポートに下りられる。海へ撃っても弾の跡は付かない', () => {
  const s = idleBots(live({ stage: 'sea' })), a = s.actors[0], go = (x, z, t) => { for (let i = 0; i < t * 60 && Math.hypot(x - a.x, z - a.z) > 0.25; i++) { a.yaw = Math.atan2(a.x - x, a.z - z); a.cmd.f = 1; s.step(1 / 60); } assert.ok(Math.hypot(x - a.x, z - a.z) < 0.4, `${x},${z} に着かない ${a.x},${a.z}`); };
  Object.assign(a, { x: -26.5, y: 0, z: 23, vx: 0, vz: 0 }); go(-26.5, 12, 3); assert.ok(Math.abs(a.y - 3.4) < 0.01); go(-18, 6.5, 3); go(-6.5, 6.5, 3); assert.ok(Math.abs(a.y - 3.4) < 0.01); go(-6.5, 0, 2); assert.ok(Math.abs(a.y - 1) < 0.01, 'y=' + a.y);
  let n = 1; s.emit = (k, e) => { if (k === 'shot') n = e.rays[0].n; }; Object.assign(a, { x: 27, y: 0, z: 30, yaw: -Math.PI / 2, pitch: 0 }); a.cmd.f = 0; s.shoot(a); assert.equal(n, null);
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
  s.shoot(a); assert.equal(e.hp, e.maxHp - RIFLE.body);
  pose(); a.pitch = 0.006; s.shoot(a); assert.equal(e.hp, e.maxHp - RIFLE.body - RIFLE.head);
  while (e.alive) { pose(); s.shoot(a); }
  assert.deepEqual([a.kills, e.deaths, s.score[0]], [1, 1, 1]);
  run(s, MATCH.respawn + 0.1); assert.ok(e.alive && e.hp === e.maxHp);
});

test('味方には当たらず、壁越しにも当たらない', () => {
  const s = idleBots(live()), a = s.actors[0], f = s.actors[1], e = s.actors[3];
  Object.assign(a, { x: 0, y: 0, z: 35, yaw: 0, pitch: 0 }); Object.assign(f, { x: 0, z: 33 });
  Object.assign(e, { x: 0, y: 0, z: 29, protect: 0 }); // 間に壁がある
  a.cmd.ads = true; for (let i = 0; i < 5; i++) s.shoot(a);
  assert.equal(f.hp, f.maxHp); assert.equal(e.hp, e.maxHp);
});

test('弾切れで自動リロードし、体力は時間で回復する', () => {
  const s = idleBots(live()), a = s.actors[0];
  a.cmd.fire = true; a.pitch = 1; run(s, RIFLE.mag * 0.12 + 0.3); assert.ok(a.reload > 0);
  a.cmd.fire = false; run(s, RIFLE.reload + 0.1); assert.equal(a.ammo, RIFLE.mag);
  a.hp = 20; a.hurtT = 0; run(s, MATCH.regenDelay + 4); assert.equal(a.hp, a.maxHp);
});

test('スライディング中は低くなり、終わると立つ', () => {
  const s = idleBots(live()), a = s.actors[0];
  Object.assign(a, { x: 10, z: 35 }); a.cmd.f = 0; a.cmd.r = -1; a.cmd.slide = true; s.step(1 / 60); a.cmd.slide = false;
  assert.ok(a.low); run(s, MOVE.slideTime + 0.2); assert.ok(!a.low);
});

const duel = (o, d) => { // 2人だけを向かい合わせる
  const s = idleBots(live(o)), a = s.actors[0], e = s.actors[3];
  for (const q of s.actors) if (q !== a && q !== e) Object.assign(q, { x: 20, z: 36 });
  Object.assign(a, { x: 8, y: 0, z: 34, yaw: 0, pitch: -0.1, protect: 0 }); Object.assign(e, { x: 8, y: 0, z: 34 - d, protect: 0 }); a.cmd.ads = true;
  return { s, a, e };
};
test('ショットガンとSMGは離れるほど弱くなる', () => {
  for (const weapon of ['scatter', 'smg']) {
    const dmg = d => { const { s, a, e } = duel({ weapon }, d); a.pitch = Math.atan2(-0.75, d); let v = 0; for (let i = 0; i < 20; i++) { e.hp = 1000; a.ammo = 9; a.bloom = 0; a.pitch = Math.atan2(-0.75, d); a.yaw = 0; s.shoot(a); v += 1000 - e.hp; } return v; };
    assert.ok(dmg(4) > dmg(weapon === 'smg' ? 30 : 18) * 1.3, weapon);
  }
});
test('スナイパー: 狙いが定まるまで当たらず、頭は一撃、体は2発。動くとそれる', () => {
  const W = WEAPONS.sniper, { s, a } = duel({ weapon: 'sniper' }, 30); s.step(1 / 60); assert.ok(a.aim > 0 && a.aim < 0.1 && s.spread(a) > 0.07); run(s, W.aimT + 0.05); assert.equal(a.aim, 1); assert.ok(s.spread(a) < 0.001);
  a.vx = 4; assert.ok(s.spread(a) > 0.01); a.vx = 0; a.cmd.ads = false; s.step(1 / 60); assert.equal(a.aim, 0);
  for (const cls in CLASSES) { assert.ok(CLASSES[cls].hp <= W.head, cls); assert.ok(CLASSES[cls].hp > W.body && CLASSES[cls].hp <= W.body * 2, cls); }
});
test('スナイパー: 撃つ間隔、弾数、視野', () => {
  const W = WEAPONS.sniper, { s, a } = duel({ weapon: 'sniper' }, 30); a.cmd.fire = true; run(s, W.interval * 2.5); assert.equal(a.shots, 3); assert.equal(a.ammo, W.mag - 3); assert.ok(W.adsFov < 25 && W.adsSens < 0.3);
});
test('マシンガン: 撃ち続けると弾がまとまり、休むと元に戻る', () => {
  const { s, a } = duel({ weapon: 'lmg' }, 20); a.cmd.ads = false; const first = s.spread(a); a.cmd.fire = true; run(s, 1.2); const held = s.spread(a); assert.ok(held < first * 0.6, `${first} → ${held}`); a.cmd.fire = false; run(s, 0.8); assert.ok(Math.abs(s.spread(a) - first) < 1e-6);
});
test('マシンガン: メックの装甲に強い', () => {
  const dmg = (weapon, mech) => { const { s, a, e } = duel({ weapon }, 10); Object.assign(e, { hp: 1000, mech: mech ? 20 : 0, armor: 1000 }); a.bloom = 0.026; a.pitch = Math.atan2(-0.75, 10); s.shoot(a); return mech ? 1000 - e.armor : 1000 - e.hp; };
  assert.equal(dmg('lmg', false), WEAPONS.lmg.body); assert.equal(dmg('lmg', true), Math.round(WEAPONS.lmg.body * WEAPONS.lmg.armor)); assert.equal(dmg('rifle', true), dmg('rifle', false));
});
test('重い銃は足が遅い', () => {
  const far = weapon => { const { s, a } = duel({ weapon }, 30); a.cmd.ads = false; Object.assign(a, { x: 0, z: 27 }); const z = a.z; a.cmd.f = 1; run(s, 0.6); return z - a.z; }; assert.ok(far('lmg') < far('sniper') && far('sniper') < far('rifle'));
});
test('CPU は試合ごとに銃を変え、クラスに合うものだけを持つ', () => {
  const seen = new Set(); for (let seed = 1; seed < 40; seed++) for (const a of new Sim({ seed }).actors.slice(1)) { assert.ok(BOT_GUNS[a.cls].includes(a.weapon)); seen.add(a.weapon); } assert.equal(seen.size, Object.keys(WEAPONS).length);
});
test('3点バーストは1回の操作で3発', () => {
  const { s, a } = duel({ weapon: 'burst' }, 5); a.cmd.fire = true; s.step(1 / 60); a.cmd.fire = false; run(s, 1);
  assert.equal(a.shots, 3);
});
test('クラスごとの体力。装備の変更は復帰から', () => {
  for (const cls in CLASSES) assert.equal(live({ cls }).actors[0].hp, CLASSES[cls].hp);
  const { s, a, e } = duel({ cls: 'esper' }, 5); a.next = { cls: 'tank', weapon: 'smg' }; run(s, 0.1); assert.equal(a.cls, 'esper');
  s.damage(a, e, 999); run(s, MATCH.respawn + 0.1); assert.deepEqual([a.cls, a.weapon, a.hp], ['tank', 'smg', 130]);
});
const press = (s, a) => { a.charge = 100; a.cmd.skill = false; s.step(1 / 60); a.cmd.skill = true; s.step(1 / 60); a.cmd.skill = false; };
test('スキルはたまるまで使えない', () => {
  const { s, a } = duel({ cls: 'esper' }, 5); a.cmd.skill = false; s.step(1 / 60); a.cmd.skill = true; s.step(1 / 60); assert.equal(a.sk, null);
  a.charge = 99.99; let ready = 0; s.emit = k => { if (k === 'skillReady') ready++; }; run(s, 0.2); assert.equal(ready, 1);
});
test('サイコキャノンは壁を貫くが、ドームには止められる', () => {
  for (const dome of [false, true]) {
    const { s, a, e } = duel({ cls: 'esper' }, 5); Object.assign(a, { x: 0, z: 35, pitch: 0 }); Object.assign(e, { x: 0, z: 29 }); a.pitch = Math.atan2(-0.6, 6);
    if (dome) s.domes.push({ x: 0, y: 0, z: 29, r: 4, t: 9, team: 1 });
    press(s, a); run(s, 0.9); assert.equal(e.hp < e.maxHp, !dome);
  }
});
test('サンクチュアリは外からの弾を防ぎ、中の味方を回復する', () => {
  const { s, a, e } = duel({ cls: 'support' }, 9); e.yaw = Math.PI; e.pitch = -0.08; e.cmd.ads = true; a.hp = 30; a.hurtT = 0;
  press(s, a); assert.equal(s.domes.length, 1); s.shoot(e); run(s, 1); assert.ok(a.hp > 40, 'hp ' + a.hp);
  a.cmd.ads = true; a.pitch = -0.08; a.bloom = 0; s.shoot(a); assert.ok(e.hp < e.maxHp, '中からは撃てる'); run(s, SKILL.dome.time); assert.equal(s.domes.length, 0);
});
test('シャドウダイブ中はCPUに見えず、撃つと解ける', () => {
  const { s, a } = duel({ cls: 'assassin' }, 10), bot = new Sim({ seed: 2 }).actors[3].brain, e = s.actors[3]; bot.sim = s; bot.a = e; e.yaw = Math.PI;
  assert.ok(bot.visible(a)); press(s, a); assert.ok(!bot.visible(a)); s.shoot(a); assert.equal(a.cloak, 0); assert.ok(bot.visible(a));
});
test('メテオロケットは突進して爆発し、壁の中に入らない', () => {
  const { s, a, e } = duel({ cls: 'tank' }, 9); let boom = 0; s.emit = k => { if (k === 'boom') boom++; };
  a.cmd.ads = false; press(s, a); run(s, 0.5); a.pitch = Math.atan2(-(a.y + 1), 9); a.cmd.fire = true; run(s, 0.6); a.cmd.fire = false; assert.equal(boom, 1); assert.ok(e.hp < e.maxHp - 25, 'hp ' + e.hp);
  for (let i = 0; i < 300; i++) { const q = s.map.points[i % s.map.points.length]; Object.assign(a, { x: q.x, y: q.y, z: q.z, vy: 0, yaw: i * 0.7, alive: true, hp: 130 }); press(s, a); a.pitch = ((i * 37) % 28) / 10 - 1.4; run(s, 1.1 + 0.9); assert.ok(!s.phys.blocked(a.x, a.z, a.y), `埋まった ${a.x},${a.y},${a.z}`); s.time = 200; assert.equal(a.sk, null); }
});

test('高台の縁に立っても、真下の階と取り違えずに道を探す', () => {
  const s = new Sim({ seed: 1 });
  for (const [x, z] of [[-19.62, -10.37], [-20.5, -7.5], [19.62, 10.37]]) { const p = s.nav.path({ x, y: 3, z }, { x: 0, y: 0, z: 0 }); assert.ok(p && p[0].y > 2, `${x},${z}`); }
});
for (const stage of Object.keys(STAGES)) for (const difficulty of ['easy', 'normal', 'hard'])
  test(`CPUだけの試合が最後まで進む: ${stage} ${difficulty}`, () => {
    for (let seed = 1; seed <= 4; seed++) {
      let end = null, casts = 0; const kinds = {};
      const s = new Sim({ human: false, stage, difficulty, seed, emit: (t, e) => { if (t === 'end') end = e; if (t === 'skill') casts++; if (t === 'kill') kinds[e.kind] = (kinds[e.kind] || 0) + 1; } });
      let still = 0, samples = 0;
      const last = s.actors.map(() => [99, 99]);
      for (let i = 0; i < 60 * (MATCH.time + 5) && !end; i++) {
        s.step(1 / 60);
        for (const a of s.actors) assert.ok(Number.isFinite(a.x + a.y + a.z + a.yaw + a.pitch) && Math.abs(a.x) < STAGES[stage].bounds.x && Math.abs(a.z) < STAGES[stage].bounds.z && a.y >= 0 && a.y < 12);
        if (i > MATCH.countdown * 60 + 1 && i % 180 === 0) s.actors.forEach((a, k) => { samples++; if (a.alive && !a.brain.target && Math.hypot(a.x - last[k][0], a.z - last[k][1]) < 0.5) still++; last[k] = [a.x, a.z]; });
      }
      assert.ok(end, '終わらない'); assert.ok(s.score[0] + s.score[1] >= 10, '撃破が少ない ' + s.score);
      assert.ok(still / samples < 0.05, '立ち止まりが多い ' + still + '/' + samples);
      if (process.env.VERBOSE) console.log(difficulty, seed, 'skills', casts, JSON.stringify(kinds), s.score.join('-'), 'time', (MATCH.time - s.time).toFixed(0), 'still', still + '/' + samples, 'acc', (s.actors.reduce((v, a) => v + a.hits, 0) / s.actors.reduce((v, a) => v + a.shots, 0)).toFixed(2));
    }
  });
test('台の縁をかすめて着地しても、どの向きへも歩いて抜けられる', () => {
  for (const [f, r] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const sim = new Sim({ seed: 1, stage: 'sea' }), a = sim.actors[0]; for (const o of sim.actors) o.brain = null; sim.phase = 'live'; Object.assign(a, { x: -1.456, y: 1, z: -5.6, yaw: 0, vx: 0, vz: 0, vy: 0, air: false }); assert.ok(sim.phys.blocked(a.x, a.z, a.y)); Object.assign(a.cmd, { f, r }); for (let i = 0; i < 60; i++) sim.step(1 / 60); const d = Math.hypot(a.x + 1.456, a.z + 5.6); if (r < 0) assert.ok(d < 0.15, `台の中へは入れない ${d}`); else assert.ok(d > 2, `${f},${r} ${d}`); }
});

for (const stage of Object.keys(STAGES)) test('復帰した瞬間に敵から見えることは、ほとんどない: ' + stage, () => {
  let n = 0, seen = 0; for (let seed = 1; seed <= 3; seed++) { let s = null; s = new Sim({ stage, seed, human: false, difficulty: 'normal', emit: (k, e) => { if (k !== 'spawn' || !s) return; const a = e.a; n++; if (s.actors.some(o => o.alive && o.team !== a.team && s.phys.clear(s.eye(o), { x: a.x, y: a.y + 1.3, z: a.z }))) seen++; } }); run(s, 200); }
  assert.ok(n > 30 && seen / n < 0.12, `${seen} / ${n}`);
});

// 動きの手直し（v6.21）
const walker = (o = {}) => { const s = new Sim({ stage: 'shrine', seed: 1, human: true, emit() {}, ...o }); s.phase = 'live'; s.core.t = 1e9; for (const q of s.actors) q.brain = null; return { s, a: s.actors[0] }; };
const go = (s, a, n) => { for (let i = 0; i < n; i++) s.move(a, 1 / 60); };
test('柱の角に少しかすっただけなら、横へずれて通り抜ける。深く当たれば止まる。狙っている間はずれない', () => {
  const { s, a } = walker(), post = { x0: -0.3, x1: 0.3, y0: 0, y1: 3, z0: -0.3, z1: 0.3 }, P = s.phys.constructor; s.phys = new P([post]);
  const from = (x, ads = false) => { Object.assign(a, { x, y: 0, z: 3, yaw: 0, vx: 0, vz: 0, vy: 0, air: false, slide: 0, sx: 0, sz: 0 }); Object.assign(a.cmd, { f: 1, r: 0, sprint: false, crouch: false, ads }); go(s, a, ads ? 120 : 60); return a; };
  for (const sd of [1, -1]) { assert.ok(from(0.5 * sd).z < -2, '20cm のかすり z=' + a.z); assert.ok(Math.abs(a.x) < 0.75, '必要なだけずれる ' + a.x); assert.ok(!s.phys.blocked(a.x, a.z, a.y)); }
  assert.ok(from(0.1).z > 0.6, '正面からは止まる'); assert.ok(from(0.5, true).z > 0.6, '隠れて狙っているときに、物かげから出ない');
});
test('横へずれても、足場の外には落ちない', () => {
  const { s, a } = walker(), P = s.phys.constructor; s.phys = new P([{ x0: -0.35, x1: 0.35, y0: 0, y1: 2, z0: -5, z1: 5 }, { x0: -0.35, x1: 0.05, y0: 2, y1: 5, z0: -0.3, z1: 0.3 }]);
  Object.assign(a, { x: 0.3, y: 2, z: 3, yaw: 0, vx: 0, vz: 0, vy: 0, air: false, slide: 0, sx: 0, sz: 0 }); Object.assign(a.cmd, { f: 1, r: 0, ads: false }); go(s, a, 60); assert.equal(a.y, 2);
});
test('CPU のスナイパーは、狙い始めてすぐには撃たない', () => {
  for (const [d, wait] of Object.entries(DIFFICULTY).map(([k, v]) => [k, v.scope])) {
    const s = new Sim({ stage: 'shrine', seed: 3, difficulty: d, human: false, emit() {} }); s.phase = 'live'; s.core.t = 1e9; s.phys = new s.phys.constructor([]); const [a, , , e] = s.actors; for (const q of s.actors) if (q !== a) { q.brain = null; q.alive = q === e; q.respawn = 1e9; }
    a.weapon = 'sniper'; s.spawn(a); s.spawn(e); Object.assign(a, { x: 0, y: 0, z: 12, yaw: 0, protect: 0, charge: 0 }); Object.assign(e, { x: 0, y: 0, z: -12, protect: 0, hp: 1e4 }); let t = 0; while (a.shots === 0 && t < 12) { s.step(1 / 60); t += 1 / 60; }
    assert.ok(a.shots === 1, d); assert.ok(t > wait, `${d} ${t.toFixed(2)}秒`);
  }
});
