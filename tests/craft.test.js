// 自分で作る遊び。置ける所と置けない所、くっつき方、当たり判定、道の調べ直し、保存
import test from 'node:test';
import assert from 'node:assert/strict';
import { RoamSim } from '../src/roam.js';
import { Craft, KEYS, PARTS, HUES, WORDS, piece, cleanPiece, cleanMade } from '../src/craft.js';
import { HALF, PLACES, gap } from '../src/field.js';
import { CRAFT, MOVE } from '../src/config.js';
import { STEPS, Coach } from '../src/coach.js';

const H = Math.PI / 2, id = k => KEYS.indexOf(k), hyp = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const make = (o = {}) => { const log = [], s = new RoamSim({ seed: 3, ...o }); const e0 = s.emit; s.emit = (k, e) => { log.push([k, e]); e0?.call(s, k, e); }; s.askT = s.evT = s.lull = 1e9; s.rouse = () => {}; s.people = () => {}; return { s, m: s.me, C: s.craft, of: k => log.filter(l => l[0] === k).map(l => l[1]) }; };
// 平らで広い所
const AT = (() => { const { s } = make(), T = s.map.terrain; return s.map.open.find(p => { let lo = 1e9, hi = -1e9; for (let x = -7; x <= 7; x += 2) for (let z = -7; z <= 7; z += 2) { const y = T.at(p.x + x, p.z + z); lo = Math.min(lo, y); hi = Math.max(hi, y); } return hi - lo < 1.3 && s.sites.every(S => gap(S, p.x, p.z) > 16) && s.camps.every(c => gap(PLACES[c.id], p.x, p.z) > 16) && !s.phys.solids.some(b => Math.abs(b.x - p.x) < 8 + b.w / 2 && Math.abs(b.z - p.z) < 8 + b.d / 2); }); })();
const stand = (o, x = AT.x, z = AT.z) => { const { s, m } = o; Object.assign(m, { x, z, y: s.map.terrain.at(x, z), vx: 0, vz: 0, yaw: 0, pitch: 0, air: false }); s.mates.forEach((a, i) => Object.assign(a, { x: x + 9 + i, z: z + 12, y: s.map.terrain.at(x + 9 + i, z + 12) })); return o; };
const odd = v => Math.floor(v / 2) * 2 + 1, high = ({ s }) => { let y = -1e9; for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) y = Math.max(y, s.map.terrain.at(AT.x + i, AT.z + j)); return Math.ceil(y * 4); };
const put = ({ C, m }, k, x, z, h, r = 0, c = 0, t) => C.put([id(k), x, z, h, r, c, ...(t ? [t] : [])], m);

