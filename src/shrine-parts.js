// 神社の形の部品。反りのある屋根と笠木、しめ縄、木の葉の茂み、猫の像
import * as THREE from 'three';
import { rnd } from './textures.js';
import { LEAF, CELL } from './shrine-tex.js';

// f(u,v) = [x, y, z, 画像の横, 画像の縦] の面。u と v は 0〜1
export function sheet(nu, nv, f, flip) {
  const P = [], U = [], I = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = f(i / nu, j / nv); P.push(q[0], q[1], q[2]); U.push(q[3] ?? i / nu, q[4] ?? j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; if (flip) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}

// 入母屋の屋根。棟は x の向き。w=幅 d=奥行き h=高さ g=妻の位置 lift=軒の隅の反り。0 の高さが軒先
export function roof(w, d, h, { g = w * 0.3, lift = 0.5, th = 0.2, n = 7, m = 8 } = {}) {
  const X = w / 2, Z = d / 2, a0 = 1 - (X - g) / Z, slope = Math.hypot(Z, h), p = a => h * (0.42 * (1 - a) + 0.58 * (1 - a) ** 2), up = (x, z) => lift * Math.abs(x / X) ** 3 * Math.abs(z / Z) ** 3, wide = a => a <= a0 ? g : g + (a - a0) / (1 - a0) * (X - g);
  const top = [], under = [], band = [], gable = [];
  for (const s of [1, -1]) {
    const face = y => (u, a) => { const q = wide(a), x = (u * 2 - 1) * q, z = s * a * Z; return [x, p(a) + up(x, z) + y, z, x / 2, a * slope / 2]; }, side = y => (u, b) => { const a = a0 + b * (1 - a0), x = s * wide(a), z = (u * 2 - 1) * a * Z; return [x, p(a) + up(x, z) + y, z, z / 2, a * slope / 2]; };
    top.push(sheet(m, n, face(0), s < 0), sheet(m, 3, side(0), s > 0)); const mm = Math.ceil(m / 2); under.push(sheet(mm, Math.ceil(n / 2), face(-th), s > 0), sheet(mm, 2, side(-th), s < 0));
    band.push(sheet(m, 1, (u, v) => { const x = (u * 2 - 1) * X; return [x, up(x, Z) - v * th, s * Z]; }, s < 0), sheet(m, 1, (u, v) => { const z = (u * 2 - 1) * Z; return [s * X, up(X, z) - v * th, z]; }, s > 0));
    for (const e of [1, -1]) band.push(sheet(n, 1, (u, v) => [s * g, p(u * a0) - v * th * 1.7, e * u * a0 * Z], s * e > 0)); // 破風
    gable.push(sheet(n * 2, 1, (u, v) => { const a = Math.abs(u * 2 - 1) * a0; return [s * (g - 0.3), p(a0) + (1 - v) * (p(a) - p(a0)) - 0.05, (u * 2 - 1) * a0 * Z]; }, s > 0));
  }
  return { top, under, band, gable };
}

// 岩。球をいくつもの平らな面で切り落とし、角ばった塊にする
export function boulder(a, b, c, q = 4, lo = 0.66) {
  const g = new THREE.IcosahedronGeometry(1, q), p = g.attributes.position, v = new THREE.Vector3(), cut = Array.from({ length: 13 }, (_, i) => [new THREE.Vector3(rnd(-1, 1), i < 2 ? rnd(0.7, 1) : rnd(-0.35, 0.85), rnd(-1, 1)).normalize(), rnd(lo, Math.max(0.9, lo + 0.08))]), memo = {};
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const r = memo[`${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`] ??= cut.reduce((m, [n, d]) => { const k = v.dot(n); return k > 0.1 ? Math.min(m, d / k) : m; }, 1) * rnd(0.975, 1.025); p.setXYZ(i, v.x * r * a, Math.max(-0.1, (v.y * r + 0.55) / 1.4 * b * 2), v.z * r * c); }
  g.computeVertexNormals(); return g;
}

