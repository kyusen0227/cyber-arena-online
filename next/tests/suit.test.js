// キャラクターの形と姿勢の試験
import './three-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASSES, WEAPONS } from '../src/config.js';
const THREE = await import('three');
const { buildSuit, B } = await import('../src/suit.js');
const { Pose, makeBones } = await import('../src/pose.js');

const KEYS = Object.keys(CLASSES), suits = Object.fromEntries(KEYS.map(c => [c, buildSuit(c, 1)]));
const V = (...a) => new THREE.Vector3(...a);

for (const c of KEYS) test('形が正しく作られる: ' + c, () => {
  const { geometry: g, bones } = suits[c], p = g.attributes.position, w = g.attributes.skinWeight, s = g.attributes.skinIndex;
  for (const k of ['position', 'normal', 'color', 'aMat', 'skinWeight']) for (const v of g.attributes[k].array) if (!Number.isFinite(v)) assert.fail(k + ' に数でない値');
  for (let i = 0; i < p.count; i++) {
    const sum = w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i); if (Math.abs(sum - 1) > 1e-3) assert.fail('重みの合計 ' + sum);
    for (let k = 0; k < 4; k++) if (s.getComponent(i, k) >= bones.length) assert.fail('骨の番号');
  }
  g.computeBoundingBox(); const h = g.boundingBox.max.y; assert.ok(h > 1.72 && h < 1.96, '身長 ' + h); assert.ok(Math.abs(g.boundingBox.min.y) < 0.02, '足元 ' + g.boundingBox.min.y);
  bones.forEach((b, i) => assert.ok(b.parent < i));
  const hi = g.index.count / 3, lo = buildSuit(c, 0).geometry.index.count / 3; assert.ok(hi <= 30000, '三角形 ' + hi); assert.ok(lo <= 12000, '軽量の三角形 ' + lo);
});

test('正面の影でクラスを見分けられる', () => {
  const S = 0.02, mask = c => {
    const g = suits[c].geometry, p = g.attributes.position, ix = g.index, set = new Set(), a = V(), b = V(), d = V();
    for (let i = 0; i < ix.count; i += 3) { a.fromBufferAttribute(p, ix.getX(i)); b.fromBufferAttribute(p, ix.getX(i + 1)); d.fromBufferAttribute(p, ix.getX(i + 2)); const n = Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(d), d.distanceTo(a)) / S) + 1; for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) set.add(Math.round((a.x + (b.x - a.x) * u / n + (d.x - a.x) * v / n) / S) + ',' + Math.round((a.y + (b.y - a.y) * u / n + (d.y - a.y) * v / n) / S)); }
    return set;
  };
  const m = KEYS.map(mask);
  for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) { let n = 0; for (const k of m[i]) if (m[j].has(k)) n++; const r = n / (m[i].size + m[j].size - n); assert.ok(r < 0.82, `${KEYS[i]} と ${KEYS[j]} の重なり ${r.toFixed(2)}`); }
});

const actor = (cls, o = {}) => ({ cls, weapon: 'rifle', x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, air: false, low: false, slide: 0, sprinting: false, reload: 0, sk: null, ...o });
function play(cls, o, sec, each) {
  const root = new THREE.Group(), J = makeBones(suits[cls].bones, root), gun = { group: new THREE.Group(), left: -0.345, mag: new THREE.Group() }; root.add(gun.group);
  const a = actor(cls, o), P = new Pose(cls, J, suits[cls], gun, 1);
  for (let t = 0; t < sec; t += 1 / 60) { P.update(1 / 60, a, 0); root.updateMatrixWorld(true); if (t > sec / 2) each?.({ J, P, gun, root, a }); }
  return { J, P, gun, root, a };
}
const head = J => J[B.head].localToWorld(V(0, 0.13, 0));

