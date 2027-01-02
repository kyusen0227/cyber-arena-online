// オープンワールドの土地。敵も味方も行けて、宝箱が開けられ、赤の砦は門が開くまで入れないか
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildField, CHEST_IDS, height, HALF, WATER, ROADS, PLACES, nearLine } from '../src/field.js';
import { FieldPhysics, FieldNav } from '../src/terrain.js';
import { way } from '../src/roam-tasks.js';

const M = buildField(), P = new FieldPhysics(M.solids, M.terrain);
const flood = (P, from) => { const N = new FieldNav(P, M.bounds), s = N.nearest(from), on = new Set([s]), q = [s]; while (q.length) for (const l of q.pop().links) if (!on.has(l.n)) { on.add(l.n); q.push(l.n); } const near = p => { let d = 9; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const n of N.col(Math.floor(p.x) + i, Math.floor(p.z) + j)) if (on.has(n) && Math.abs(n.y - p.y) < 1.3) d = Math.min(d, Math.hypot(n.x - p.x, n.z - p.z)); return d; }; near.on = on; return near; };
const shut = flood(P, M.homes[0]); P.drop(M.solids.filter(b => b.k === 'shield')); const open = flood(P, M.homes[0]);
const free = p => !P.blocked(p.x, p.z, p.y) && Math.abs(P.ground(p.x, p.z, p.y) - p.y) < 0.3;

