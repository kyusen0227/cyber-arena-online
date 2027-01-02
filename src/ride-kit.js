// 車と飛行機で使う、材質と部品の作り方
import * as THREE from 'three';

export const HALF = Math.PI / 2, V = (...a) => new THREE.Vector3(...a), DARK = 0x24272d, M = (m, c, b) => ({ m, c, b }), team = (b = 0) => M('team', 0xffffff, b), dark = (b = 0) => M('armor', DARK, b), mid = (b = 0) => M('armor', 0x4d535b, b), steel = (b = 0) => M('steel', 0xaab0b6, b), black = (b = 0) => M('rubber', 0x17181c, b), seat = M('cloth', 0x3a3130, 0);
// 2点を結ぶ棒
export const bar = (F, a, b, r, o) => { const p = V(...a), d = V(...b).sub(p), l = d.length(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), g = new THREE.CylinderGeometry(r, r, l, F.n(10, 6)); g.applyMatrix4(new THREE.Matrix4().compose(p.addScaledVector(d, l / 2), q, V(1, 1, 1))); F.put(g, o); };
// 形をまとめて1つにする
export function join(L) { let n = 0; const P = [], C = [], U = [], I = []; for (const g of L) { P.push(...g.attributes.position.array); if (g.attributes.color) C.push(...g.attributes.color.array); U.push(...g.attributes.uv.array); for (const i of g.index.array) I.push(i + n); n += g.attributes.position.count; g.dispose(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (C.length) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g; }
// 明かり。c=[1,0,0] は後ろの赤、[0,0,1] は前の白
export const lamp = (L, g, x, y, z, c, rx = 0) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (rx) g.rotateX(rx); g.translate(x, y, z); L.push(g); };
// ステッカーの絵は1枚で、上が左向き、下が右向き。g にその一部を貼る
export const SH = 320, SW = 512, stick = (g, x, y, w, h) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (x + u.getX(i) * w) / SW, 1 - (y + (1 - u.getY(i)) * h) / SH); return g; };