// 提灯の胴。前と後ろの半分ずつに、同じ絵 s を貼る
export const lantern = (r, h, s, nu = 5, nv = 6) => [0, Math.PI].map(t => sheet(nu, nv, (u, v) => { const a = (u - 0.5) * Math.PI + t, b = v * 2 - 1, R = r * (0.56 + 0.44 * Math.sqrt(1 - b ** 4)); return [Math.sin(a) * R, -b * h, Math.cos(a) * R, s.u0 + (s.u1 - s.u0) * u, s.v1 + (s.v0 - s.v1) * v]; }));
// 柱の丸みに沿って貼る文字
export const wrap = (r, h, s, arc) => sheet(4, 1, (u, v) => { const a = (u - 0.5) * arc; return [Math.sin(a) * r, (0.5 - v) * h, Math.cos(a) * r, s.u0 + (s.u1 - s.u0) * u, s.v1 + (s.v0 - s.v1) * v]; });

// 両端が反り上がる横木（笠木、そり橋の手すり）
export function beam(L, h, d, rise, n = 10, slant = 0.05) {
  const g = new THREE.BoxGeometry(L, h, d, n, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), k = Math.abs(2 * x / L); p.setXY(i, x * (1 + (y > 0 ? slant : 0) * k), y + rise * k ** 2.6); } g.computeVertexNormals(); return g;
}

// 岩の胴まわり。高さ y のあたりで、向き t ごとにいちばん外へ出ている所までの距離
export function girth(g, y, n = 24) {
  const p = g.attributes.position, R = new Array(n).fill(0); for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - y) < 0.3) { const k = (Math.atan2(p.getZ(i), p.getX(i)) / 6.2832 * n + n) % n, r = Math.hypot(p.getX(i), p.getZ(i)); for (const q of [Math.floor(k), Math.ceil(k) % n]) R[q] = Math.max(R[q], r); }
  return t => { const k = ((t / 6.2832 * n) % n + n) % n, i = Math.floor(k), f = k - i; return R[i] * (1 - f) + R[(i + 1) % n] * f; };
}

// しめ縄。短い筒をつなぎ、1つずつに縄の絵 s を貼る。at(u)=[x, y, z, 太さ]、up=縄と直角の向き
function rope(at, n, s, up, m = 7) {
  const P = [], N = [], U = [], a = new THREE.Vector3(), b = new THREE.Vector3(), t = new THREE.Vector3(), rings = [];
  for (let i = 0; i <= n; i++) { const u = i / n, q = at(u); t.fromArray(at(u + 0.002)).sub(a.fromArray(at(u - 0.002))).normalize(); a.crossVectors(up, t).normalize(); b.crossVectors(t, a); rings.push(Array.from({ length: m + 1 }, (_, j) => { const f = j / m * 6.2832, c = Math.cos(f), d = Math.sin(f), v = [a.x * c + b.x * d, a.y * c + b.y * d, a.z * c + b.z * d]; return [v, v.map((w, k) => q[k] + w * q[3])]; })); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) for (const [k, l] of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]]) { const [v, p] = rings[i + k][j + l]; P.push(...p); N.push(...v); U.push(s.u0 + (s.u1 - s.u0) * k, s.v0 + (s.v1 - s.v0) * (j + l) / m); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g;
}
// ring=岩に巻く（R は向きごとの半径）、sag=張り渡す（真ん中が太く、たわむ）
export const ring = (R, r, s) => rope(u => { const t = u * 6.2832, q = R(t); return [Math.cos(t) * q, 0, Math.sin(t) * q, r]; }, 22, s, new THREE.Vector3(0, 1, 0));
export const sag = (L, r, drop, s) => rope(u => { const w = u * 2 - 1; return [w * L / 2, -drop * (1 - w * w), 0, r * (0.4 + 0.6 * (1 - w * w))]; }, Math.round(L / r / 2.6), s, new THREE.Vector3(0, 0, 1));