test('拠点の見張り、援軍、旗、復帰の場所は、どれも立てて、街から歩いて行ける', () => {
  for (const s of M.sites) for (const [n, L] of Object.entries({ flag: [s.flag], back: s.back, posts: s.posts, rear: s.rear, boss: s.boss ? [s.boss] : [] })) for (const p of L) { assert.ok(free(p), `${s.id} ${n} が埋まっている ${p.x},${p.y},${p.z}`); assert.ok(open(p) < 1.4, `${s.id} ${n} へ行けない ${p.x},${p.y},${p.z}`); }
  for (const c of M.camps) for (const p of c.at) assert.ok(free(p) && open(p) < 1.4, `${c.id} ${p.x},${p.y},${p.z}`); for (const p of M.homes) assert.ok(free(p));
});
test('床や橋の上から、その床を抜けて下の階へ落ちる道はない', () => {
  let n = 0; for (const a of open.on) for (const { n: b } of a.links) { if (b.y > a.y - 0.6) continue; n++; for (const s of P.near(b.x, b.z)) if (s.k !== 'bound' && b.x > s.x0 && b.x < s.x1 && b.z > s.z0 && b.z < s.z1) assert.ok(s.y1 < b.y + 0.6 || s.y0 > a.y, `${a.x},${a.y},${a.z} → ${b.x},${b.y},${b.z} の間に ${s.k}`); } assert.ok(n > 1000, `${n}`);
});
test('開けた場所と見晴らし台は、空いていて、歩くか飛び台で行ける。宝箱の名前は重ならない', () => {
  assert.ok(M.open.length > 40, `${M.open.length}`); for (const p of M.open) assert.ok(free(p) && open(p) < 1.6, `開けた場所 ${p.x},${p.z}`); assert.equal(M.views.length, 6); for (const p of M.views) assert.ok(free(p) && (open(p) < 1.6 || p.y > 6), `見晴らし ${p.name}`);
  assert.deepEqual([...M.chests.map(c => c.id), ...M.sites.map(s => s.id + '!')].sort(), [...CHEST_IDS].sort()); assert.equal(new Set(CHEST_IDS).size, CHEST_IDS.length);
});
test('赤の砦は、門が開くまで外から入れない', () => { const f = M.sites.at(-1); for (const p of [f.flag, ...f.posts, M.mech]) { assert.ok(shut(p) > 5, '閉まっている間は入れない'); assert.ok(open(p) < 1.4, '開けば入れる'); } });
test('援軍は、復帰する所のすぐ近くには出ない', () => { for (const s of M.sites) for (const r of s.rear) for (const b of s.back) assert.ok(Math.hypot(r.x - b.x, r.z - b.z) > 9, `${s.id} ${r.x},${r.z}`); });
test('高い所にある目当ては、下にいる間は飛び台を指し、目印どおりに進めば着く', () => {
  const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), lands = new Map(M.pads.map(p => [p, flood(P, p.to)])); let most = 0, n = 0;
  for (const goal of [...M.views, ...M.chests, ...M.sites.map(s => s.chest)]) {
    const me = { ...M.homes[0] }, S = { me, map: M }; let go = open, hops = 0, at = way(S, goal); while (at !== goal) { const pad = M.pads.find(p => p.from === at); assert.ok(pad && hops < 6, `${goal.name || goal.at}`); assert.ok(go(pad.from) < 1.6, `乗り場へ行けない ${pad.from.x},${pad.from.z}`); Object.assign(me, pad.to); go = lands.get(pad); hops++; at = way(S, goal); }
    if (hops) { n++; assert.ok(go(goal) < 1.6 || near(me, goal) < 12, `着地点から行けない ${goal.name || goal.at}`); } else if (M.views.includes(goal)) assert.ok(open(goal) < 1.6, goal.name); most = Math.max(most, hops);
  }
  assert.ok(n >= 4 && most >= 3, `${n} ${most}`);
});
test('宝箱は、歩くか、飛び台か、箱に跳び乗れば、必ず手が届く', () => {
  const by = [...M.pads.map(p => p.to)]; let walk = 0, high = 0; assert.ok(M.chests.length >= 30); assert.equal(new Set(M.chests.map(c => `${c.x},${c.z}`)).size, M.chests.length);
  for (const c of M.chests) { assert.ok(free(c), `埋まっている ${c.at} ${c.x},${c.y},${c.z}`); if (open(c) < 1.6) { walk++; continue; } high++; const pad = by.some(p => Math.abs(p.y - c.y) < 1 && Math.hypot(p.x - c.x, p.z - c.z) < 12), road = c.at === 'wild' && c.y > 6, climb = ['port', 'fall'].includes(c.at) && c.y - P.base(c.x, c.z) < 2.9; assert.ok(pad || road || climb, `届かない ${c.at} ${c.x},${c.y},${c.z}`); }
  assert.ok(walk > 20 && high >= 4, `${walk} ${high}`);
  for (const c of M.chests) if (Math.abs(c.y - M.terrain.at(c.x, c.z)) < 0.1) for (const [a, b] of [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]]) assert.ok(M.terrain.normal(c.x + a, c.z + b, 1).y > 0.96, `斜面に傾いて埋まる ${c.id} ${c.x},${c.z}`);
});
test('飛び台の着地点は空いていて、飛んでいる間に建物へ突き当たらない', () => {
  for (const { from, to, up } of M.pads) { assert.ok(free(from) && free(to), `${from.x},${from.z} → ${to.x},${to.z}`); const G = 18, dy = to.y - from.y, top = Math.max(0, dy) + up, v = Math.sqrt(2 * G * top), T = v / G + Math.sqrt(2 * (top - dy) / G); for (let i = 1; i < 60; i++) { const t = T * i / 60, k = i / 60, x = from.x + (to.x - from.x) * k, z = from.z + (to.z - from.z) * k, y = from.y + v * t - G * t * t / 2; assert.ok(!P.blocked(x, z, y), `ぶつかる ${from.x},${from.z}→${to.x},${to.z} で ${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}`); assert.ok(P.base(x, z) < y + 0.3); } }
});
test('高速道路のわきに、はまって動けない溝はない', () => { for (const x of [37.5, 38, 46.8, 47.2, 47.8]) for (let z = -11; z > -82; z -= 0.5) assert.ok(!M.terrain.steep(x, z), `${x},${z}`); });
test('道の上は歩きやすく、木や岩でふさがらない。高さの値はどこでも有効', () => {
  for (const r of ROADS) for (let i = 0; i < r.p.length - 1; i++) for (let t = 0; t < 1; t += 0.1) { const x = r.p[i][0] + (r.p[i + 1][0] - r.p[i][0]) * t, z = r.p[i][1] + (r.p[i + 1][1] - r.p[i][1]) * t; assert.ok(!M.terrain.steep(x, z), `急すぎる ${x},${z}`); for (const b of M.solids) if (b.k === 'trunk' || b.k === 'rock') assert.ok(x < b.x0 - 1 || x > b.x1 + 1 || z < b.z0 - 1 || z > b.z1 + 1 || b.at, `道の上の ${b.k} ${x},${z}`); }
  for (let i = 0; i < 3000; i++) { const x = (i * 37.7) % (HALF * 2) - HALF, z = (i * 91.3) % (HALF * 2) - HALF, h = height(x, z); assert.ok(Number.isFinite(h) && h > -6.01 && h < 60); } for (const p of Object.values(PLACES)) assert.ok(p.name && (p.y > WATER || p.name === '北の滝')); assert.ok(nearLine(ROADS[0].p, -44, 2).d < 0.1);
});
