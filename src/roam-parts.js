// オープンワールドの形を積む道具。区画ごとに、色と材質の番号を頂点に持たせて1つの形にまとめる。
// 1区画は1回で描ける。遠くで見えない細かい物は fine に分け、離れたら描かない。
import * as THREE from 'three';
import { LAY, SIZE, LEAF } from './roam-tex.js';
import { rnd } from './textures.js';

const HALF_PI = Math.PI / 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), fr = v => v - Math.floor(v);
// 塗りの種類。[模様, ざらつき, 金属らしさ]
export const MAT = {
  plain: ['plain', 0.6, 0], dull: ['plain', 0.9, 0], paint: ['plain', 0.28, 0.35], metal: ['plain', 0.4, 0.85], dark: ['plain', 0.55, 0.3], gold: ['plain', 0.3, 0.95], lac: ['plain', 0.42, 0], cloth: ['plain', 0.95, 0], glow: ['plain', 1, 0],
  concrete: ['concrete', 0.9, 0], panel: ['panel', 0.55, 0.35], corr: ['corr', 0.55, 0.3], wood: ['wood', 0.8, 0], ishi: ['ishi', 0.9, 0], stone: ['stone', 0.85, 0], copper: ['copper', 0.6, 0.15], kawara: ['kawara', 0.55, 0.05], plaster: ['plaster', 0.95, 0], f0: ['f0', 0.8, 0], f1: ['f1', 0.7, 0.1], f2: ['f2', 0.5, 0.3],
  pave: ['pave', 0.85, 0], road: ['road', 0.92, 0], solar: ['solar', 0.16, 0.5], rock: ['rock', 0.95, 0], bark: ['bark', 0.95, 0], hull: ['hull', 0.55, 0.35], tread: ['tread', 0.5, 0.7], gravel: ['gravel', 0.95, 0], sand: ['sand', 0.95, 0], dirt: ['dirt', 0.95, 0], needle: ['needle', 0.95, 0], straw: ['straw', 0.95, 0],
};
const col = new THREE.Color(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(1, 1, 1), p3 = new THREE.Vector3(), n3 = new THREE.Matrix3();
// 色は平方根にして1バイトに収める。2 まで入る
const tone = v => clamp(Math.round(Math.sqrt(clamp(v, 0, 2) / 2) * 255), 0, 255);
export const ON = k => clamp(Math.round(k * 32), 1, 127), NIGHT = k => 128 + clamp(Math.round(k * 32), 1, 127); // 光る強さ。ON=いつも NIGHT=夜だけ

class Pot { constructor(x, z) { Object.assign(this, { x, z, n: 0, P: [], N: [], U: [], C: [], M: [], I: [] }); } }
export class Pile {
  // T=地面 half=広さ cell=区画の大きさ cover(x,y,z)=頭の上のふさがり 0〜1
  constructor(T, half, cell, cover) { Object.assign(this, { T, half, cell, cover, pots: new Map() }); this.base = new THREE.Matrix4(); this.ry = 0; this.k = 1; this.turn = 0; this.kind = 'solid'; this.seed = 0; }
  pot(kind, x, z) { const one = kind === 'sign' || kind === 'neon' || kind === 'air' || kind === 'far', i = one ? 0 : Math.floor((x + this.half) / this.cell), j = one ? 0 : Math.floor((z + this.half) / this.cell), id = `${kind},${i},${j}`; let p = this.pots.get(id); if (!p) this.pots.set(id, p = new Pot(one ? 0 : (i + 0.5) * this.cell - this.half, one ? 0 : (j + 0.5) * this.cell - this.half)); return p; }
  // 部品をまとめて置く台。ここから先の座標は、この台の上のものになる
  at(x = 0, y = 0, z = 0, ry = 0, k = 1) { this.base.compose(p3.set(x, y, z), q4.setFromEuler(e3.set(0, ry, 0)), v3.set(k, k, k)); this.ry = ry; this.k = k; this.turn = Math.abs(Math.sin(ry * 2)) > 0.01 ? 1 : 0; this.seed = fr(Math.sin(x * 12.9 + z * 78.2) * 437.5); this.ox = x; this.oz = z; return this; }
  // o: c=色 r=ざらつき m=金属 g=光 rx,ry,rz=回転 uv=模様の大きさ along=木目の向き dy=高さの基準をずらす fine=細かい物
  matrix(x, y, z, o) { m4.compose(p3.set(x, y, z), q4.setFromEuler(e3.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), s3.set(o.sx || 1, o.sy || 1, o.sz || 1)); return m4.premultiply(this.base); }
  skin(mat, o) { const [lay, r, m] = MAT[mat]; return [LAY[lay], clamp(Math.round((o.r ?? r) * 255), 0, 255), clamp(Math.round((o.m ?? m) * 255), 0, 255), o.g || (mat === 'glow' ? ON(1.6) : 0), SIZE[LAY[lay]] * (o.uv || 1)]; }
  push(p, x, y, z, nx, ny, nz, u, v, r, g, b, S) { // 頂点を1つ足す。足もとの高さと、頭の上のふさがりも入れておく
    const h = y - this.T.at(x, z), c = this.cover ? this.cover(x + nx * 0.35, y + ny * 0.2, z + nz * 0.35) : 0; p.P.push(x - p.x, y, z - p.z); p.N.push(Math.round(nx * 127), Math.round(ny * 127), Math.round(nz * 127), Math.round(c * 127)); p.U.push(u, v); p.C.push(tone(r), tone(g), tone(b), clamp(Math.round(h * 5), 0, 255)); p.M.push(S[0], S[1], S[2], S[3]); return p.n++;
  }
  // 箱。いちばんよく使うので、直に頂点を書く。skip に入れた面（x X y Y z Z。小文字が負の側）は作らない
  box(mat, w, h, d, x, y, z, o = {}) {
    const M = this.matrix(x, y, z, o).elements, S = this.skin(mat, o), wx = M[12], wz = M[14], p = this.pot(o.fine ? 'fine' : this.kind, wx, wz), loose = this.turn || o.rx || o.rz || o.ry && Math.abs(Math.sin(o.ry * 2)) > 0.01; col.set(o.c ?? 0xffffff); const k = o.k ?? 1, cr = col.r * k, cg = col.g * k, cb = col.b * k, big = Math.max(w, h, d), along = o.along || (mat === 'wood' ? (big === h ? 'y' : big === w ? 'x' : 'z') : 0), off = loose || o.own ? fr(this.seed + x * 0.37 + z * 0.53 + y * 0.19) * 7 : 0, sk = o.skip || '', T = o.tint;
    for (let f = 0; f < 6; f++) {
      const a = f >> 1, s = f & 1 ? 1 : -1; if (sk.includes('xXyYzZ'[f])) continue; const lx = a === 0 ? s : 0, ly = a === 1 ? s : 0, lz = a === 2 ? s : 0; let nx = M[0] * lx + M[4] * ly + M[8] * lz, ny = M[1] * lx + M[5] * ly + M[9] * lz, nz = M[2] * lx + M[6] * ly + M[10] * lz; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; const ids = [];
      const ax = Math.abs(nx), ay = Math.abs(ny), n = o.fit && a !== 1 ? [Math.max(1, Math.round((a ? w : d) * this.k / o.fit[0])), Math.max(1, Math.round(h * this.k / o.fit[1]))] : null;
      for (let c = 0; c < 4; c++) {
        const i = c === 1 || c === 2 ? 1 : -1, j = c > 1 ? 1 : -1, qx = (a === 0 ? s : a === 1 ? i : i * s) * w / 2, qy = (a === 1 ? s : j) * h / 2, qz = (a === 2 ? s : a === 1 ? -j * s : -i * s) * d / 2, X = M[0] * qx + M[4] * qy + M[8] * qz + wx, Y = M[1] * qx + M[5] * qy + M[9] * qz + M[13], Z = M[2] * qx + M[6] * qy + M[10] * qz + wz; let u, v;
        if (n) { u = (n[0] * (i + 1) / 2 + Math.floor(off * 6)) / 6; v = (n[1] * (j + 1) / 2 + Math.floor(off * 3)) / 4; } // 窓の列が途中で切れないように、まるごとの数に合わせる
        else if (loose) { const K = this.k; u = (a === 0 ? qz : qx) * K; v = (a === 1 ? qz : qy) * K; if (along === 'x' && a) [u, v] = [v, u]; else if (along === 'z' && !a) [u, v] = [v, u]; u = u / S[4] + off; v = v / S[4] + off; }
        else { const g = along === 'x' || along === 'z' ? (Math.abs(Math.sin(this.ry + (o.ry || 0))) > 0.7 ? (along === 'x' ? 'z' : 'x') : along) : 0; u = ay > 0.7 ? X : ax > 0.7 ? Z : X; v = ay > 0.7 ? Z : Y; if (g === 'x' && ax < 0.7) [u, v] = [v, u]; else if (g === 'z' && ax > 0.7) [u, v] = [v, u]; u = u / S[4] + off; v = v / S[4] + off; }
        const q = T ? T(X, Y, Z, nx, ny, nz) : 1, e = o.fade && j < 0 && a !== 1 ? o.fade : 1; ids.push(this.push(p, X, Y, Z, nx, ny, nz, u, v, cr * (q[0] ?? q) * e, cg * (q[1] ?? q) * e, cb * (q[2] ?? q) * e, S));
      }
      p.I.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
    }
    return this;
  }
  // 自由な形。模様は、三角形ごとの向きに合わせて世界の座標から貼る。own=形が持っている uv を使う
  geo(mat, g, x = 0, y = 0, z = 0, o = {}) {
    const M = this.matrix(x, y, z, o).clone(), S = this.skin(mat, o), p = this.pot(o.fine ? 'fine' : this.kind, M.elements[12], M.elements[14]), A = g.attributes, P = A.position, N = A.normal, U = A.uv, C = A.color, I = g.index, n = I ? I.count : P.count, T = o.tint; col.set(o.c ?? 0xffffff); const k = o.k ?? 1, cr = col.r * k, cg = col.g * k, cb = col.b * k, off = fr(this.seed + x * 0.37 + z * 0.53) * 7; n3.getNormalMatrix(M);
    const X = [], Q = []; for (let i = 0; i < P.count; i++) { v3.fromBufferAttribute(P, i).applyMatrix4(M); X.push(v3.x, v3.y, v3.z); v3.fromBufferAttribute(N, i).applyMatrix3(n3).normalize(); Q.push(v3.x, v3.y, v3.z); }
    const put = (i, u, v) => { const a = X[i * 3], b = X[i * 3 + 1], c = X[i * 3 + 2], d = Q[i * 3], e = Q[i * 3 + 1], f = Q[i * 3 + 2], q = T ? T(a, b, c, d, e, f) : 1; let r = cr * (q[0] ?? q), w = cg * (q[1] ?? q), h = cb * (q[2] ?? q); if (C) { r *= C.getX(i); w *= C.getY(i); h *= C.getZ(i); } return this.push(p, a, b, c, d, e, f, u, v, r, w, h, S); };
    if (o.own && U) { const at = p.n, ku = o.ku || 1, kv = o.kv || ku; for (let i = 0; i < P.count; i++) put(i, U.getX(i) * ku, U.getY(i) * kv); for (let i = 0; i < n; i++) p.I.push(at + (I ? I.getX(i) : i)); return this; }
    const memo = new Map(); for (let t = 0; t < n; t += 3) { // 同じ向きの三角形どうしは頂点を分け合う
      const a = I ? I.getX(t) : t, b = I ? I.getX(t + 1) : t + 1, c = I ? I.getX(t + 2) : t + 2, ax = Math.abs(Q[a * 3] + Q[b * 3] + Q[c * 3]), ay = Math.abs(Q[a * 3 + 1] + Q[b * 3 + 1] + Q[c * 3 + 1]), az = Math.abs(Q[a * 3 + 2] + Q[b * 3 + 2] + Q[c * 3 + 2]), w = ay > ax && ay > az ? 1 : ax > az ? 0 : 2;
      for (const i of [a, b, c]) { const id = i * 3 + w; let v = memo.get(id); if (v === undefined) memo.set(id, v = put(i, (w === 0 ? X[i * 3 + 2] : X[i * 3]) / S[4] + off, (w === 1 ? X[i * 3 + 2] : X[i * 3 + 1]) / S[4] + off)); p.I.push(v); }
    } return this;
  }
  cyl(mat, a, b, h, x, y, z, n = 10, o = {}) { return this.geo(mat, new THREE.CylinderGeometry(a, b, h, n, 1, !!o.open, 0, o.arc || 6.28319), x, y, z, o); }
  ball(mat, r, x, y, z, n = 10, o = {}) { return this.geo(mat, new THREE.SphereGeometry(r, n, Math.round(n * 0.7)), x, y, z, o); }
  tube(mat, pts, r, o = {}, seg = 4, n = 5) { return this.geo(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(q => new THREE.Vector3(...q))), pts.length * seg, r, n), 0, 0, 0, o); }
  // 断面を押し出した形。断面は [横, 高さ] の並びで、d は奥行き
  slab(mat, L, d, x, y, z, o = {}) { const s = new THREE.Shape(); L.forEach(([a, b], i) => i ? s.lineTo(a, b) : s.moveTo(a, b)); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: !!o.bevel, bevelSize: o.bevel, bevelThickness: o.bevel, bevelSegments: 2, steps: 1 }); g.translate(0, 0, -d / 2); return this.geo(mat, g, x, y, z, o); }
  // 光の線
  strip(w, h, d, x, y, z, c, k = 2.2, o = {}) { return this.box('glow', w, h, d, x, y, z, { c, g: o.night ? NIGHT(k) : ON(k), ...o }); }
  // 文字の板。正面は +z
  sign(s, w, h, x, y, z, o = {}) { // s=絵の場所 g=光る強さ（0なら、ふつうの板）
    const M = this.matrix(x, y, z, o).elements, p = this.pot(o.pot || (s.r ? 'sign' : 'neon'), 0, 0), S = [o.g ?? 0, o.neon ? 1 : 0, 0, 0]; col.set(o.c ?? 0xffffff); const k = o.k ?? 1;
    for (const e of o.both ? [1, -1] : [1]) { const at = p.n; for (let c = 0; c < 4; c++) { const i = c === 1 || c === 2 ? 1 : -1, j = c > 1 ? 1 : -1, qx = i * e * w / 2, qy = j * h / 2, t = (o.gap || 0) * e, u = i > 0 ? s.u1 : s.u0; this.push(p, M[0] * qx + M[4] * qy + M[8] * t + M[12], M[1] * qx + M[5] * qy + M[9] * t + M[13], M[2] * qx + M[6] * qy + M[10] * t + M[14], M[8] * e, M[9] * e, M[10] * e, u, j > 0 ? s.v1 : s.v0, col.r * k, col.g * k, col.b * k, S); } p.I.push(at, at + 1, at + 2, at, at + 2, at + 3); } return this;
  }
  // 葉の板。法線は茂みの中心から外へ向ける
  card(kind, x, y, z, w, h, e, c, k, nx, ny, nz) {
    const [i0, j0] = LEAF[kind], m = 0.006, p = this.pot(this.leafy || 'leaf', this.ox + 0.01, this.oz + 0.01), B = this.base; m4.makeRotationFromEuler(e); const R = m4.elements, at = p.n; col.set(c);
    for (let q = 0; q < 4; q++) { const i = q === 1 || q === 2 ? 1 : -1, j = q > 1 ? 1 : -1; v3.set(x + (R[0] * i * w + R[4] * j * h) / 2, y + (R[1] * i * w + R[5] * j * h) / 2, z + (R[2] * i * w + R[6] * j * h) / 2).applyMatrix4(B); this.push(p, v3.x, v3.y, v3.z, nx, ny, nz, (i0 + (i > 0 ? 1 - m * 4 : m * 4)) / 4, (j0 + (j > 0 ? 1 - m * 2 : m * 2)) / 2, col.r * k, col.g * k, col.b * k, [0, 200, 0, 0]); } p.I.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  // 葉のかたまり。下と内側ほど暗い
  clump(kind, x, y, z, rx, ry, rz, count, size, colors, { flat = 1.2, up = 0.25 } = {}) {
    for (let i = 0; i < count; i++) { let a = rnd(-1, 1), b = rnd(-1, 1), c = rnd(-1, 1), l = Math.hypot(a, b, c) || 1; a /= l; b /= l; c /= l; const r = Math.cbrt(rnd(0.16, 1)), s = size * rnd(0.75, 1.25), k = (0.56 + 0.44 * r) * (0.8 + 0.24 * b * r), Y = b + up; l = Math.hypot(a, Y, c) || 1; this.card(kind, x + a * r * rx, y + b * r * ry, z + c * r * rz, s, s, LE.set(rnd(-flat, flat), rnd(0, 6.283), rnd(-flat, flat) * 0.6), colors[Math.floor(rnd(0, colors.length))], k, a / l, Y / l, c / l); }
  }
  // 区画ごとの形にする。mats=種類ごとの材質
  build(f) { const out = []; for (const [id, p] of this.pots) { if (!p.I.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.P), 3)); const nn = new THREE.BufferAttribute(new Int8Array(p.N), 4, true); g.setAttribute('normal', nn); g.setAttribute('normal4', nn); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.U), 2)); g.setAttribute('tone', new THREE.BufferAttribute(new Uint8Array(p.C), 4, true)); g.setAttribute('skin', new THREE.BufferAttribute(new Uint8Array(p.M), 4)); g.setIndex(new THREE.BufferAttribute(p.n > 65535 ? new Uint32Array(p.I) : new Uint16Array(p.I), 1)); g.computeBoundingSphere(); out.push(f(id.split(',')[0], g, p)); } this.pots.clear(); return out; }
}
const LE = new THREE.Euler();