// 葉の茂み。1枚の絵を貼った板をたくさん重ねる。法線を茂みの中心から外へ向け、丸い陰影に見せる
export class Leaves {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  // nx が null なら、中心の軸から外を向く法線にする（杉のような円すいの木）
  card(kind, x, y, z, w, h, e, color, k, nx, ny, nz) {
    const [u0, v0] = LEAF[kind], a = new THREE.Vector3(w / 2, 0, 0).applyEuler(e), b = new THREE.Vector3(0, h / 2, 0).applyEuler(e), c = new THREE.Color(color), m = 0.006;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { this.p.push(x + a.x * i + b.x * j, y + a.y * i + b.y * j, z + a.z * i + b.z * j); if (nx === null) { const X = a.x * i, Z = a.z * i, l = Math.hypot(X, Z) || 1; this.n.push(X / l * 0.92, 0.4, Z / l * 0.92); } else this.n.push(nx, ny, nz); this.u.push(u0 + (i > 0 ? CELL[0] - m : m), v0 + (j > 0 ? CELL[1] - m : m)); this.c.push(c.r * k, c.g * k, c.b * k); }
  }
  // 楕円のかたまり。下と内側ほど暗い
  clump(kind, x, y, z, rx, ry, rz, count, size, colors, { flat = 1.2, up = 0.25 } = {}) {
    const e = new THREE.Euler(), v = new THREE.Vector3();
    for (let i = 0; i < count; i++) { v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(); const r = Math.cbrt(rnd(0.16, 1)), s = size * rnd(0.75, 1.25); e.set(rnd(-flat, flat), rnd(0, 6.283), rnd(-flat, flat) * 0.6); const k = (0.56 + 0.44 * r) * (0.8 + 0.24 * v.y * r); const X = v.x, Y = v.y + up; const l = Math.hypot(X, Y, v.z) || 1; this.card(kind, x + v.x * r * rx, y + v.y * r * ry, z + v.z * r * rz, s, s, e, colors[Math.floor(rnd(0, colors.length))], k, X / l, Y / l, v.z / l); }
  }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g; }
}

// おすわりした猫の像。台の上面が 0、正面は +z。[形, x, y, z, 回転] の並び
export function cat(k = 1) {
  const ball = (a, b, c, n = 10) => { const g = new THREE.SphereGeometry(1, n, Math.round(n * 0.7)); g.scale(a * k, b * k, c * k); return g; }, cyl = (a, b, h, n = 7) => new THREE.CylinderGeometry(a * k, b * k, h * k, n), o = [], at = (g, x, y, z, r = {}) => o.push([g, x * k, y * k, z * k, r]);
  at(ball(0.33, 0.33, 0.37), 0, 0.3, -0.16); at(ball(0.235, 0.4, 0.25), 0, 0.52, 0.02, { rx: 0.16 }); at(ball(0.31, 0.265, 0.27, 13), 0, 1.02, 0.1); at(ball(0.13, 0.085, 0.1), 0, 0.95, 0.33);
  for (const s of [-1, 1]) { at(cyl(0.075, 0.09, 0.56), s * 0.13, 0.28, 0.22); at(ball(0.1, 0.065, 0.13), s * 0.13, 0.06, 0.28); at(ball(0.15, 0.1, 0.26), s * 0.26, 0.1, 0.02); at(new THREE.ConeGeometry(0.115 * k, 0.24 * k, 4), s * 0.19, 1.29, 0.08, { rz: -s * 0.24, ry: 0.5 * s }); }
  at(new THREE.TorusGeometry(0.3 * k, 0.065 * k, 5, 10, 3.4), 0.02, 0.1, -0.24, { rx: Math.PI / 2, rz: 0.4 }); return o;
}
