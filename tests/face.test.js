// 顔の画像と、影の表の試験
import './three-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { HostSession, GuestSession } from '../src/session.js';
import { cleanFace } from '../src/protocol.js';
import { buildMap, STAGES } from '../src/map-data.js';
import { CLASSES } from '../src/config.js';
const { bakeAO } = await import('../src/ao.js'), { buildSuit } = await import('../src/suit.js');

const F = (c, n = 400) => 'data:image/jpeg;base64,/9j/' + c.repeat(n);
function pair() { // 遅れのない、つながった2本の線
  const a = { on: {}, log: [], send: s => { a.log.push(s); queueMicrotask(() => b.on.text?.(s)); }, fast() {}, close() {} }, b = { on: {}, log: [], send: s => { b.log.push(s); queueMicrotask(() => a.on.text?.(s)); }, fast() {}, close() {} }; return [a, b];
}
const tick = () => new Promise(r => setTimeout(r, 5));

test('画像の形を確かめる', () => {
  assert.equal(cleanFace(F('A')), F('A')); for (const x of [null, 3, {}, '', 'https://example.com/a.jpg', 'data:image/svg+xml;base64,AAAA', 'data:text/html;base64,AAAA', F('A') + '"><img>', F('A', 20001), 'data:image/jpeg;base64,AAAA']) assert.equal(cleanFace(x), '');
});

test('合言葉の部屋では全員に届き、途中から来た人にも届く', async () => {
  const H = new HostSession({ code: 'ABCDE', name: 'h', kit: {}, face: F('H') }), g = []; const join = face => { const [x, y] = pair(); H.accept(x); const s = new GuestSession({ link: y, name: 'g', kit: {}, face }); g.push(s); return s; };
  const a = join(F('a')); await tick(); assert.equal(a.faces.get(0), F('H')); assert.equal(H.faces.get(a.you), F('a'));
  const b = join(''); await tick(); assert.equal(b.faces.get(0), F('H')); assert.equal(b.faces.get(a.you), F('a'));
  a.setFace(F('z')); await tick(); assert.equal(b.faces.get(a.you), F('z')); a.setFace(''); await tick(); assert.ok(!b.faces.get(a.you)); H.setFace(F('q')); await tick(); assert.equal(b.faces.get(0), F('q'));
  b.link.send(JSON.stringify({ t: 'face', d: 'javascript:1' })); await tick(); assert.ok(!a.faces.get(b.you));
  H.start(() => {}); await tick(); assert.ok(a.info().members.every(m => m.slot >= 0), '席の番号が届く'); H.close(); a.close(); b.close();
});

test('ランダムマッチでは送らず、受け取らない', async () => {
  const H = new HostSession({ code: 'x', random: true, name: 'h', kit: {}, face: F('H') }), [x, y] = pair(); H.accept(x); const a = new GuestSession({ link: y, name: 'g', kit: {}, face: F('a') }); await tick(); a.setFace(F('b')); await tick(); H.setFace(F('k')); await tick();
  assert.ok(![...x.log, ...y.log].some(s => s.includes('data:image')), '画像が流れた'); y.send(JSON.stringify({ t: 'face', d: F('a') })); x.send(JSON.stringify({ t: 'face', id: 0, d: F('H') })); await tick(); assert.equal(H.faces.get(a.you), undefined); assert.equal(a.faces.size, 0); H.close(); a.close();
});

for (const c of Object.keys(CLASSES)) test('顔の面が頭の前にある: ' + c, () => {
  const g = buildSuit(c, 1).face, p = g.attributes.position, u = g.attributes.uv; assert.ok(p && u); let l = 0, r = 0;
  for (let i = 0; i < p.count; i++) { assert.ok(p.getZ(i) < 0.02, '後ろに回り込んだ'); assert.ok(p.getY(i) > -0.02 && p.getY(i) < 0.33, '高さ ' + p.getY(i)); if (u.getX(i) < 0.3) l = Math.max(l, p.getX(i)); if (u.getX(i) > 0.7) r = Math.min(r, p.getX(i)); }
  assert.ok(l > 0.02 && r < -0.02, '正面から見て左右が逆'); g.computeVertexNormals(); const n = g.attributes.normal; let z = 0; for (let i = 0; i < n.count; i++) z += n.getZ(i); assert.ok(z / n.count < -0.5, '面が内側を向いている');
});

for (const id of Object.keys(STAGES)) test('影の表: ' + id, () => {
  const m = buildMap(id), t0 = performance.now(), A = bakeAO(m.solids, m.bounds), ms = performance.now() - t0; assert.ok(ms < 900, ms + 'ms');
  const inside = (x, y, z, r = 0) => m.solids.some(b => !b.air && x > b.x0 - r && x < b.x1 + r && y > b.y0 - r && y < b.y1 + r && z > b.z0 - r && z < b.z1 + r); let open = 0, near = 0, no = 0, nn = 0;
  for (let x = -m.bounds.x + 3; x < m.bounds.x - 3; x += 0.9) for (let z = -m.bounds.z + 3; z < m.bounds.z - 3; z += 0.9) { if (!inside(x, 1, z, 3)) { open += A.at(x, 0, z, 0, 1, 0); no++; } }
  for (const b of m.solids) if (!b.air && b.k !== 'bound' && b.y0 < 0.1 && b.y1 > 1.2 && b.x1 - b.x0 > 1.5) { const x = (b.x0 + b.x1) / 2, z = b.z1 + 0.06; if (!inside(x, 0.2, z)) { near += A.at(x, 0, z, 0, 1, 0); nn++; } }
  assert.ok(no > 20 && nn > 3, no + ',' + nn); assert.ok(open / no > 0.95, '開けた床 ' + open / no); assert.ok(near / nn < 0.75, '壁ぎわ ' + near / nn);
});