// f(u,v) = [x, y, z] の面
export function sheet(nu, nv, f, flip) { const P = [], U = [], I = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = f(i / nu, j / nv); P.push(q[0], q[1], q[2]); U.push(q[3] ?? i / nu, q[4] ?? j / nv); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; if (flip) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g; }
// 切妻の屋根。棟は x の向き。w=幅 d=奥行き h=高さ over=けらば。[上の面, 下の面, 縁]
export function gable(w, d, h, th = 0.16, sag = 0.1) { const Z = d / 2, L = Math.hypot(Z, h), y = a => h * (1 - a) - sag * h * 4 * a * (1 - a), top = [], under = [], rim = []; for (const s of [1, -1]) { top.push(sheet(1, 3, (u, a) => [(u - 0.5) * w, y(a), s * a * Z, (u - 0.5) * w / 2, a * L / 2], s < 0)); under.push(sheet(1, 2, (u, a) => [(u - 0.5) * w, y(a) - th, s * a * Z], s > 0)); rim.push(sheet(1, 1, (u, v) => [(u - 0.5) * w, y(1) - v * th, s * Z], s < 0)); for (const e of [1, -1]) rim.push(sheet(3, 1, (u, v) => [e * w / 2, y(u) - v * th * 1.6, s * u * Z], s * e > 0)); } return { top, under, rim }; }
// 面を裏返す。傘の内側、噴き出し口の中など
export const inside = g => { const I = g.index, N = g.attributes.normal; for (let i = 0; i < I.count; i += 3) { const a = I.getX(i); I.setX(i, I.getX(i + 2)); I.setX(i + 2, a); } for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); return g; };
export const QUARTER = HALF_PI;
