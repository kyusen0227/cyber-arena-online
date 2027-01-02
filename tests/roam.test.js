import test from 'node:test';
import assert from 'node:assert/strict';
import { RoamSim, cleanRoam, rankOf } from '../src/roam.js';
import { QUESTS, EVENTS, ask, stir, way } from '../src/roam-tasks.js';
import { BotBrain } from '../src/bots.js';
import { Terrain, FieldPhysics } from '../src/terrain.js';
import { field, CHEST_IDS, WATER } from '../src/field.js';
import { ROAM, CHIPS, CLASSES, MECH, MOVE } from '../src/config.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), ALL = ['bridge', 'wind', 'port', 'power', 'shrine'];
// calm=依頼も乱入も起こさない。log=起きたこと
const make = (o = {}) => { const log = [], s = new RoamSim({ seed: 7, ...o, emit: (k, e) => log.push([k, e]) }); s.emit = (k, e) => log.push([k, e]); if (!o.wild) s.askT = s.evT = s.lull = 1e9; return { s, m: s.me, log, of: k => log.filter(q => q[0] === k).map(q => q[1]) }; };
const run = (s, t) => { for (let i = 0; i < t * 60; i++) s.step(1 / 60); }, put = (s, p, dx = 0, dz = 0) => { const x = p.x + dx, z = p.z + dz; Object.assign(s.me, { x, z, y: s.phys.ground(x, z, (p.y ?? 50) + 0.3), vx: 0, vy: 0, vz: 0, air: false, hop: null }); s.survey(0); };
const site = (s, id) => s.sites.find(q => q.id === id), hit = (s, e, o = {}) => { e.protect = 0; if (e.mech > 0) s.damage(e, s.me, 1e7); e.protect = 0; s.damage(e, s.me, 1e7, o); };
const wipe = (s, S, t = 60) => { s.me.hp = s.me.maxHp = 1e9; for (let i = 0; i < t * 60 && S.left > 0; i++) { for (const e of [...S.up]) hit(s, e); s.step(1 / 60); } }; // 出てくる敵を、出たそばから倒す