test('部品の表は、形と向きがそろっている', () => {
  assert.ok(KEYS.length >= 12 && HUES.length === 8 && CRAFT.every > 0); for (const k of KEYS) { const P = PARTS[k]; assert.ok(P.label && P.hull.length === 3, k); for (const [x, y, z, w, h, d] of P.solid || []) assert.ok(Math.abs(x) + w / 2 <= P.hull[0] / 2 + 0.16 && Math.abs(z) + d / 2 <= P.hull[2] / 2 + 0.16 && y + h <= P.hull[1] + 1e-6, `${k} の当たり判定が外へはみ出す`); }
  const p = piece([id('wall'), 0, 1, 0, 1, 0]); assert.ok(Math.abs(p.box.w - 0.2) < 1e-9 && Math.abs(p.box.d - 2) < 1e-9, '回すと幅と奥行きが入れ替わる'); const S = PARTS.stair.solid; for (let i = 1; i < S.length; i++) assert.ok(S[i][4] - S[i - 1][4] <= MOVE.step, '階段は歩いて上れる');
});
test('壊れた保存や、升目に合わない物は読み込まない', () => {
  assert.equal(cleanPiece(null), null); assert.equal(cleanPiece([99, 1, 1, 0, 0, 0]), null); assert.equal(cleanPiece([0, 2, 1, 0, 0, 0]), null, 'ブロックは奇数の升'); assert.equal(cleanPiece([0, 1.5, 1, 0, 0, 0]), null); assert.equal(cleanPiece([0, NaN, 1, 0, 0, 0]), null); assert.equal(cleanPiece([0, 9999, 1, 0, 0, 0]), null); assert.equal(cleanPiece([0, 1, 1, 0, 7, 0]), null);
  assert.deepEqual(cleanPiece([id('sign'), 1, 2, 0, 0, 0, '  あ\u202eい\nうえおかきくけこさしす']), [id('sign'), 1, 2, 0, 0, 0, 'あいうえおかきくけこ']); assert.equal(cleanPiece([id('sign'), 1, 2, 0, 0, 0])[6], WORDS[0]); assert.deepEqual(cleanMade('x'), []); assert.deepEqual(cleanMade({ L: [[0, 1, 1, 0, 0, 0], 3] }), [[0, 1, 1, 0, 0, 0]]); assert.equal(cleanMade(Array(999).fill([0, 1, 1, 0, 0, 0])).length, CRAFT.max);
});
test('置くと当たり判定ができ、弾も人も止まり、こわすと消える', () => {
  const o = stand(make()), { s, m, C, of } = o, h = high(o), x = odd(AT.x), z = odd(AT.z) - 4; assert.equal(put(o, 'box', x, z, h), ''); assert.equal(of('put').length, 1); const a = { x, y: h / 4 + 1, z: z + 5 }, d = { x: 0, y: 0, z: -1 }; assert.ok(s.phys.ray(a, d, 9)?.solid?.craft, '弾が当たる'); assert.ok(s.phys.blocked(x, z, h / 4)); assert.ok(Math.abs(s.phys.ground(x, z, h / 4 + 2.1) - h / 4 - 2) < 1e-6, '上に立てる');
  assert.equal(put(o, 'box', x, z, h), 'ほかの物と重なっている'); const n = s.phys.solids.length; assert.ok(C.take(C.list[0], m)); assert.equal(s.phys.solids.length, n - 1); assert.ok(!s.phys.ray(a, d, 5)?.solid); assert.ok(!s.phys.blocked(x, z, h / 4)); assert.equal(C.take(piece([0, 1, 1, 0, 0, 0]), m), false); assert.equal(put(o, 'box', x, z, h), '');
});
test('何もない空中や、地面の中には置けない。下に物があれば積める', () => { const o = stand(make()), h = high(o), x = odd(AT.x), z = odd(AT.z) - 4; assert.equal(put(o, 'box', x, z, h + 20), '何かにくっつけて置こう'); assert.equal(put(o, 'slab', x, z, h - 24), '地面に埋まってしまう'); assert.equal(put(o, 'box', x, z, h), ''); assert.equal(put(o, 'box', x, z, h + 8), ''); assert.equal(put(o, 'box', x + 2, z, h + 8), '', '横にもくっつく'); });
test('敵の拠点、宝箱、飛び台、滑走路、人の足もとには置けない', () => {
  const o = stand(make()), { s, C, m } = o, try1 = (x, z, k = 'slab') => { const q = [id(k), odd(x), odd(z), 0, 0, 0], p = piece(q), [, hi] = C.ground(p); q[3] = Math.ceil(hi * 4); return C.why(piece(q)); };
  for (const S of s.sites.filter(S => S.own)) assert.equal(try1(S.x, S.z), '敵の拠点のそばには作れない'); for (const c of s.camps) assert.equal(try1(PLACES[c.id].x, PLACES[c.id].z), '敵の野営地には作れない'); assert.equal(try1(PLACES.strip.x, PLACES.strip.z), '滑走路には作れない'); assert.equal(try1(m.x, m.z), '自分と重なっている');
  for (const q of [...s.map.chests, ...s.map.pads.map(p => p.from), ...s.map.cars]) assert.ok(try1(q.x, q.z), `${q.id || q.k || 'car'} をふさげてしまう`); const q = s.map.things.find(t => t.k === 'holo'); assert.ok(try1(q.x, q.z));
});
test('見ている先に、床、壁、屋根、階段とつなげて建てられる', () => {
  const o = stand(make()), { s, m, C } = o, go = (k, yaw, pitch) => { Object.assign(m, { yaw, pitch }); const A = C.aim(m, { k }); assert.equal(A.why, '', `${k} ${A.why}`); assert.equal(C.put(A.p.q, m), ''); return C.list.at(-1); };
  const a = go('floor', 0, -0.5), b = go('floor', 0, -0.5); assert.ok(b.x === a.x && b.z === a.z - 2 && b.y === a.y, '床の上を見ると、先へ延びる'); const w = go('wall', 0, -0.1); assert.ok(w.z < m.z && w.r === 0); const r = go('floor', 0, 0.25); assert.ok(r.y > a.y + 2, '見上げると屋根になる'); assert.ok(C.list.every(p => p.solids.length));
  const g = stand(make()), A = g.C.aim(Object.assign(g.m, { pitch: 0.9 }), { k: 'box' }); assert.ok(A.why, '空を見ても置けない'); void s;
});
test('回すと向きが変わり、見ている先の物を選んでこわせる', () => { const o = stand(make()), { s, m, C } = o; m.pitch = -0.4; const a = C.aim(m, { k: 'wall' }), b = C.aim(m, { k: 'wall', rot: 1 }); assert.ok(a.p.r !== b.p.r); C.put(a.p.q, m); m.pitch = -0.1; const L = C.look(s.eye(m), s.aim(m.yaw, m.pitch)); assert.ok(L?.p === C.list[0]); m.yaw = Math.PI; assert.equal(C.look(s.eye(m), s.aim(m.yaw, m.pitch)), null); });
test('階段を歩いて上れて、入口を通り抜けられて、壁は通れない', () => {
  const walk = (k, t, set) => { const o = stand(make()), { s, m } = o, h = Math.ceil((Math.max(...[-1, 1].flatMap(i => [-2, 2].map(j => s.map.terrain.at(odd(AT.x) + i, Math.round(AT.z / 2) * 2 - 4 + j)))) - 0.05) * 4), x = odd(AT.x), z = Math.round(AT.z / 2) * 2 - 4; assert.equal(put(o, k, x, z, h), ''); Object.assign(m, { x, z: z + 4, y: s.map.terrain.at(x, z + 4), yaw: 0 }); let top = m.y; for (let i = 0; i < t * 60; i++) { Object.assign(m.cmd, { f: 1, r: 0 }); s.step(1 / 60); top = Math.max(top, m.y); } return { m, z, h: h / 4, top }; };
  const a = walk('stair', 1.2); assert.ok(a.top > a.h + 2.6, `階段 ${a.top - a.h}`); const b = walk('door', 1.3); assert.ok(b.m.z < b.z - 1, '入口'); const c = walk('wall', 1.3); assert.ok(c.m.z > c.z + 0.3, '壁'); const d = walk('window', 1.3); assert.ok(d.m.z > d.z + 0.3, '窓');
});
test('壁で囲っても、仲間は回り道をする。こわせば元の道に戻る', () => {
  const o = stand(make()), { s, C, m } = o, T = s.map.terrain, x = odd(AT.x), z = Math.round(AT.z / 2) * 2, A = { x, z: z + 5 }, B = { x, z: z - 5 }; for (const q of [A, B]) q.y = T.at(q.x, q.z); const len = () => { const P = s.nav.path(A, B); assert.ok(P?.length, '道がある'); let n = 0; for (let i = 1; i < P.length; i++) n += hyp(P[i - 1], P[i]); return n; }, n0 = len(), h = high(o);
  Object.assign(m, { x: x + 20, z: z + 20, y: T.at(x + 20, z + 20) }); for (let i = -3; i <= 3; i++) assert.equal(put(o, 'wall', x + i * 2, z, h), '', `${i}`); const n1 = len(); assert.ok(n1 > n0 + 2, `${n0} → ${n1}`); while (C.list.length) C.take(C.list[0], m); assert.ok(Math.abs(len() - n0) < 1.5);
});
test('旗は1本だけ。自分の拠点として、移動も復帰もできる', () => {
  const o = stand(make()), { s, m, C } = o, B = s.bases().length, y = (x, z) => Math.ceil(C.ground(piece([id('flag'), x, z, 0, 0, 0]))[1] * 4), at = (x, z) => put(o, 'flag', x, z, y(x, z)); const x = Math.round(AT.x), z = Math.round(AT.z) - 4; assert.equal(at(x, z), ''); assert.equal(at(x + 3, z), ''); assert.equal(C.list.filter(p => p.k === 'flag').length, 1, '立て直すと前のは消える'); assert.equal(s.bases().length, B + 1); assert.equal(s.data().own.length, s.save.own.length, '取った拠点の数には入らない');
  Object.assign(m, { x: 2, z: 16, y: s.map.terrain.at(2, 16), hurtT: 99 }); for (const S of [...s.sites, ...s.camps]) s.dismiss(S); s.step(1 / 60); assert.ok(s.travel('mine')); assert.ok(hyp(m, C.flag) < 6); assert.equal(s.home()?.id, 'mine'); assert.ok(!s.phys.blocked(m.x, m.z, m.y)); C.take(C.flag, m); assert.equal(s.bases().length, B);
});
test('保存した物は、遊び直しても、世界が組み直されても残る', () => {
  const o = stand(make()), h = high(o), x = odd(AT.x), z = odd(AT.z) - 4; put(o, 'box', x, z, h); put(o, 'sign', x, z + 3, h + 1, 0, 3, 'わが家'); const d = JSON.parse(JSON.stringify(o.C.data())), { s } = make({ made: cleanMade(d) }); assert.deepEqual(s.craft.data(), d); assert.ok(s.phys.blocked(x, z, h / 4)); s.build(); assert.ok(s.phys.blocked(x, z, h / 4), '組み直しても当たり判定がある'); assert.equal(s.phys.solids.filter(b => b.craft && b.craft.k === 'box').length, 1); assert.ok(s.map.solids.every(b => !b.craft), '土地の元の形は変えない');
});
test('数と看板の上限を守る', () => { const o = stand(make()), C = new Craft(o.s, []), h = high(o); for (let i = 0; i < CRAFT.signs; i++) C.add(piece([id('sign'), odd(AT.x), Math.round(AT.z / 2) * 2 - 4, h + 8 + i * 8, 0, 0, 'あ'])); assert.match(C.why(piece([id('sign'), odd(AT.x) + 2, Math.round(AT.z / 2) * 2 - 4, h, 0, 0, 'あ'])), /看板は/); while (C.list.length < CRAFT.max) C.add(piece([0, 1, 1, 200, 0, 0])); assert.match(C.why(piece([0, odd(AT.x), odd(AT.z) - 4, h, 0, 0])), /個まで/); });
test('見ている先を探す計算は軽い', () => { const o = stand(make()), { m, C } = o, h = high(o); for (let i = 0; i < 240; i++) C.add(piece([id('box'), odd(AT.x) - 12 + i % 12 * 2, odd(AT.z) - 6 - Math.floor(i / 12) % 5 * 2, h + Math.floor(i / 60) * 8, 0, 0])); C.aim(m, { k: 'wall' }); const t = performance.now(); for (let i = 0; i < 100; i++) { m.yaw = i; m.pitch = Math.sin(i) * 0.6; C.aim(m, { k: KEYS[i % KEYS.length], rot: i }); } const ms = (performance.now() - t) / 100; assert.ok(ms < 4, `${ms}ms`); });
test('作っている間だけ、置き方の案内が出る', () => { const { s, m, C } = make(), c = new Coach({}); s.phase = 'live'; m.craft = true; c.wait = 0; assert.equal(c.tick(0.1, m, s).step?.k, 'put'); m.craft = false; c.tick(0.1, m, s); assert.ok(!c.now?.make); assert.ok(STEPS.some(q => q.k === 'make')); void C; });