for (const c of KEYS) test('見た目の頭が当たり判定と合う: ' + c, () => {
  let h = head(play(c, {}, 1.5).J); assert.ok(h.distanceTo(V(0, 1.62, 0)) < 0.06, '立ち ' + h.toArray().map(v => v.toFixed(3)));
  h = head(play(c, { low: true }, 1.5).J); assert.ok(h.distanceTo(V(0, 1.08, 0)) < 0.12, 'しゃがみ ' + h.toArray().map(v => v.toFixed(3)));
  h = head(play(c, { low: true, slide: 0.4, vz: -14 }, 1.5).J); assert.ok(h.distanceTo(V(0, 1.08, 0)) < 0.2, 'すべり ' + h.toArray().map(v => v.toFixed(3)));
  play(c, { vz: -7.2 }, 2, ({ J }) => { const q = head(J); assert.ok(q.distanceTo(V(0, 1.62, 0)) < 0.14, '走り ' + q.toArray().map(v => v.toFixed(3))); });
});

for (const c of KEYS) test('足が地面に、手が銃に付いている: ' + c, () => {
  for (const o of [{}, { vz: -7.2 }, { vz: -10, sprinting: true }, { vx: 6 }, { vz: 6 }, { low: true }, { pitch: 0.9 }, { pitch: -0.9 }]) for (const weapon of Object.keys(WEAPONS)) {
    let low = 9, high = -9; play(c, { ...o, weapon }, 1.4, ({ J, P }) => {
      const y = [B.ankleR, B.ankleL].map(i => Math.min(J[i].localToWorld(V(0, -0.09, -0.15)).y, J[i].localToWorld(V(0, -0.09, 0.07)).y)); low = Math.min(low, ...y); high = Math.max(high, Math.min(...y));
      for (const [i, t] of [[B.handR, P.gripR], [B.handL, P.gripL]]) { const d = J[i].getWorldPosition(V()).distanceTo(t); assert.ok(d < 0.03, `手が離れている ${i} ${d.toFixed(3)} ${JSON.stringify(o)}`); }
    });
    assert.ok(low > -0.04, `めり込み ${low.toFixed(3)} ${JSON.stringify(o)}`); assert.ok(Math.abs(o.vz || 0) > 7 || high < 0.12, `浮いている ${high.toFixed(3)} ${JSON.stringify(o)}`);
  }
});

test('おかしな値が来ても姿勢が壊れない', () => {
  const ok = J => J.every(b => b.matrixWorld.elements.every(Number.isFinite));
  for (const o of [{ vx: 300, vz: -300 }, { pitch: 1.55 }, { pitch: -1.55 }, { air: true, vz: -12 }, { reload: 0.8 }, { sk: { k: 'beam', phase: 'fire', t: 0 } }, { sk: { k: 'meteor', phase: 'dash', t: 0 } }]) for (const c of KEYS) assert.ok(ok(play(c, o, 0.6).J), c + JSON.stringify(o));
  const r = play('esper', {}, 0.2); r.P.update(0, r.a, 0); r.P.update(0.5, r.a, 0); r.root.updateMatrixWorld(true); assert.ok(ok(r.J));
  r.P.kill(1, 0.3); for (let i = 0; i < 90; i++) r.P.die(1 / 60); r.root.updateMatrixWorld(true); assert.ok(ok(r.J)); assert.ok(head(r.J).y < 0.6, '倒れた頭の高さ ' + head(r.J).y); r.P.revive(); for (let i = 0; i < 90; i++) r.P.update(1 / 60, r.a, 0); r.root.updateMatrixWorld(true); assert.ok(Math.abs(head(r.J).y - 1.62) < 0.06);
});

for (const c of KEYS) test('くつろいだ立ち姿: ' + c, () => {
  const { J, P } = play(c, { rest: true, look: 0.4 }, 2); const h = head(J); assert.ok(Math.abs(h.y - 1.62) < 0.08, '頭の高さ ' + h.y); assert.ok(J[B.handR].getWorldPosition(V()).distanceTo(P.gripR) < 0.03, '右手が銃から離れている');
  for (const i of [B.ankleL, B.ankleR]) { const y = J[i].getWorldPosition(V()).y; assert.ok(y > 0.05 && y < 0.14, '足 ' + y); } assert.ok(J.every(b => b.matrixWorld.elements.every(Number.isFinite)));
});