test('壊れた保存でも、読める分だけで始まる', () => {
  for (const bad of [null, undefined, 5, 'x', [], { own: 'bridge', open: [3, 'nope'], chips: 7, round: -4, xp: NaN, day: 'noon', at: 'moon' }]) { const d = cleanRoam(bad); assert.equal(d.round, 1); assert.equal(d.xp, 0); assert.equal(d.at, 'town'); assert.deepEqual([d.own, d.open, d.seen], [[], [], []]); assert.equal(d.chips.plus, 0); assert.ok(d.day >= 0 && d.day < 1); new RoamSim({ save: bad, seed: 1 }); }
  const d = cleanRoam({ own: ['bridge', 'fort', 'bridge'], at: 'bridge', open: [CHEST_IDS[0], CHEST_IDS[0]], chips: { plus: 99, fast: 2.9 }, xp: 1234.5, chain: 7, day: 5.25 }); assert.deepEqual([d.own, d.at, d.open, d.chips.plus, d.chips.fast, d.xp, d.chain, d.day], [['bridge'], 'bridge', [CHEST_IDS[0]], CHIPS.plus.max, 2, 1234, 1, 0.25]); // 5つそろわないのに砦だけ、は捨てる
  const { s } = make({ save: { own: ['wind'], at: 'wind', xp: 500, chips: { plus: 3 } } }); const again = cleanRoam(JSON.parse(JSON.stringify(s.data()))); assert.deepEqual({ ...again, day: 0 }, { ...s.data(), day: 0 }); assert.equal(s.me.maxHp, CLASSES.esper.hp + 3 * CHIPS.plus.step); assert.ok(dist(s.me, site(s, 'wind')) < 20, '前に使った拠点から始まる');
});
test('ランクは経験値で上がり、上がるほど多く要る', () => { assert.deepEqual([rankOf(0).n, rankOf(99).n, rankOf(100).n, rankOf(100).have], [1, 1, 2, 0]); const { s, m, of } = make(); m.hp = 5; m.charge = 3; s.gain(100, '試し'); assert.equal(s.rank.n, 2); assert.deepEqual([m.hp, m.charge, of('rank').length], [m.maxHp, 100, 1]); });
test('敵は近づくと立ち、離れると片づく', () => {
  const { s, m } = make(), S = site(s, 'bridge'); assert.equal(s.actors.filter(a => a.team).length, ROAM.crew.length); put(s, { x: 60, z: -30 }); assert.equal(S.on, false); assert.equal(S.up.size, 0);
  put(s, S, 40); assert.ok(S.on); assert.equal(S.up.size, S.max); for (const a of S.up) { assert.ok(a.alive && !a.away && dist(a, S) < 24); assert.ok(a.brain.calm); } hit(s, [...S.up][0]); assert.equal(S.left, S.n - 1); m.hp = m.maxHp = 1e9;
  put(s, { x: 6, z: 20, y: 1 }, 60, 0); assert.equal(S.on, false); assert.equal(S.up.size, 0); assert.ok(s.actors.every(a => a.unit !== S)); put(s, S, 40); assert.equal(S.left, S.n - 1, '倒した分は、戻ってきても減ったまま'); assert.equal(S.up.size, S.max, 'ほかの組を片づけてでも、近い組を立たせる');
});
test('敵に狙われている所には復帰しない', () => {
  const { s, m } = make({ save: { own: ['bridge'] } }), S = site(s, 'bridge'), e = s.actors.find(a => a.team), eye = (x, z) => ({ x, y: s.phys.ground(x, z, 50) + 1.6, z }), sees = p => dist(p, e) < 50 && s.phys.clear(eye(e.x, e.z), { x: p.x, y: p.y + 1.3, z: p.z }); put(s, S, 8, 6); for (let i = 0; i < 9; i++) assert.ok(dist(s.haven(m), S) < 20, '静かなら、近い拠点');
  let all = 0, some = 0; for (let i = 0; i < 48; i++) for (const r of [22, 30, 38]) { const x = S.x + Math.sin(i * 0.131) * r, z = S.z + Math.cos(i * 0.131) * r, n = S.back.filter(p => dist(p, { x, z }) < 16 || s.phys.clear(eye(x, z), { x: p.x, y: p.y + 1.3, z: p.z })).length; if (!n) continue; Object.assign(e, { x, z, y: s.phys.ground(x, z, 50), alive: true, away: false, eyeH: 1.6 }); const p = s.haven(m); if (n < S.back.length) { some++; assert.ok(dist(p, S) < 20 && !sees(p), '隠れた所があれば、そこ'); } else if (s.map.homes.some(h => !sees(h))) { all++; assert.ok(dist(p, S) > 20 && !sees(p), `全部見られているなら、別の拠点 ${p.x},${p.z}`); } }
  assert.ok(all > 3 && some > 3, `${all} ${some}`);
});
test('拠点を取り返すと旗が青になり、そこから復帰でき、宝箱が開く', () => {
  const { s, m, of } = make(), S = site(s, 'bridge'), chest = s.chests.find(c => c.id === 'bridge!'); put(s, chest, 0.5); run(s, 0.5); assert.equal(of('locked').length, 1); assert.equal(of('chest').length, 0);
  put(s, S); wipe(s, S); assert.equal(S.own, 0); assert.equal(S.left, 0); assert.equal(of('take').length, 1); assert.ok(s.save.own.includes('bridge')); assert.equal(m.hp, m.maxHp); s.actors.filter(a => a.team && a.alive).forEach(a => s.remove(a));
  put(s, chest, 0.5); run(s, 0.5); assert.equal(of('chest').length, 1); assert.equal(of('chip').length, 1); m.hp = 1; m.protect = 0; put(s, S, 30); s.damage(m, s.actors.at(-1), 1e10); run(s, 3.2); assert.ok(m.alive); assert.ok(dist(m, S) < 20, '近くの拠点から復帰する'); assert.ok(m.protect > 1);
});
test('五つそろうと赤の砦の門が開き、隊長を倒して街へ戻ると次の周になる', () => {
  const { s, m, of } = make({ save: { own: ALL.slice(0, 4) } }), F = site(s, 'fort'), last = site(s, 'shrine'), out = { x: 82, y: 0, z: -46 }, far = { ...F.boss }; put(s, out); assert.equal(F.on, false); assert.equal(s.gate, false); s.nav.cap = 40000; const shut = s.nav.path({ ...out, y: m.y }, far); assert.ok(!shut || dist(shut.at(-1), far) > 3, '門が閉じている間は入れない');
  put(s, last); wipe(s, last); assert.equal(of('gate').length, 1); assert.ok(s.gate); s.nav.cap = 40000; put(s, out); const open = s.nav.path(m, far); assert.ok(open && dist(open.at(-1), far) < 2); assert.ok(F.on); assert.equal(s.main.S, F);
  put(s, F.flag); m.hp = m.maxHp = 1e9; for (let i = 0; i < 9000 && !s.boss; i++) { for (const e of [...F.up]) hit(s, e); s.step(1 / 60); } assert.ok(s.boss.mech > 0 && s.boss.armor >= ROAM.boss.armor); assert.equal(s.boss.name, ROAM.boss.name);
  for (let i = 0; i < (ROAM.boss.core + MECH.warn + 2) * 60 && m.mech <= 0; i++) { m.hp = 1e9; if (s.core.on) put(s, s.map.mech); s.step(1 / 60); } assert.ok(m.mech > 0, '砦のオーバーコアに人が乗れる'); const b = s.boss; b.protect = 0; s.damage(b, m, 1e6); assert.ok(b.alive && !(b.mech > 0)); assert.ok(m.mech > 0, '隊長のメックが壊れても、人のメックはそのまま');
  wipe(s, F); assert.equal(of('clear').length, 1); assert.ok(s.won); m.mech = 0; for (const a of s.actors) if (a.team) s.remove(a); s.heat = 0; m.hurtT = 9; put(s, s.main.at, 3, 3); s.survey(0); assert.equal(of('round').length, 1); assert.equal(s.save.round, 2); assert.deepEqual([s.save.own, s.save.open, s.gate, s.won], [[], [], false, false]); assert.ok(s.strength(0) > ROAM.tough[0]); assert.ok(site(s, 'bridge').n > S0);
});
const S0 = field().sites[0].n;
test('飛び台は、どれも決めた場所へ着地する', () => {
  for (const p of field().pads) { const { s, m } = make({ save: { own: ALL } }); for (const a of s.mates) a.alive = false; put(s, p.from); m.y = p.from.y; let up = 0; for (let i = 0; i < 400 && !(m.hop === null && i > 30); i++) { s.step(1 / 60); up = Math.max(up, m.y); } assert.ok(dist(m, p.to) < 1.2 && Math.abs(m.y - p.to.y) < 0.6, JSON.stringify([p, m.x, m.y, m.z])); assert.ok(up > Math.max(p.from.y, p.to.y) + p.up - 0.5); assert.equal(s.phys.blocked(m.x, m.z, m.y), false); }
});
test('深い水に落ちると、少し前に立っていた所へ戻る。浅い川は歩ける', () => {
  const { s, m, of } = make(); run(s, 0.6); const was = { x: m.x, z: m.z }, F = s.map; let sea = null, river = null; for (let x = -130; x < 130; x += 4) for (let z = -130; z < 130; z += 4) { const g = F.terrain.at(x, z); if (!sea && g < -4) sea = { x, z }; if (!river && g < WATER - 0.5 && g > ROAM.deep + 0.03 && Math.abs(x) < 60 && !s.phys.blocked(x, z, g)) river = { x, z }; }
  Object.assign(m, { ...sea, y: WATER, air: true }); run(s, 1.5); assert.equal(of('splash').length, 1); assert.ok(dist(m, was) < 1); Object.assign(m, { ...river, y: F.terrain.at(river.x, river.z), air: false }); run(s, 1); assert.ok(m.wet); assert.equal(of('splash').length, 1); assert.ok(m.fast < 1);
});
test('壁と急な斜面のあいだの溝に入っても、跳べるし、仲間はそこで立ち往生しない', () => {
  const { s, m, of } = make({ save: { own: ALL } }), P = s.phys; s.rouse = () => {}; for (const S of [...s.sites, ...s.camps]) s.dismiss(S); const at = (x, z) => P.ground(x, z, P.base(x, z) + 0.05);
  Object.assign(m, { x: -122.1, z: -86.4, y: at(-122.1, -86.4), vx: 0, vy: 0, vz: 0, air: true }); for (let i = 0; i < 30; i++) { s.move(m, 1 / 60); assert.ok(!m.hop); } assert.ok(m.hang > 0.1, '西の山ぎわの溝'); m.cmd.jump = true; s.move(m, 1 / 60); s.move(m, 1 / 60); assert.equal(of('jump').filter(e => e.a === m).length, 1); m.cmd.jump = false;
  for (const z of [-75, -72, -70, -68]) { put(s, { x: 42, y: 7, z: -38 }); const n = of('splash').length; for (const a of s.mates) { Object.assign(a, { x: 47.1, z, y: at(47.1, z), vx: 0, vy: 0, vz: 0, air: true, safe: { x: 47.9, y: at(47.9, -75), z: -75 } }); a.brain.reset(); } run(s, 14); assert.ok(of('splash').length - n < 2, `${z} 戻された回数 ${of('splash').length - n}`); for (const a of s.mates) assert.ok(dist(a, m) < 10, `${z} から ${dist(a, m)}`); }
});
test('低い天井の下の坂をゆっくり登っても、めり込んで動けなくならない', () => {
  const T = new Terrain((x, z) => 0.5 * Math.max(0, 6 - z), 20), { s, m } = make(), lid = { k: 'deck', x0: -4, x1: 4, z0: -4, z1: 4, y0: 3.4, y1: 4 }; s.phys = new FieldPhysics([lid], T); s.map = { ...s.map, terrain: T }; for (const f of [1, 0.3, 0.08, 0.02]) { Object.assign(m, { x: 0, z: 6, y: 0, vx: 0, vy: 0, vz: 0, yaw: 0, air: false }); m.cmd.f = f; for (let i = 0; i < 1500; i++) s.move(m, 1 / 60); assert.equal(s.phys.blocked(m.x, m.z, m.y, MOVE.height, 0.3), false, '速さ' + f); m.cmd.f = -1; const z = m.z; for (let i = 0; i < 60; i++) s.move(m, 1 / 60); assert.ok(m.z > z + 1, '戻れる'); }
});
test('強化は重ねるほど効き、全部そろうと経験値に変わる', () => {
  const { s, m, of } = make(); for (let i = 0; i < 30; i++) assert.ok(s.chip('試し')); assert.ok(Object.keys(CHIPS).every(k => s.save.chips[k] === CHIPS[k].max)); const xp = s.save.xp; assert.equal(s.chip('試し'), null); assert.equal(s.save.xp, xp + ROAM.xp.full); assert.equal(of('chip').length, 30);
  assert.equal(m.maxHp, CLASSES.esper.hp + 30); assert.ok(m.base > 1.09 && m.quick < 0.76 && m.wit > 1.39 && m.arm < 0.61 && m.heal < 0.61); m.y = s.phys.ground(m.x, m.z, m.y); s.move(m, 1 / 60); assert.ok(m.fast > 1.09);
});
test('隊長が残っている間は砦は落ちず、遠くへ離れて戻っても、隊長はまた出てくる', () => {
  const { s, m } = make({ save: { own: ALL } }), F = site(s, 'fort'); m.hp = m.maxHp = 1e9; F.left = ROAM.boss.when; put(s, { x: 82, z: -66 }); run(s, 1); const b = s.boss; assert.ok(b && b.mech > 0); assert.deepEqual([F.left, F.up.size], [ROAM.boss.when, ROAM.boss.when], '隊長も残りの人数に入る');
  for (let i = 0; i < 3600 && F.left > 1; i++) { for (const e of [...F.up]) if (e !== s.boss) hit(s, e); s.step(1 / 60); } assert.deepEqual([F.left, F.own, s.won], [1, 1, false]);
  put(s, { x: -30, z: 100 }); run(s, 1); assert.equal(s.boss, null, '離れたら、隊長も下がる'); assert.ok(!s.actors.some(e => e.team && e.alive && e.unit === F)); put(s, { x: 82, z: -66 }); run(s, 1); assert.ok(s.boss?.mech > 0 && s.boss.armor === ROAM.boss.armor); assert.deepEqual([F.left, F.up.size], [1, 1]); hit(s, s.boss); assert.ok(s.won); assert.equal(s.boss, null);
});
test('いまいる場所の名前は、そこを離れると「野山」に変わり、戻ると元に戻る', () => { const { s } = make(), at = (x, z) => { put(s, { x, z }); s.where(); return s.here; }; assert.equal(at(-4, -62), '展望塔'); assert.equal(at(-4, -47), '展望塔', '出てすぐは、そのまま'); assert.equal(at(-30, -30), '野山'); assert.equal(at(-4, -62), '展望塔'); assert.equal(at(-84, -70), '奥の宮'); });
test('味方の拠点なら装備をその場で替えられる', () => { const { s, m, of } = make(); m.next = { cls: 'tank', weapon: 'lmg' }; m.hurtT = 9; s.survey(0); assert.deepEqual([m.cls, m.weapon, m.maxHp, m.hp, of('kit').length], ['tank', 'lmg', CLASSES.tank.hp, CLASSES.tank.hp, 1]); put(s, { x: -30, z: 60 }); m.next = { cls: 'esper', weapon: 'smg' }; s.survey(0); assert.equal(m.cls, 'tank'); });
test('取り返した拠点へは、戦っていなければ地図から移動できる', () => { const { s, m } = make({ save: { own: ['port'] } }); m.hurtT = 9; assert.equal(s.travel('wind'), false); s.heat = 5; assert.equal(s.travel('port'), false); s.heat = 0; assert.ok(s.travel('port')); assert.ok(dist(m, site(s, 'port')) < 24); for (const a of s.mates) assert.ok(dist(a, m) < 14, '仲間も一緒に来る'); });
test('仲間はそばについて歩き、戦いが始まるまで撃たない', () => {
  const { s, m } = make({ save: { own: ALL } }); s.rouse = () => {}; for (const S of [...s.sites, ...s.camps]) s.dismiss(S); m.brain = new (class extends BotBrain { think() {} goal() { return { x: 20, y: 1, z: 76 }; } })(s, m); let far = 0; for (let i = 0; i < 20 * 60; i++) { s.step(1 / 60); if (i > 300) far = Math.max(far, ...s.mates.map(a => dist(a, m))); } assert.ok(far < 20, '離れすぎ ' + far); assert.ok(s.mates.every(a => dist(a, m) < 12)); assert.ok(s.mates.every(a => a.shots === 0));
});
test('仲間は、人と重なりそうなときと、歩く先や狙う先にいるときは、わきへよける', () => {
  const { s, m } = make({ save: { own: ALL } }), P = s.phys, wide = p => { for (let a = 0; a < 6.28; a += 0.3) for (let r = 1; r < 8; r++) { const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, y = P.ground(x, z, p.y + 1.5); if (Math.abs(y - p.y) > 0.9 || P.blocked(x, z, y)) return false; } return true; }, O = s.map.open.find(wide), [a, b] = s.mates;
  s.rouse = () => {}; for (const S of [...s.sites, ...s.camps]) s.dismiss(S); put(s, O); m.yaw = 0; const set = (q, dx, dz) => { Object.assign(q, { x: O.x + dx, z: O.z + dz, vx: 0, vz: 0, air: false }); q.y = P.ground(q.x, q.z, O.y + 1.5); q.brain.reset(); };
  for (const [dx, dz] of [[0, 0], [0.3, 0], [0, -0.5], [-0.4, 0.3], [0, 0.6]]) { set(a, dx, dz); set(b, dx, dz); run(s, 1.2); for (const q of [a, b]) assert.ok(dist(q, m) > 1.5, `${dx},${dz} から ${dist(q, m)}`); }
  const front = (ads, dx) => { set(a, dx, -3); set(b, 0, 4); for (let i = 0; i < 90; i++) { m.cmd.ads = ads; s.step(1 / 60); } return Math.abs(a.x - m.x); };
  for (const dx of [0, 0.5, -0.5]) { assert.ok(front(true, dx) > 1, `狙う先は空ける ${dx} → ${front(true, dx)}`); assert.ok(front(false, dx) < 0.9, `見ているだけなら、よけない ${dx} → ${front(false, dx)}`); }
  let near = 0, n = 0; for (let i = 0; i < 40 * 60; i++) { m.x = O.x + Math.sin(i / 90) * 4; m.z = O.z + Math.cos(i / 90) * 4; m.y = P.ground(m.x, m.z, O.y + 1.5); m.yaw = i / 90; s.step(1 / 60); n++; if (s.mates.some(q => dist(q, m) < 1)) near++; } assert.ok(near / n < 0.01, `歩き回っても重ならない ${near / n}`);
});
test('仲間は、桟橋や橋の上でよけても、足場のない側へは落ちない', () => {
  const { s, m, of } = make({ save: { own: ALL } }), P = s.phys; s.rouse = () => {}; for (const S of [...s.sites, ...s.camps]) s.dismiss(S);
  for (const [x, z0, z1, y] of [[69.2, 122, 137, 0.6], [6, 53, 72, 1.6]]) { put(s, { x, y, z: z0 }); for (const a of s.mates) { Object.assign(a, { x: x + (a.id % 2 ? 0.8 : -0.8), z: z0 + 2, y: P.ground(x, z0 + 2, y + 0.3), vx: 0, vz: 0, air: false }); a.brain.reset(); } const n = of('splash').length; let low = 9;
    for (let i = 0; i < 50 * 60; i++) { const u = (i / 60 * 3.2) % ((z1 - z0) * 2), z = u < z1 - z0 ? z0 + u : z1 - (u - (z1 - z0)); m.yaw = z > m.z ? Math.PI : 0; m.vz = (z - m.z) * 60; m.x = x; m.z = z; m.y = P.ground(x, z, y + 0.3); s.step(1 / 60); for (const a of s.mates) if (Math.abs(a.z - (z0 + z1) / 2) < (z1 - z0) / 2 - 2 && Math.abs(a.x - x) < 9) low = Math.min(low, a.y - y); } assert.equal(of('splash').length - n, 0, `${x} で水に落ちた`); assert.ok(low > -1, `${x} で橋から落ちた ${low}`); }
});
test('仲間は、谷底や建物の下に残されても、見ていない間に追いつく。見ている前では消えない', () => {
  const { s, m } = make({ save: { own: ALL } }); s.rouse = () => {}; for (const S of [...s.sites, ...s.camps]) s.dismiss(S); const set = (a, x, y, z) => { Object.assign(a, { x, z, y: s.phys.ground(x, z, y + 0.5), vx: 0, vy: 0, vz: 0, air: false }); a.brain.reset(); }, back = p => { m.yaw = Math.atan2(p.x - m.x, p.z - m.z); };
  for (const [top, low] of [[{ x: -54, y: 8.1, z: -103 }, { x: -41.5, y: -1, z: -102.6 }], [{ x: -12, y: 11.5, z: 12 }, { x: -2, y: 1, z: 12 }]]) {
    put(s, top); for (const a of s.mates) set(a, low.x, low.y, low.z); back(low); run(s, 16); for (const a of s.mates) assert.ok(dist(a, m) < 8 && Math.abs(a.y - m.y) < 2.5, `${top.x} ${dist(a, m)} ${a.y - m.y}`);
  }
  put(s, { x: -121, y: 10.7, z: -58 }); const a = s.mates[0]; set(a, -114.6, 7, -51.6); m.yaw = Math.atan2(m.x - a.x, m.z - a.z); assert.ok(m.y - a.y > 3 && s.seen(a), '9m先の下にいる仲間が見えている'); assert.equal(s.join(a), false); back(a); assert.equal(s.join(a), true); assert.ok(dist(a, m) < 6);
});
test('仲間は、人やほかの仲間と同じ場所には現れない。狭くて立つ所がなければ、空くまで待つ', () => {
  const { s, m } = make({ save: { own: ALL } }), P = s.phys, T = s.map.terrain, [a, b] = s.mates, tight = []; s.rouse = () => {}; for (const S of [...s.sites, ...s.camps]) s.dismiss(S); let n = 0;
  for (let x = -120; x <= 120; x += 3) for (let z = -120; z <= 120; z += 3) for (let y = P.ground(x, z, 40), i = 0; i < 6; i++) { // 地図じゅうの、地面と床と屋根
    if (y > 0.6 && !P.blocked(x, z, y) && !(y <= T.at(x, z) + 0.05 && T.steep(x, z))) for (const yaw of [0.2, 1.8, 3.3, 4.9]) { Object.assign(m, { x, y, z, yaw }); a.x = a.z = b.x = b.z = 900; n++; const p = s.beside(m, a); if (!p) tight.push({ x, y, z, yaw }); else assert.ok(dist(p, m) > 1.2 && Math.abs(p.y - y) < 1.7, `${x},${y},${z}`); }
    const low = P.ground(x, z, y - 1.9); if (low >= y) break; y = low;
  }
  assert.ok(n > 9000 && tight.length > 0 && tight.length / n < 0.01, `${tight.length} / ${n}`); const back = () => { for (const q of s.mates) Object.assign(q, { alive: false, respawn: 0 }); for (const q of s.mates) s.spawn(q); };
  Object.assign(m, tight[0]); back(); assert.ok(!a.alive && a.respawn > 0, '狭い所では待つ'); put(s, s.map.open[0]); run(s, 1); assert.ok(a.alive && b.alive, '広い所へ出ると戻る');
  for (let i = 0; i < 20; i++) { m.yaw = i; back(); assert.ok(a.alive && b.alive); for (const [p, q] of [[a, b], [a, m], [b, m]]) assert.ok(dist(p, q) > 1.19, `2人いっしょに戻っても重ならない ${dist(p, q)}`); }
});
test('仲間は、静かなときは見える所を歩き、敵の近くやしゃがんでいる間は前に出ない', () => {
  for (const narrow of [false, true]) {
    const { s, m } = make({ save: { own: ALL } }), P = s.phys, H = s.map.homes; s.rouse = () => {}; for (const S of [...s.sites, ...s.camps]) s.dismiss(S); s.narrow = narrow; put(s, H[0]); const lim = narrow ? 0.36 : 0.95; let see = 0, n = 0, path = [], i = 0;
    for (let f = 0; f < 40 * 60; f++) { if (f % 600 === 0) { s.nav.cap = 40000; path = s.nav.path(m, H[(f / 300 + 3) % H.length]) || []; i = 0; } const q = path[i]; m.cmd.f = q && f % 600 < 420 ? 0.7 : 0; if (q) { if (dist(q, m) < 1) i++; const y = Math.atan2(m.x - q.x, m.z - q.z) - m.yaw; m.yaw += Math.atan2(Math.sin(y), Math.cos(y)) * 0.12; } s.step(1 / 60); if (f > 180) { n++; if (s.mates.some(a => Math.abs(Math.atan2(Math.sin(Math.atan2(m.x - a.x, m.z - a.z) - m.yaw), Math.cos(Math.atan2(m.x - a.x, m.z - a.z) - m.yaw))) < lim)) see++; } }
    assert.ok(see / n > (narrow ? 0.45 : 0.6), `${narrow ? '縦長' : '横長'} ${see / n}`); const b = s.mates[0].brain; m.cmd.f = 0; run(s, 1); m.low = false; assert.ok(b.leading); m.low = true; assert.ok(!b.leading); m.low = false; const e = s.actors.find(a => a.team); Object.assign(e, { alive: true, away: false, x: m.x + 20, z: m.z }); assert.ok(!b.leading, '敵が近ければ下がる');
  }
});
test('最初の拠点を取り返すまでは、同時に撃つ敵が1人少ない', () => {
  for (const [d, n] of Object.entries(ROAM.fire)) { assert.equal(make({ difficulty: d }).s.fire, n - 1); assert.equal(make({ difficulty: d, save: { own: ['bridge'] } }).s.fire, n); assert.equal(make({ difficulty: d, save: { round: 2 } }).s.fire, n, '2周目は、はじめから元の人数'); }
  const { s } = make(), S = site(s, 'bridge'); put(s, S); wipe(s, S); assert.equal(s.fire, ROAM.fire.normal);
});
test('気づかれるまでは敵は撃たず、しゃがめば近づける。同時に撃つ敵の数には上限がある', () => {
  const { s, m } = make(), S = site(s, 'bridge'); for (const a of s.mates) { a.alive = false; a.respawn = 1e9; } put(s, S, 30); const e = [...S.up][0], look = (d, low, yaw = 0) => { Object.assign(e, { x: 0, z: 0, y: 1, yaw, eyeH: 1.6 }); Object.assign(m, { x: 0, z: -d, y: 1, low }); return e.brain.visible(m); }, ray = s.phys.clear; s.phys.clear = () => true; assert.ok(look(36, false)); assert.ok(!look(36, true)); assert.ok(look(14, true)); assert.ok(!look(14, false, Math.PI), '後ろからは見えない'); e.brain.wary = 5; assert.ok(look(60, false), '警戒すると遠くまで見る'); s.phys.clear = ray;
  put(s, S); m.hp = m.maxHp = 1e9; let most = 0; for (let i = 0; i < 900; i++) { s.step(1 / 60); most = Math.max(most, [...s.turns].filter(a => a.alive && dist(a, m) >= 9).length); } assert.ok(s.turns.size > 0); assert.ok(most <= ROAM.fire.normal + 1, '同時に ' + most);
});
test('依頼は、どの種類も果たせる。三つ続けると強化がもらえる', () => {
  for (const k in QUESTS) { const { s, m, of } = make({ save: { own: ['bridge', 'wind', 'port'] }, seed: 11 }); put(s, { x: 20, y: 1, z: 30 }); let q = null; for (let i = 0; i < 20 && !q; i++) q = ask(s, k); assert.ok(q, k); assert.ok(q.text, k); m.hp = m.maxHp = 1e9;
    for (let i = 0; i < 200 && s.quest; i++) { m.hp = 1e9; if (k === 'camp') { put(s, q.c); for (const e of [...q.c.up]) hit(s, e); } else if (k === 'style') { const S = site(s, 'power'); put(s, S); const e = [...S.up][0]; if (e) { e.brain.spotted = q.style !== 'quiet'; hit(s, e, { head: q.style === 'head', kind: q.style === 'nade' ? 'nade' : q.style === 'skill' ? 'beam' : 'rifle' }); } } else put(s, q.at); run(s, 0.4); } assert.equal(s.quest, null, k + ' を果たせない'); assert.equal(s.save.quests, 1, k); assert.equal(of('quest').at(-1).st, 'done'); }
  const { s, of } = make({ save: { chain: 2, own: ALL } }); put(s, { x: 20, y: 1, z: 30 }); let q = null; while (!q) q = ask(s, 'view'); put(s, q.at); run(s, 0.1); assert.equal(s.save.chain, 0); assert.equal(of('chip')[0].why, 'chain'); while (!(q = ask(s, 'race'))); put(s, q.at); run(s, 0.1); put(s, { x: 20, y: 1, z: 30 }); run(s, q.time + 0.5); assert.equal(of('quest').at(-1).st, 'fail'); assert.equal(s.save.chain, 0);
});
test('建物の上が目当ての依頼は、下にいる間は飛び台を指し、上がると目当てそのものを指す', () => {
  const { s } = make(), v = s.map.views.find(v => v.name === '宿の屋上'), pad = s.map.pads.find(p => dist(p.to, v) < 12 && Math.abs(p.to.y - v.y) < 1.5); put(s, { x: 20, y: 1, z: 30 }); let q = null; for (let i = 0; i < 60 && q?.at !== v; i++) { s.lastView = ''; q = ask(s, 'view'); }
  assert.equal(q.at, v); assert.equal(q.mark, pad.from); run(s, 0.1); assert.equal(s.quest.mark, pad.from); put(s, pad.to, 1); s.me.x = v.x + 4; assert.equal(way(s, v), v); assert.equal(s.sites.every(S => way(s, S.flag) === S.flag), true, '拠点はいつも旗を指す'); put(s, v); run(s, 0.1); assert.equal(s.quest, null);
});
test('街の中を歩いているだけでも、静かな時間が続けば見回りが来て、終わると片づく', () => {
  const { s, m } = make({ save: { own: ALL } }); for (const S of [...s.sites, ...s.camps]) s.dismiss(S); s.rouse = () => {}; s.lull = 1; put(s, s.map.homes[0]); run(s, 9); const b = s.scouts; assert.ok(b, '来ない'); assert.equal(b.up.size, ROAM.scout.left); for (const a of b.up) assert.ok(dist(a, m) > 15);
  let met = false; for (let i = 0; i < 60 && !met; i++) { m.hp = m.maxHp; run(s, 1); met = s.heat > 0; } assert.ok(met, '60秒たっても戦いにならない'); b.time = 0.1; run(s, 1); assert.equal(s.scouts, null); assert.ok(b.end); assert.ok(s.lull > 60, '続けては来ない');
});
test('乱入は四種類とも、果たすことも逃すこともできる', () => {
  const begin = (k, save) => { const g = make({ save, seed: 5 }); put(g.s, { x: 20, y: 1, z: 40 }); g.m.hp = g.m.maxHp = 1e9; let e = null; for (let i = 0; i < 30 && !e; i++) e = stir(g.s, k); assert.ok(e, k); return { ...g, e }; }; assert.deepEqual(Object.keys(EVENTS).sort(), ['bounty', 'core', 'raid', 'supply']);
  { const { s, m, e } = begin('core'); run(s, MECH.warn + 0.3); assert.ok(s.core.on); put(s, e.at); run(s, 0.2); assert.ok(m.mech > 0); assert.equal(s.event, null); assert.equal(s.save.events, 1); m.mech = 0.01; m.boot = 0; run(s, 0.2); assert.equal(s.core.t, Infinity, 'ひとりでに次は出ない'); }
  { const { s, e } = begin('core'); run(s, MECH.warn + 0.3); e.time = 0.1; run(s, 0.3); assert.equal(s.event, null); assert.equal(s.core.on, false); }
  { const { s, e, of } = begin('supply'); put(s, e.at, 12); run(s, 6.2); assert.equal(of('pod').length, 1); assert.ok(e.band.up.size + e.band.left > 0); put(s, e.at, 1.5); run(s, 1.8); assert.equal(s.event, null); assert.equal(of('chip')[0].why, 'supply'); }
  { const { s, e } = begin('bounty'); assert.ok(e.a.hero && e.a.maxHp > CLASSES[e.a.cls].hp * 1.5); hit(s, e.a); run(s, 0.1); assert.equal(s.event, null); assert.equal(s.save.events, 1); }
  for (const win of [true, false]) { const { s, e, of } = begin('raid', { own: ['port', 'bridge'] }); put(s, e.s); if (win) wipe(s, e.band); else { e.time = 20; s.me.alive = false; s.me.respawn = 1e9; run(s, 21); } assert.equal(s.event, null); assert.equal(e.s.own, win ? 0 : 1); assert.equal(of('lost').length, win ? 0 : 1); assert.equal(s.save.own.includes(e.s.id), win); }
});
test('タイトルの背景では、仲間だけが街を歩く', () => { const { s, log } = make({ human: false }); run(s, 12); assert.ok(s.actors.filter(a => a.team).every(a => a.away && !a.alive)); assert.ok(s.actors.filter(a => !a.team).every(a => a.alive && dist(a, { x: 6, z: 20 }) < 40)); assert.ok(!log.some(q => ['shot', 'area', 'quest', 'xp'].includes(q[0]))); });
test('自動操縦で歩かせても、壊れず、拠点を取り返せる', () => {
  const { s, m } = make({ wild: true, seed: 21 }); m.brain = new (class extends BotBrain { goal() { return this.lastSeen && this.lostT < 5 ? this.lastSeen : this.sim.main.at; } })(s, m); s.nav.cap = 20000; let at = { ...m }, still = 0;
  for (let i = 0; i < 110 * 60; i++) { if (i % 30 === 0) { m.hp = m.maxHp; if (dist(m, at) > 2) { at = { x: m.x, z: m.z }; still = 0; } else still += 0.5; assert.ok(still < 30, `動けない ${m.x},${m.y},${m.z}`); } s.step(1 / 60); for (const a of s.actors) assert.ok(Number.isFinite(a.x + a.y + a.z + a.yaw + a.hp), a.name); } assert.ok(s.save.took >= 1); assert.ok(s.save.xp > 300);
});
test('おみくじは1日1回。同じ番号なら同じ中身で、出方はだいたい決めた割合になる', async () => {
  const { LUCK, BAD, BLESS, MOST, read, cleanOmi, today } = await import('../src/omikuji.js'), N = LUCK.map(() => 0), seen = new Set(); for (let n = 1; n <= MOST; n++) { const f = read(n); N[f.v]++; seen.add(f.k); assert.equal(f.items.length, 3); assert.ok(f.verse && f.charm && f.items.every(q => q[1])); assert.equal(f.v === BAD, !f.k); }
  LUCK.forEach((l, i) => assert.ok(Math.abs(N[i] / MOST * 100 - l[1]) < 2.5, `${l[0]} ${N[i]}`)); assert.equal(seen.size, Object.keys(BLESS).length + 1); assert.deepEqual(read(77), read(77)); assert.equal(today(new Date(2027, 0, 3, 23, 59)), '2027-01-03');
  for (const bad of [null, 1, {}, { day: 'x', n: 3 }, { day: '2027-01-02', n: 0 }, { day: '2027-01-02', n: 1e9 }, { day: '2027-01-02', n: 1.5 }]) assert.equal(cleanOmi(bad), null);
});
test('おみくじを引くと、その日だけご利益がつく。凶は結ぶと強化に変わる', async () => {
  const { BAD, MOST, read } = await import('../src/omikuji.js'); let day = '2027-01-02'; const num = f => { for (let n = 1; n <= MOST; n++) if (f(read(n))) return n; }, go = (o = {}) => { const g = make({ save: { own: ALL, ...o }, date: () => day }); g.s.rouse = () => {}; for (const S of [...g.s.sites, ...g.s.camps]) g.s.dismiss(S); return g; }, L = (g, st) => g.log.filter(([k, e]) => k === 'omi' && e.st === st).length;
  for (const i of [0, 1]) { const g = go(), { s, m } = g, q = s.map.luck[i]; assert.equal(s.lots.length, 2); assert.equal(s.nav.straight(q.box, q.box), true); assert.ok(s.nav.path(s.map.homes[0], q.box)?.length && s.nav.path(q.box, q.tie)?.length, '歩いて行ける'); put(s, q.box); run(s, 0.5); assert.equal(s.omi, null); run(s, 1); assert.ok(s.omi); assert.equal(s.lots.length, 0); run(s, 5); assert.equal(L(g, 'new'), 1); const n = s.save.omi.n; put(s, s.map.homes[0]); run(s, 1); put(s, q.box); run(s, 2); assert.equal(s.save.omi.n, n, '2回目は引けない'); assert.equal(L(g, 'again'), 1); day = '2027-01-03'; put(s, s.map.homes[0]); run(s, 1); put(s, q.box); run(s, 2); assert.equal(s.save.omi.day, day, '次の日は引ける'); day = '2027-01-02'; }
  const hp = go().m.maxHp, plus = num(f => f.k === 'plus' && f.v === 1), a = go({ omi: { day, n: plus } }); assert.equal(a.m.maxHp, hp + read(plus).add); assert.equal(go({ omi: { day: '2027-01-01', n: plus } }).m.maxHp, hp, '昨日の分は効かない');
  const x = go({ omi: { day, n: num(f => f.k === 'xp' && !f.v) } }); x.s.gain(100, ''); assert.equal(x.s.save.xp, 130);
  const b = go({ omi: { day, n: num(f => f.v === BAD) } }), chips = () => Object.values(b.s.save.chips).reduce((p, c) => p + c, 0); put(b.s, b.s.map.luck[0].tie); run(b.s, 1.5); assert.equal(chips(), 1); assert.ok(b.s.data().omi.tied); put(b.s, b.s.map.homes[0]); run(b.s, 1); put(b.s, b.s.map.luck[0].tie); run(b.s, 2); assert.equal(chips(), 1, '結べるのは1回');
});
