// キャラクターの形。体の断面を積み重ねた筒と、それに沿わせた装甲板をコードで作り、1体を1つの形にまとめる。
// 向きは -Z が正面、+X が右。基本姿勢は腕を真下に下ろした直立。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const B = { hips: 0, chest: 1, head: 2, armL: 3, foreL: 4, handL: 5, armR: 6, foreR: 7, handR: 8, legL: 9, shinL: 10, ankleL: 11, legR: 12, shinR: 13, ankleR: 14, padL: 15, padR: 16 };
const MIRROR = { 6: 3, 7: 4, 8: 5, 12: 9, 13: 10, 14: 11, 16: 15 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const V = (...a) => new THREE.Vector3(...a), D2R = Math.PI / 180;

// 材質。[粗さ, 金属らしさ, 発光, チーム色の割合]
const MAT = { rubber: [0.78, 0.05, 0, 0], armor: [0.46, 0.3, 0, 0], gloss: [0.3, 0.12, 0, 0], steel: [0.32, 0.9, 0, 0], cloth: [0.95, 0, 0, 0], team: [0.5, 0.15, 0, 1], teamCloth: [0.92, 0, 0.1, 1], visor: [0.1, 0.85, 0, 0], glow: [0.5, 0, 1, 1] };

// 断面の列 [y, 中心x, 中心z, 横半径, 前半径, 後半径, 角ばり] から、なめらかな筒を作る
export function profile(rings) {
  const R = rings.slice().sort((a, b) => a[0] - b[0]).map(r => [...r, ...(r.length < 7 ? [2] : [])]), N = R.length, out = [0, 0, 0, 0, 0, 0, 0];
  const at = y => {
    y = clamp(y, R[0][0], R[N - 1][0]); let i = 0; while (i < N - 2 && y > R[i + 1][0]) i++;
    const a = R[i], b = R[i + 1], h = b[0] - a[0], t = (y - a[0]) / h, p = R[Math.max(0, i - 1)], q = R[Math.min(N - 1, i + 2)], t2 = t * t, t3 = t2 * t;
    for (let k = 1; k < 7; k++) { const sl = (b[k] - a[k]) / h, lim = m => sl === 0 ? 0 : sl * clamp(m / sl, 0, 3), m0 = i ? lim((b[k] - p[k]) / (b[0] - p[0])) : sl, m1 = i < N - 2 ? lim((q[k] - a[k]) / (q[0] - a[0])) : sl; out[k] = a[k] * (2 * t3 - 3 * t2 + 1) + m0 * h * (t3 - 2 * t2 + t) + b[k] * (3 * t2 - 2 * t3) + m1 * h * (t3 - t2); }
    out[0] = y; return out;
  };
  const P = (y, th, off = 0) => { const r = at(y), s = Math.sin(th), c = Math.cos(th), rz = c > 0 ? r[4] : r[5], e = 2 / r[6], f = v => Math.sign(v) * Math.abs(v) ** e; const nx = s / Math.max(r[3], 0.01), nz = -c / Math.max(rz, 0.01), l = Math.hypot(nx, nz) || 1; return [r[1] + r[3] * f(s) + nx / l * off, y, r[2] - rz * f(c) + nz / l * off]; };
  P.y0 = R[0][0]; P.y1 = R[N - 1][0]; return P;
}

export class Forge {
  constructor(d) { this.d = d; this.parts = []; this.sym = false; this.T = null; }
  n(hi, min = 3) { return Math.max(min, Math.round(hi * (this.d ? 1 : 0.56))); }
  // f(u,v) の格子。閉じた筒は継ぎ目の法線をそろえる
  grid(nu, nv, f, o, closed = false, flip = false) {
    const pos = new Float32Array((nu + 1) * (nv + 1) * 3), idx = []; let k = 0;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = f(i / nu, j / nv); pos[k++] = p[0]; pos[k++] = p[1]; pos[k++] = p[2]; }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; flip ? idx.push(a, b, c, b, d, c) : idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    if (closed) { const n = g.attributes.normal, a = V(), b = V(); for (let j = 0; j <= nv; j++) { const i = j * (nu + 1), e = i + nu; a.fromBufferAttribute(n, i).add(b.fromBufferAttribute(n, e)).normalize(); n.setXYZ(i, a.x, a.y, a.z); n.setXYZ(e, a.x, a.y, a.z); } }
    this.put(g, o);
  }
  // m=材質 c=色 b=骨の番号、または w(点)→[[骨,重み],…]
  put(g, o) {
    if (this.T) g.applyMatrix4(this.T); if (!g.index) { const n = g.attributes.position.count, a = new Uint32Array(n); for (let i = 0; i < n; i++) a[i] = i; g.setIndex(new THREE.BufferAttribute(a, 1)); }
    this.parts.push({ g, o }); if (this.sym) { const h = g.clone(), p = h.attributes.position, n = h.attributes.normal, ix = h.index.array; for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); } for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } this.parts.push({ g: h, o, mir: true }); }
  }
  both(f) { this.sym = true; f(); this.sym = false; }
  // 体の面に沿った丸ごとの筒
  tube(P, o, nu = 20, nv = 16, y0 = P.y0, y1 = P.y1) { this.grid(this.n(nu, 8), this.n(nv, 4), (u, v) => P(lerp(y0, y1, v), u * Math.PI * 2, o.off || 0), o, true); }
  // 装甲板。a=中心の角度(度) w=半幅(度) は下から上への並び。lo,hi で上下の縁を曲げる。縁は面取りして少し明るくする
  plate(P, { y, a = 0, w, off = 0.008, t = 0.014, bev = 0.008, lo, hi, crown = 0, nu = 10, nv = 8 }, o) {
    a = [].concat(a); w = [].concat(w); const pick = (A, v) => { const k = v * (A.length - 1), i = Math.min(A.length - 2, Math.floor(k)); return A.length < 2 ? A[0] : lerp(A[i], A[i + 1], smooth(0, 1, k - i) * 0.5 + (k - i) * 0.5); };
    const f = (u, v, h) => { const x = u * 2 - 1, y0 = y[0] + (lo ? lo(x) : 0), y1 = y[1] + (hi ? hi(x) : 0); return P(lerp(y0, y1, v), (pick(a, v) + x * pick(w, v)) * D2R, off + h); };
    const p = (q, r) => Math.hypot(q[0] - r[0], q[1] - r[1], q[2] - r[2]), eu = clamp(bev / Math.max(0.02, p(f(0, 0.5, 0), f(0.5, 0.5, 0)) + p(f(0.5, 0.5, 0), f(1, 0.5, 0))), 0.01, 0.3), ev = clamp(bev / Math.max(0.02, p(f(0.5, 0, 0), f(0.5, 1, 0))), 0.01, 0.3);
    const top = (u, v) => t + crown * (1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 2);
    nu = this.n(nu, 2); nv = this.n(nv, 2); this.grid(nu, nv, (u, v) => { u = lerp(eu, 1 - eu, u); v = lerp(ev, 1 - ev, v); return f(u, v, top(u, v)); }, o);
    const L = 2 * (nu + nv), edge = (s, i) => { const k = s * L; let u, v; if (k <= nu) { u = k / nu; v = 0; } else if (k <= nu + nv) { u = 1; v = (k - nu) / nv; } else if (k <= 2 * nu + nv) { u = 1 - (k - nu - nv) / nu; v = 1; } else { u = 0; v = 1 - (k - 2 * nu - nv) / nv; } return i ? [lerp(eu, 1 - eu, u), lerp(ev, 1 - ev, v)] : [u, v]; };
    this.grid(L, 1, (s, k) => { const [u, v] = edge(s, k > 0.5); return f(u, v, k > 0.5 ? top(u, v) : t * 0.45); }, { ...o, edge: 1 }); this.grid(L, 1, (s, k) => { const [u, v] = edge(s, 0); return f(u, v, k > 0.5 ? t * 0.45 : -Math.min(off, 0.02) - 0.002); }, { ...o, dark: 0.7 });
  }
  // 一周する帯。厚みのある輪
  band(P, y0, y1, off, t, o, nu = 30) { const c = Math.min(0.004, t / 2), V4 = [[y0, 0], [y0, t - c], [y0 + c, t], [y1 - c, t], [y1, t - c], [y1, 0]]; for (let i = 0; i < 5; i++) this.grid(this.n(nu, 10), 1, (u, v) => { const q = V4[v > 0.5 ? i + 1 : i]; return P(q[0], u * Math.PI * 2, off + q[1]); }, i === 1 || i === 3 ? { ...o, edge: 1 } : o, true); }
  // 薄い布。表裏の2枚。y は上から下
  sheet(f, nu, nv, o, back) { nu = this.n(nu, 3); nv = this.n(nv, 4); this.grid(nu, nv, (u, v) => f(u, v, 0.006), o, false, true); this.grid(nu, nv, (u, v) => f(u, v, -0.006), { ...o, ...back }); const e = (i, a) => (s, k) => i ? f(a, s, k > 0.5 ? 0.006 : -0.006) : f(s, a, k > 0.5 ? 0.006 : -0.006); this.grid(nu, 1, e(0, 1), o, false, true); this.grid(nv, 1, e(1, 0), o, false, true); this.grid(nv, 1, e(1, 1), o); }
  at(g, x, y, z, o, rx = 0, ry = 0, rz = 0) { g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1))); this.put(g, o); }
  box(w, h, d, x, y, z, o, rx, ry, rz, r = 0.008) { this.at(new RoundedBoxGeometry(w, h, d, this.d ? 2 : 1, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), x, y, z, o, rx, ry, rz); }
  cyl(a, b, h, x, y, z, o, rx, ry, rz, s = 18) { this.at(new THREE.CylinderGeometry(a, b, h, this.n(s, 8)), x, y, z, o, rx, ry, rz); }
  cap(r, h, x, y, z, o, rx, ry, rz) { this.at(new THREE.CapsuleGeometry(r, h, this.d ? 3 : 2, this.d ? 8 : 6), x, y, z, o, rx, ry, rz); }
  ball(r, x, y, z, o, s = 18) { this.at(new THREE.SphereGeometry(r, this.n(s, 8), this.n(s * 0.7, 6)), x, y, z, o); }
  ring(r, t, x, y, z, o, rx, ry, rz, arc = Math.PI * 2) { this.at(new THREE.TorusGeometry(r, t, this.d ? 8 : 5, this.n(28, 12), arc), x, y, z, o, rx, ry, rz); }

  build(bones, cell) {
    let nv = 0, ni = 0; for (const { g } of this.parts) { nv += g.attributes.position.count; ni += g.index.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), mat = new Float32Array(nv * 4), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), idx = new Uint32Array(ni), grp = new Uint8Array(nv), c = new THREE.Color(), p = V(); let v = 0, k = 0;
    for (const { g, o, mir } of this.parts) {
      const P = g.attributes.position, N = g.attributes.normal, M = MAT[o.m], bi = b => mir ? MIRROR[b] ?? (bones[b].mir ?? b) : b;
      for (let i = 0; i < g.index.count; i++) idx[k++] = g.index.getX(i) + v;
      for (let i = 0; i < P.count; i++, v++) {
        p.fromBufferAttribute(P, i); pos[v * 3] = p.x; pos[v * 3 + 1] = p.y; pos[v * 3 + 2] = p.z; nor[v * 3] = N.getX(i); nor[v * 3 + 1] = N.getY(i); nor[v * 3 + 2] = N.getZ(i); if (mir) p.x = -p.x;
        c.set(o.c ?? 0xffffff); if (o.stripe && o.stripe(p)) c.set(o.c2); if (o.edge) c.lerp(EDGE, 0.1).multiplyScalar(1.2); if (o.dark) c.multiplyScalar(o.dark); col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b; mat[v * 4] = M[0]; mat[v * 4 + 1] = M[1]; mat[v * 4 + 2] = M[2]; mat[v * 4 + 3] = M[3];
        const W = (o.w ? o.w(p) : [[o.b, 1]]).filter(q => q[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4), s = W.reduce((a, q) => a + q[1], 0); W.forEach((q, j) => { si[v * 4 + j] = bi(q[0]); sw[v * 4 + j] = q[1] / s; });
        grp[v] = [3, 4, 5, 6, 7, 8].includes(si[v * 4]) ? 1 : 0;
      }
    }
    shade(pos, nor, col, mat, grp, idx, cell);
    const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['aMat', mat, 4], ['skinIndex', si, 4], ['skinWeight', sw, 4]]) g.setAttribute(n, new THREE.BufferAttribute(a, s)); g.setIndex(new THREE.BufferAttribute(nv < 65536 ? new Uint16Array(idx) : idx, 1)); g.computeBoundingSphere(); return g;
  }
}
const EDGE = new THREE.Color(0xcfd3d8);

// 部品の重なった奥を暗くする。3.2cm のます目に形を写し、面の外側がどれだけふさがれているかを数える
function shade(pos, nor, col, mat, grp, idx, C = 0.032) {
  const O = C * 37.5, S = 76, H = 66, occ = [new Uint8Array(S * S * H), new Uint8Array(S * S * H)], at = (x, y, z) => { const i = Math.floor((x + O) / C), j = Math.floor((y + 0.06) / C), k = Math.floor((z + O) / C); return i < 0 || j < 0 || k < 0 || i >= S || k >= S || j >= H ? -1 : (j * S + k) * S + i; };
  const TU = [0.33, 0, 1, 0, 0.5, 0, 0.5], TV = [0.33, 0, 0, 1, 0, 0.5, 0.5];
  for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, g = occ[grp[idx[t]]]; if (mat[idx[t] * 4 + 2] > 0.5) continue; for (let e = 0; e < 7; e++) { const u = TU[e], v = TV[e], w = 1 - u - v, q = at(pos[a] * w + pos[b] * u + pos[c] * v, pos[a + 1] * w + pos[b + 1] * u + pos[c + 1] * v, pos[a + 2] * w + pos[b + 2] * u + pos[c + 2] * v); if (q >= 0) g[q] = 1; } }
  // 26方向と、それぞれ3つの距離。起動の時間に響くので、平らな配列にして回す
  const D = [], F = []; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) if (x || y || z) { const l = Math.hypot(x, y, z); D.push(x / l, y / l, z / l); for (const s of [1.9, 3, 4.6]) F.push(x / l * C * s, y / l * C * s, z / l * C * s); }
  const dirs = new Float64Array(D), far = new Float64Array(F), G = [1, 0.75, 0.45];
  for (let i = 0; i < grp.length; i++) {
    if (mat[i * 4 + 2] > 0.5) continue; const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], a = nor[i * 3], b = nor[i * 3 + 1], c = nor[i * 3 + 2], g = occ[grp[i]]; let sum = 0, n = 0;
    for (let d = 0; d < 78; d += 3) { const k = dirs[d] * a + dirs[d + 1] * b + dirs[d + 2] * c; if (k < 0.35) continue; n += k; for (let e = 0, f = d * 3; e < 3; e++, f += 3) { const q = at(x + far[f], y + far[f + 1], z + far[f + 2]); if (q >= 0 && g[q]) { sum += k * G[e]; break; } } }
    const ao = 1 - 0.78 * (n ? sum / n : 0); for (let k = 0; k < 3; k++) col[i * 3 + k] *= ao * ao * 0.35 + ao * 0.65;
  }
}

// クラスごとの体格。sh=肩幅 bulk=胴の太さ limb=手足の太さ
const BODY = { tank: { sh: 0.235, bulk: 1.24, limb: 1.22, hip: 0.118 }, assassin: { sh: 0.178, bulk: 0.9, limb: 0.88, hip: 0.09 }, support: { sh: 0.198, bulk: 1.04, limb: 1, hip: 0.1 }, esper: { sh: 0.185, bulk: 0.94, limb: 0.92, hip: 0.092 } };
const KNEE = 0.49, ELBOW = 1.11, WRIST = 0.84, SHO = 1.4, HIPY = 0.9;

export function buildSuit(cls, detail = 1) {
  const F = new Forge(detail), K = BODY[cls], sh = K.sh, k = K.bulk, l = K.limb, hx = K.hip;
  const bones = [[-1, 0, 0.94, 0], [0, 0, 1.04, 0], [1, 0, 1.49, 0.005], [1, -sh, SHO, 0], [3, -sh, ELBOW, 0], [4, -sh, WRIST, 0], [1, sh, SHO, 0], [6, sh, ELBOW, 0], [7, sh, WRIST, 0], [0, -hx, HIPY, 0], [9, -hx, KNEE, 0], [10, -hx, 0.09, 0], [0, hx, HIPY, 0], [12, hx, KNEE, 0], [13, hx, 0.09, 0], [1, -sh, SHO, 0], [1, sh, SHO, 0]].map(([parent, ...at]) => ({ parent, at }));
  let faceH = null; const faceAt = { tank: { y: 1.615, s: 0.225, off: 0.032 }, assassin: { y: 1.61, s: 0.2, off: 0.018 }, support: { y: 1.62, s: 0.235, off: 0.02 }, esper: { y: 1.61, s: 0.215, off: 0.022 } }[cls];
  const cloth = []; // 揺れる布。根元から先へ並んだ骨の組
  const chain = (parent, pts, o) => { const ids = pts.map((p, i) => bones.push({ parent: i ? bones.length - 1 : parent, at: p }) - 1); cloth.push({ ids, ...o }); return ids; };
  // 体の断面
  const torso = profile([[0.84, 0, 0, 0.11 * k, 0.085 * k, 0.1 * k], [0.93, 0, 0, 0.165 * k, 0.11 * k, 0.13 * k, 2.2], [1.02, 0, 0, 0.15 * k, 0.1 * k, 0.105 * k, 2.2], [1.1, 0, 0, 0.138 * k, 0.098 * k, 0.096 * k, 2.2], [1.22, 0, 0, 0.16 * k, 0.118 * k, 0.118 * k, 2.3], [1.33, 0, 0, 0.18 * k, 0.126 * k, 0.13 * k, 2.4], [1.42, 0, 0, 0.158 * k, 0.095 * k, 0.118 * k, 2.3], [1.47, 0, 0.005, 0.085, 0.066, 0.08], [1.5, 0, 0.005, 0.062, 0.06, 0.066], [1.58, 0, 0.002, 0.058, 0.058, 0.064]]);
  const leg = profile([[0.96, hx, 0, 0.07 * l, 0.085 * l, 0.085 * l], [0.9, hx, 0, 0.088 * l, 0.095 * l, 0.1 * l], [0.78, hx, 0, 0.086 * l, 0.092 * l, 0.092 * l], [0.64, hx, 0, 0.07 * l, 0.076 * l, 0.072 * l], [0.53, hx, 0, 0.056 * l, 0.06 * l, 0.056 * l], [0.47, hx, 0, 0.055 * l, 0.06 * l, 0.054 * l], [0.37, hx, 0.008, 0.06 * l, 0.054 * l, 0.07 * l], [0.25, hx, 0.008, 0.05 * l, 0.046 * l, 0.056 * l], [0.13, hx, 0.008, 0.038 * l, 0.04 * l, 0.04 * l], [0.07, hx, 0.008, 0.038 * l, 0.04 * l, 0.04 * l]]);
  const arm = profile([[1.465, sh, 0, 0.022 * l, 0.024 * l, 0.024 * l], [1.445, sh, 0, 0.05 * l, 0.052 * l, 0.052 * l], [1.4, sh, 0, 0.061 * l, 0.064 * l, 0.064 * l], [1.28, sh, 0, 0.05 * l, 0.056 * l, 0.054 * l], [1.16, sh, 0, 0.041 * l, 0.044 * l, 0.043 * l], [1.09, sh, 0, 0.041 * l, 0.042 * l, 0.043 * l], [1.02, sh, 0, 0.043 * l, 0.044 * l, 0.044 * l], [0.9, sh, 0, 0.031 * l, 0.033 * l, 0.033 * l], [0.83, sh, 0, 0.027 * l, 0.03 * l, 0.03 * l]]);
  // 骨への重み。腰、首、ひじ、ひざは2つの骨でなめらかに曲げる
  const wt = p => { const a = smooth(1, 1.13, p.y), b = smooth(1.475, 1.55, p.y); return [[0, 1 - a], [1, a * (1 - b)], [2, b]]; };
  const wl = p => { const a = smooth(KNEE + 0.055, KNEE - 0.055, p.y), h = smooth(0.84, 0.97, p.y) * 0.75, f = smooth(0.13, 0.08, p.y); return [[0, h], [12, (1 - a) * (1 - h)], [13, a * (1 - f)], [14, a * f]]; };
  const wa = p => { const a = smooth(ELBOW + 0.05, ELBOW - 0.05, p.y), h = smooth(1.36, 1.46, p.y) * 0.45, f = smooth(0.88, 0.84, p.y); return [[1, h], [6, (1 - a) * (1 - h)], [7, a * (1 - f)], [8, a * f]]; };

  const PAL = { tank: { under: 0x33383a, main: 0x71806f, sub: 0x454d4b, mark: 0xe9b23c, glove: 0x3a3a36 }, assassin: { under: 0x3b3c4a, main: 0x6c7088, sub: 0x454859, mark: 0xb9bdd0, glove: 0x30313c, cloth: 0x57506f }, support: { under: 0x34455c, main: 0xe9ebe6, sub: 0x9aa7b4, mark: 0xf0763c, glove: 0x3a4b62 }, esper: { under: 0x3a3a4c, main: 0xc9ccd6, sub: 0x6a6c84, mark: 0xc59a52, glove: 0x4a3a34, cloth: 0x33467c } }[cls];
  const M = (m, c, b, o) => ({ m, c, ...(typeof b === 'function' ? { w: b } : { b }), ...o }), armor = (b, o) => M(cls === 'support' ? 'gloss' : 'armor', PAL.main, b, o), sub = (b, o) => M('armor', PAL.sub, b, o), mark = (b, o) => M(cls === 'esper' ? 'steel' : 'armor', PAL.mark, b, o), steel = (b, c = 0x8d949c) => M('steel', c, b), team = b => M('team', 0xffffff, b), glow = b => M('glow', 0xffffff, b);

  // ---- 下地: 体にぴったりした防護服 ----
  const suit = M('rubber', PAL.under, wt); F.tube(torso, suit, cls === 'esper' ? 20 : 30, cls === 'esper' ? 16 : 26);
  F.both(() => { F.tube(leg, M('rubber', PAL.under, wl), cls === 'esper' ? 14 : 18, cls === 'esper' ? 20 : 26); if (cls !== 'esper') F.tube(arm, M('rubber', PAL.under, wa), 16, 24); else F.tube(arm, M('rubber', PAL.under, wa), 10, 4, 0.83, 0.92); });
  F.band(torso, 0.975, 1.02, 0.002, 0.014, M('rubber', 0x3a332c, 0)); // ベルト
  F.box(0.05, 0.045, 0.02, 0, 1, -0.118 * k, steel(0)); F.both(() => { F.box(0.045, 0.07, 0.04, 0.125 * k, 0.985, -0.08 * k, sub(0), 0, -0.7); F.box(0.05, 0.075, 0.04, 0.1 * k, 0.985, 0.1 * k, sub(0), 0, 0.6); });

  // ---- 手。右手は握り、左手は銃を下から支える形 ----
  F.both(() => {
    const h = M('rubber', PAL.glove, 8), y = WRIST; F.box(0.034 * l, 0.092, 0.078, sh + 0.004, y - 0.055, 0, h, 0, 0, 0, 0.014); F.box(0.014, 0.06, 0.06, sh + 0.02 * l, y - 0.055, 0, armor(8), 0, 0, 0, 0.006);
    for (let i = 0; i < 4; i++) { const z = -0.029 + i * 0.0195, q = i === 3 ? 0.85 : 1; F.cap(0.0102, 0.026 * q, sh - 0.004, y - 0.113, z, h, 0, 0, -0.5); F.cap(0.0095, 0.022 * q, sh - 0.03, y - 0.127, z, h, 0, 0, -1.5); F.cap(0.009, 0.014 * q, sh - 0.046, y - 0.112, z, h, 0, 0, -2.8); }
    F.cap(0.0115, 0.03, sh - 0.02, y - 0.05, -0.042, h, 0.5, 0, -0.5); F.cap(0.0105, 0.022, sh - 0.038, y - 0.078, -0.052, h, 0.2, 0, -0.4);
    F.cyl(0.037 * l, 0.033 * l, 0.03, sh, y + 0.012, 0, sub(7));
  });

  // ---- 靴。かかとからつま先へ断面を並べる ----
  const big = cls === 'tank' ? 1.24 : cls === 'support' ? 1.12 : 1, rot = new THREE.Matrix4().makeRotationX(Math.PI / 2); // (x,y,z)→(x,-z,y)
  F.both(() => {
    const boot = profile([[-0.2 * big, hx, -0.03, 0.003, 0.003, 0.003, 2], [-0.194 * big, hx, -0.032, 0.026 * big, 0.014, 0.014, 2.3], [-0.172 * big, hx, -0.036, 0.042 * big, 0.024, 0.02, 2.5], [-0.12 * big, hx, -0.04, 0.05 * big, 0.038, 0.024, 2.7], [-0.05, hx, -0.05, 0.046 * big, 0.06, 0.034, 2.7], [0.005, hx, -0.06, 0.046 * big, 0.096, 0.044, 2.5], [0.05, hx, -0.06, 0.045 * big, 0.088, 0.044, 2.5], [0.076 * big, hx, -0.055, 0.032 * big, 0.06, 0.036, 2.4], [0.088 * big, hx, -0.05, 0.003, 0.003, 0.003, 2]]);
    F.T = rot; F.tube(boot, sub(14), 18, 20); F.plate(boot, { y: [-0.178 * big, -0.055], w: [66, 84], off: 0.003, t: 0.012, nu: 8, nv: 5 }, armor(14)); F.plate(boot, { y: [0.02, 0.07 * big], w: [62, 50], off: 0.002, t: 0.008, a: 180, nu: 6, nv: 3 }, armor(14)); F.T = null;
    F.box(0.106 * big, 0.022, 0.292 * big, hx, 0.011, -0.056 * big, M('rubber', 0x1f2022, 14), 0, 0, 0, 0.009); F.box(0.11 * big, 0.032, 0.075, hx, 0.016, 0.045 * big, M('rubber', 0x26272a, 14), 0, 0, 0, 0.008);
  });

  const hipP = profile([[0.74, 0, 0, 0.205 * k, 0.15 * k, 0.16 * k, 2.3], [0.9, 0, 0, 0.185 * k, 0.132 * k, 0.146 * k, 2.3], [1, 0, 0, 0.158 * k, 0.11 * k, 0.118 * k, 2.3]]);
  ({ tank, assassin, support, esper })[cls]();

  // 解体重機のような大きな肩と、盾の形の胸板
  function tank() {
    const P = profile([[1.06, 0, 0, 0.2, 0.17, 0.15, 2.6], [1.2, 0, 0, 0.245, 0.215, 0.18, 2.8], [1.34, 0, 0, 0.265, 0.225, 0.2, 2.8], [1.44, 0, 0, 0.235, 0.185, 0.19, 2.6], [1.5, 0, 0, 0.19, 0.15, 0.17, 2.4]]);
    F.tube(P, sub(1, { off: -0.012 }), 30, 10);
    F.plate(P, { y: [1.1, 1.44], a: 0, w: [20, 52, 58, 50], t: 0.03, bev: 0.014, lo: x => x * x * 0.07, hi: x => -x * x * 0.02, crown: 0.014, nu: 18, nv: 12 }, armor(1)); // 盾
    F.plate(P, { y: [1.16, 1.4], a: 0, w: [5, 9, 9], off: 0.044, t: 0.014, nu: 4, nv: 6 }, mark(1, { c2: 0x26282a, stripe: p => ((p.y * 1 + p.x * 0.9 + 9) % 0.05) < 0.022 })); F.plate(P, { y: [1.385, 1.405], a: 0, w: 34, off: 0.046, t: 0.006, bev: 0.003, nu: 12, nv: 2 }, glow(1));
    F.both(() => { F.plate(P, { y: [1.12, 1.4], a: 92, w: [22, 26, 22], t: 0.018, nu: 6 }, armor(1)); F.plate(P, { y: [1.14, 1.42], a: 150, w: [22, 26, 24], t: 0.024, nu: 6 }, armor(1)); });
    F.box(0.24, 0.24, 0.1, 0, 1.3, 0.235, sub(1), 0, 0, 0, 0.02); F.both(() => { F.cyl(0.046, 0.052, 0.3, 0.085, 1.34, 0.285, steel(1, 0x6c7276)); F.cyl(0.05, 0.05, 0.03, 0.085, 1.44, 0.285, mark(1)); F.cyl(0.036, 0.036, 0.012, 0.085, 1.494, 0.285, M('rubber', 0x141414, 1)); }); // 排気筒
    const col = profile([[1.42, 0, 0.015, 0.2, 0.17, 0.17, 2.5], [1.5, 0, 0.015, 0.175, 0.155, 0.16, 2.4], [1.575, 0, 0.02, 0.155, 0.14, 0.15, 2.3]]); // 首を守る襟
    F.plate(col, { y: [1.43, 1.56], a: 180, w: 128, off: 0, t: 0.022, hi: x => -(Math.abs(x) ** 3) * 0.05, nu: 22, nv: 4 }, armor(1));
    helmet([[1.475, 0, -0.005, 0.085, 0.09, 0.09, 2.6], [1.53, 0, -0.005, 0.108, 0.118, 0.11, 2.9], [1.62, 0, 0, 0.122, 0.132, 0.125, 3], [1.7, 0, 0, 0.116, 0.118, 0.122, 2.9], [1.755, 0, 0.005, 0.085, 0.08, 0.095, 2.5], [1.775, 0, 0.005, 0.02, 0.02, 0.02, 2]], H => {
      F.plate(H, { y: [1.605, 1.65], a: 0, w: 74, off: 0.001, t: 0.008, nu: 16, nv: 2 }, M('visor', 0x14161a, 2)); F.plate(H, { y: [1.62, 1.634], a: 0, w: 60, off: 0.008, t: 0.004, bev: 0.002, nu: 14, nv: 2 }, glow(2));
      F.plate(H, { y: [1.655, 1.765], a: 0, w: [84, 60, 30], off: 0.002, t: 0.02, nu: 14, nv: 5 }, armor(2)); F.plate(H, { y: [1.5, 1.6], a: 0, w: [40, 58], off: 0.002, t: 0.024, lo: x => x * x * 0.02, nu: 12, nv: 4 }, armor(2)); for (const x of [-0.03, 0, 0.03]) F.box(0.01, 0.045, 0.02, x, 1.545, -0.14, M('rubber', 0x17181a, 2), 0.1);
      F.both(() => F.cyl(0.036, 0.04, 0.03, 0.13, 1.62, 0.01, mark(2), 0, 0, -Math.PI / 2));
    });
    F.both(() => {
      const S = profile([[1.21, sh + 0.05, 0, 0.125, 0.15, 0.15, 2.8], [1.32, sh + 0.05, 0, 0.14, 0.172, 0.172, 2.8], [1.44, sh + 0.045, 0, 0.13, 0.16, 0.16, 2.6], [1.52, sh + 0.03, 0, 0.09, 0.11, 0.11, 2.4], [1.55, sh + 0.02, 0, 0.02, 0.02, 0.02]]); // 大きな肩
      F.plate(S, { y: [1.25, 1.548], a: 90, w: [68, 82, 96, 150], off: 0, t: 0.026, bev: 0.014, lo: x => x * x * 0.05, nu: 20, nv: 12 }, armor(16)); F.plate(S, { y: [1.3, 1.53], a: 90, w: [60, 76, 90], off: -0.03, t: 0.02, nu: 12, nv: 5 }, sub(16)); F.plate(S, { y: [1.31, 1.37], a: 90, w: 44, off: 0.026, t: 0.008, bev: 0.004, nu: 12, nv: 2 }, team(16));
      F.plate(arm, { y: [1.14, 1.24], a: 90, w: 110, t: 0.016, nu: 12, nv: 4 }, sub(6));
      const G = profile([[0.85, sh, 0, 0.056, 0.06, 0.06, 2.8], [0.93, sh, 0, 0.066, 0.072, 0.072, 2.8], [1.06, sh, 0, 0.074, 0.082, 0.082, 2.8], [1.1, sh, 0, 0.06, 0.07, 0.07, 2.6]]); F.tube(G, sub(7, { off: -0.006 }), 18, 8); F.plate(G, { y: [0.86, 1.09], a: 90, w: [66, 86, 80], off: 0, t: 0.018, nu: 12, nv: 7 }, armor(7)); F.plate(G, { y: [0.95, 0.975], a: 90, w: 60, off: 0.018, t: 0.006, bev: 0.003, nu: 8, nv: 2 }, mark(7));
      F.plate(leg, { y: [0.56, 0.84], a: [10, 24, 30], w: [60, 76, 72], t: 0.028, bev: 0.012, lo: x => x * x * 0.03, nu: 14, nv: 8 }, armor(12)); kneecap(0.03, 0.062);
      const L = profile([[0.1, hx, 0.005, 0.072, 0.075, 0.08, 2.7], [0.22, hx, 0.005, 0.082, 0.085, 0.092, 2.8], [0.38, hx, 0.005, 0.09, 0.092, 0.1, 2.8], [0.45, hx, 0.005, 0.078, 0.085, 0.085, 2.6]]); F.tube(L, sub(13, { off: -0.008 }), 18, 8); F.plate(L, { y: [0.11, 0.455], a: 0, w: [72, 84, 70], off: 0, t: 0.02, hi: x => -x * x * 0.03, nu: 14, nv: 8 }, armor(13)); F.plate(L, { y: [0.13, 0.4], a: 180, w: [50, 62, 50], off: 0, t: 0.016, nu: 10, nv: 6 }, armor(13));
      F.plate(hipP, { y: [0.76, 0.985], a: 88, w: [38, 34], off: 0.006, t: 0.022, nu: 8, nv: 5 }, armor(0)); F.plate(hipP, { y: [0.8, 0.985], a: 152, w: [20, 22], off: 0.006, t: 0.02, nu: 6, nv: 5 }, sub(0)); F.plate(leg, { y: [0.58, 0.8], a: 180, w: [44, 52], off: 0.006, t: 0.014, nu: 8, nv: 5 }, sub(12));
    });
    F.plate(hipP, { y: [0.8, 0.985], a: 0, w: [14, 24], off: 0.004, t: 0.02, nu: 8, nv: 5 }, armor(0));
  }

  // 夜の配達員。フードと、首から流れる2本の布
  function assassin() {
    F.plate(torso, { y: [1.16, 1.395], a: 0, w: [30, 52, 52], t: 0.012, lo: x => x * x * 0.05, hi: x => x * x * 0.03, nu: 14, nv: 8 }, armor(1)); F.plate(torso, { y: [1.17, 1.41], a: 180, w: [26, 50, 44], t: 0.012, nu: 12, nv: 7 }, armor(1)); F.both(() => { F.plate(torso, { y: [1.1, 1.3], a: 78, w: [14, 20], t: 0.008, nu: 5, nv: 5 }, sub(1)); F.plate(torso, { y: [1.06, 1.14], a: 22, w: 17, t: 0.008, nu: 5, nv: 3 }, sub(1)); });
    for (let i = 0; i < 5; i++) { const y = 1.1 + i * 0.066, x = -0.1 + i * 0.05; F.box(0.055, 0.02, 0.03, x, y, -0.125 - (i === 2 ? 0.01 : 0) + (i > 3 ? 0.022 : i < 1 ? 0.012 : 0), M('rubber', 0x1d1d22, 1), 0, x * -2.4, 0.9); } F.box(0.06, 0.05, 0.022, 0.03, 1.27, -0.138, steel(1, 0xa9adb8), 0, -0.1, 0.9); // 斜めがけの帯
    F.box(0.2, 0.2, 0.075, -0.01, 1.23, 0.16, sub(1), 0.06, 0, 0.12, 0.024); F.box(0.14, 0.02, 0.08, -0.01, 1.28, 0.163, glow(1), 0.06, 0, 0.12, 0.004); // 薄い背負い箱
    helmet([[1.475, 0, -0.005, 0.05, 0.06, 0.06], [1.52, 0, -0.012, 0.07, 0.088, 0.085, 2.1], [1.6, 0, -0.005, 0.088, 0.106, 0.1, 2.1], [1.68, 0, 0, 0.088, 0.1, 0.104, 2.1], [1.735, 0, 0.005, 0.06, 0.066, 0.075], [1.755, 0, 0.005, 0.012, 0.012, 0.012]], H => {
      F.plate(H, { y: [1.5, 1.6], a: 0, w: [30, 64], off: 0.001, t: 0.012, hi: x => x * x * 0.03 - 0.006, lo: x => x * x * 0.03, nu: 12, nv: 5 }, armor(2)); F.both(() => F.plate(H, { y: [1.612, 1.632], a: 27, w: [13, 18], off: 0.002, t: 0.008, bev: 0.003, lo: x => x * 0.014, hi: x => x * 0.02, nu: 6, nv: 2 }, glow(2)));
    });
    const hood = profile([[1.42, 0, 0.01, 0.15, 0.13, 0.145], [1.47, 0, 0.008, 0.118, 0.12, 0.125], [1.54, 0, 0.004, 0.116, 0.125, 0.13], [1.63, 0, 0.004, 0.122, 0.132, 0.142], [1.71, 0, 0.012, 0.11, 0.124, 0.14], [1.765, 0, 0.024, 0.07, 0.09, 0.112], [1.79, 0, 0.04, 0.012, 0.014, 0.05]]);
    const hw = p => { const b = smooth(1.45, 1.56, p.y); return [[1, 1 - b], [2, b]]; }, open = v => 180 - lerp(34, 50, smooth(0, 0.55, v)) + smooth(0.72, 1, v) * 46;
    F.sheet((u, v, t) => hood(lerp(1.425, 1.789, v), (180 + (u * 2 - 1) * open(v)) * D2R, t), 30, 16, M('cloth', PAL.cloth, hw), { dark: 0.45 }); F.both(() => F.sheet((u, v, t) => { const r = (180 - open(v)) * D2R; return hood(lerp(1.43, 1.785, v), r + u * 0.1, 0.008 + t); }, 2, 16, M('teamCloth', 0xffffff, hw)));
    const wrap = profile([[1.395, 0, 0.005, 0.15, 0.125, 0.13], [1.44, 0, 0.005, 0.128, 0.128, 0.125], [1.485, 0, 0.004, 0.1, 0.112, 0.108], [1.505, 0, 0.004, 0.08, 0.092, 0.09]]); F.tube(wrap, M('teamCloth', 0xffffff, 1), 24, 8);
    for (const s of [-1, 1]) { // 首から流れる布
      const x = s * 0.055, L = [1.42, 1.22, 1.02, 0.8], ids = chain(1, [[x, L[0], 0.12], [x * 1.15, L[1], 0.14], [x * 1.3, L[2], 0.15]], { kind: 'tail', s, free: 1 });
      const w = p => { const a = smooth(L[1] + 0.05, L[1] - 0.05, p.y), b = smooth(L[2] + 0.05, L[2] - 0.05, p.y), c = smooth(1.44, 1.38, p.y); return [[1, 1 - c], [ids[0], c * (1 - a)], [ids[1], a * (1 - b)], [ids[2], b]]; };
      F.sheet((u, v, t) => { const y = lerp(1.45, s > 0 ? 0.76 : 0.84, v), W = lerp(0.03, 0.062, v), q = u * 2 - 1; return [x * lerp(1, 1.5, v) + q * W, y + (v > 0.999 ? (q + 1) * 0.03 * s : 0), lerp(0.115, 0.225, smooth(0, 0.18, v)) + Math.sin(q * 3 + v * 5) * 0.008 * v + t]; }, 5, 18, M('teamCloth', 0xffffff, w), { dark: 0.6 });
    }
    F.both(() => {
      F.plate(arm, { y: [1.3, 1.462], a: 90, w: [60, 92, 130], t: 0.012, lo: x => x * x * 0.05, nu: 12, nv: 7 }, armor(16)); F.plate(arm, { y: [0.87, 1.06], a: 90, w: [52, 76, 64], t: 0.011, nu: 9, nv: 6 }, armor(7)); F.box(0.008, 0.16, 0.02, sh + 0.056, 0.97, 0.004, steel(7, 0xb8bdc9), 0, 0, 0.05, 0.003);
      for (const y of [0.68, 0.72]) F.band(leg, y, y + 0.018, 0, 0.009, M('rubber', 0x1b1b21, 12), 18); F.box(0.03, 0.15, 0.06, hx + 0.088, 0.73, 0, sub(12), 0, 0, 0.04); F.cyl(0.011, 0.011, 0.07, hx + 0.09, 0.835, 0, M('rubber', 0x17171b, 12));
      F.plate(leg, { y: [0.58, 0.68], a: 4, w: [44, 60], t: 0.01, nu: 8, nv: 4 }, armor(12)); kneecap(0.012, 0.045); F.plate(leg, { y: [0.1, 0.44], a: 0, w: [56, 66, 52], t: 0.012, hi: x => -x * x * 0.05, nu: 10, nv: 8 }, armor(13)); F.plate(leg, { y: [0.14, 0.2], a: 180, w: 60, t: 0.008, nu: 8, nv: 3 }, sub(13));
    });
    const hipc = profile([[0.56, 0, 0, 0.2, 0.15, 0.17], [0.8, 0, 0, 0.18, 0.13, 0.15], [1, 0, 0, 0.155, 0.11, 0.12]]); const ids = chain(0, [[-0.14, 0.98, 0.03], [-0.17, 0.8, 0.03]], { kind: 'skirt', s: -1, leg: 9, free: 0.6 }); // 片側だけの腰布
    F.sheet((u, v, t) => hipc(lerp(0.995, 0.6 - u * 0.05, v), (-60 - u * 95) * D2R, t), 12, 10, M('cloth', PAL.cloth, p => { const a = smooth(0.84, 0.74, p.y), c = smooth(0.99, 0.95, p.y); return [[0, 1 - c], [ids[0], c * (1 - a)], [ids[1], a]]; }), { dark: 0.6 });
  }

  // 救急隊。白い丸い装甲と、背中の救護装置
  function support() {
    const P = profile([[1.08, 0, 0, 0.16, 0.125, 0.12, 2.2], [1.2, 0, 0, 0.195, 0.162, 0.145, 2.2], [1.33, 0, 0, 0.212, 0.172, 0.155, 2.2], [1.42, 0, 0, 0.182, 0.136, 0.145, 2.2], [1.475, 0, 0, 0.12, 0.1, 0.112, 2.1]]);
    F.plate(P, { y: [1.14, 1.46], a: 0, w: [58, 74, 78, 70], off: 0, t: 0.02, bev: 0.012, lo: x => x * x * 0.05, hi: x => -(1 - x * x) * 0.03, nu: 20, nv: 12 }, armor(1)); F.plate(P, { y: [1.14, 1.46], a: 180, w: [60, 76, 72], off: 0, t: 0.02, bev: 0.012, nu: 18, nv: 10 }, armor(1)); F.plate(P, { y: [1.12, 1.42], a: 0, w: 180, off: -0.012, t: 0.012, nu: 26, nv: 6 }, M('rubber', PAL.under, 1));
    F.plate(P, { y: [1.2, 1.235], a: 0, w: [44, 46], off: 0.02, t: 0.005, bev: 0.002, nu: 14, nv: 2 }, mark(1)); F.box(0.02, 0.062, 0.012, -0.085, 1.34, -0.185, glow(1), 0, 0.42, 0, 0.003); F.box(0.062, 0.02, 0.012, -0.085, 1.34, -0.185, glow(1), 0, 0.42, 0, 0.003); // 救急のしるし
    F.box(0.3, 0.34, 0.13, 0, 1.28, 0.24, armor(1), 0, 0, 0, 0.045); F.box(0.2, 0.2, 0.03, 0, 1.28, 0.31, M('rubber', PAL.under, 1), 0, 0, 0, 0.014); F.ring(0.062, 0.011, 0, 1.28, 0.33, glow(1)); F.cyl(0.04, 0.04, 0.02, 0, 1.28, 0.325, steel(1), Math.PI / 2);
    F.both(() => { F.cyl(0.052, 0.052, 0.25, 0.185, 1.27, 0.235, M('team', 0xffffff, 1)); for (const y of [1.15, 1.39]) F.cyl(0.057, 0.057, 0.035, 0.185, y, 0.235, steel(1)); F.ball(0.05, 0.185, 1.405, 0.235, steel(1)); }); F.cyl(0.0045, 0.006, 0.34, -0.12, 1.6, 0.255, steel(1), 0.1, 0, 0.06, 8); F.ball(0.012, -0.13, 1.77, 0.272, glow(1), 10);
    helmet([[1.475, 0, 0, 0.07, 0.07, 0.08], [1.52, 0, 0, 0.108, 0.108, 0.112], [1.6, 0, 0, 0.132, 0.134, 0.136], [1.68, 0, 0, 0.13, 0.13, 0.136], [1.745, 0, 0.002, 0.094, 0.092, 0.1], [1.785, 0, 0.004, 0.012, 0.012, 0.014]], H => {
      F.plate(H, { y: [1.535, 1.7], a: 0, w: [44, 64, 66, 48], off: 0.001, t: 0.01, bev: 0.012, nu: 18, nv: 10 }, M('visor', 0x1c2f48, 2)); F.plate(H, { y: [1.56, 1.572], a: 0, w: [44, 46], off: 0.008, t: 0.005, bev: 0.002, nu: 12, nv: 2 }, glow(2)); F.plate(H, { y: [1.705, 1.775], a: 0, w: [12, 40], off: 0, t: 0.009, nu: 6, nv: 4 }, mark(2));
      F.both(() => { F.cyl(0.046, 0.05, 0.03, 0.136, 1.61, 0.01, sub(2), 0, 0, -Math.PI / 2); F.cyl(0.03, 0.03, 0.008, 0.154, 1.61, 0.01, team(2), 0, 0, -Math.PI / 2); });
    }, true);
    F.both(() => {
      const S = profile([[1.27, sh + 0.016, 0, 0.075, 0.09, 0.09], [1.36, sh + 0.016, 0, 0.096, 0.108, 0.108], [1.44, sh + 0.012, 0, 0.085, 0.095, 0.095], [1.49, sh + 0.005, 0, 0.045, 0.05, 0.05], [1.502, sh + 0.002, 0, 0.008, 0.008, 0.008]]); F.plate(S, { y: [1.28, 1.5], a: 90, w: [74, 100, 130, 170], off: 0, t: 0.014, lo: x => x * x * 0.03, nu: 18, nv: 10 }, armor(16)); F.plate(S, { y: [1.325, 1.352], a: 90, w: 50, off: 0.014, t: 0.005, bev: 0.002, nu: 10, nv: 2 }, team(16));
      const G = profile([[0.86, sh, 0, 0.042, 0.046, 0.046], [0.95, sh, 0, 0.056, 0.06, 0.06], [1.04, sh, 0, 0.058, 0.063, 0.063], [1.085, sh, 0, 0.05, 0.055, 0.055]]); F.plate(G, { y: [0.865, 1.08], a: 90, w: 152, off: 0, t: 0.012, nu: 18, nv: 7 }, armor(7)); F.box(0.012, 0.07, 0.045, sh + 0.07, 0.99, 0, glow(7), 0, 0, 0, 0.005);
      F.plate(leg, { y: [0.58, 0.82], a: [6, 20, 30], w: [72, 90, 84], t: 0.018, lo: x => x * x * 0.03, nu: 14, nv: 8 }, armor(12)); kneecap(0.022, 0.056, mark);
      const L = profile([[0.1, hx, 0.005, 0.054, 0.056, 0.06], [0.24, hx, 0.005, 0.066, 0.064, 0.076], [0.37, hx, 0.005, 0.072, 0.07, 0.084], [0.44, hx, 0.005, 0.06, 0.064, 0.066]]); F.plate(L, { y: [0.105, 0.44], a: 0, w: [100, 118, 92], off: 0, t: 0.014, hi: x => -x * x * 0.04, nu: 18, nv: 9 }, armor(13)); F.plate(leg, { y: [0.16, 0.38], a: 180, w: 50, off: 0.006, t: 0.01, nu: 8, nv: 5 }, sub(13));
      F.plate(hipP, { y: [0.82, 0.975], a: 88, w: [30, 26], off: 0.004, t: 0.014, nu: 8, nv: 4 }, armor(0));
    });
  }

  // 藍の外套の占い師。のっぺりした面と、頭の後ろの輪
  function esper() {
    F.plate(torso, { y: [1.12, 1.44], a: 0, w: [16, 30, 26], t: 0.012, lo: x => x * x * 0.04, nu: 10, nv: 8 }, armor(1)); for (const y of [1.2, 1.27, 1.34]) F.plate(torso, { y: [y, y + 0.012], a: 0, w: 16, off: 0.02, t: 0.005, bev: 0.002, nu: 5, nv: 2 }, mark(1)); F.at(new THREE.OctahedronGeometry(0.026), 0, 1.415, -0.118, glow(1), 0, 0, 0);
    const C = profile([[0.3, 0, 0.02, 0.33, 0.27, 0.34], [0.55, 0, 0.015, 0.275, 0.215, 0.27], [0.8, 0, 0.01, 0.215, 0.16, 0.2], [1, 0, 0, 0.17, 0.122, 0.135], [1.08, 0, 0, 0.158, 0.118, 0.12], [1.22, 0, 0, 0.18, 0.138, 0.14], [1.35, 0, 0, 0.198, 0.146, 0.15], [1.43, 0, 0, 0.17, 0.115, 0.135], [1.475, 0, 0.004, 0.115, 0.095, 0.105]]), coat = M('cloth', PAL.cloth, 1);
    F.both(() => { F.sheet((u, v, t) => C(lerp(1.47, 1.02, v), lerp(lerp(44, 30, v), 180.5, u) * D2R, t), 17, 10, M('cloth', PAL.cloth, p => { const a = smooth(1.02, 1.12, p.y); return [[0, 1 - a], [1, a]]; }), { dark: 0.6 }); F.sheet((u, v, t) => C(lerp(1.465, 1.02, v), lerp(lerp(44, 30, v), lerp(50, 37, v), u) * D2R, 0.007 + t), 2, 14, mark(p => { const a = smooth(1.02, 1.12, p.y); return [[0, 1 - a], [1, a]]; })); });
    F.band(C, 1.02, 1.075, 0.006, 0.014, M('rubber', 0x5a4030, 0)); F.ring(0.03, 0.007, 0, 1.048, -0.142, mark(0));
    for (const s of [-1, 1]) { // 裾。前と後ろの骨で別々に揺れ、あいだはなめらかにつなぐ
      const p = (a, y) => C(y, s * a * D2R), f = chain(0, [p(62, 1.03), p(62, 0.72)], { kind: 'skirt', s, leg: s < 0 ? 9 : 12, front: 1, free: 0.8 }), b = chain(0, [p(145, 1.03), p(145, 0.72)], { kind: 'skirt', s, leg: s < 0 ? 9 : 12, free: 1 });
      const ang = u => s > 0 ? lerp(34, 176, u) : lerp(176, 34, u), w = q => { const th = Math.abs(Math.atan2(q.x, -q.z)) / D2R, h = smooth(75, 135, th), a = smooth(0.8, 0.64, q.y), c = smooth(1.04, 0.97, q.y); return [[0, 1 - c], [f[0], c * (1 - h) * (1 - a)], [f[1], c * (1 - h) * a], [b[0], c * h * (1 - a)], [b[1], c * h * a]]; };
      const fold = (a, v) => Math.sin(a * 0.105) * 0.013 * smooth(0.1, 1, v), end = a => lerp(0.5, 0.3, smooth(34, 120, a));
      F.sheet((u, v, t) => { const a = ang(u); return C(lerp(1.035, end(a), v), s * a * D2R, fold(a, v) + t); }, 20, 12, M('cloth', PAL.cloth, w), { m: 'team', c: 0x8a8a92, dark: 0.55 }); F.sheet((u, v, t) => { const a = ang(u); return C(end(a) + lerp(0.022, -0.002, v), s * a * D2R, fold(a, 1) + t * 1.5); }, 20, 1, mark(w));
    }
    helmet([[1.475, 0, -0.005, 0.05, 0.06, 0.06], [1.515, 0, -0.01, 0.062, 0.085, 0.085], [1.6, 0, -0.005, 0.086, 0.108, 0.108], [1.69, 0, 0, 0.09, 0.104, 0.116], [1.755, 0, 0.006, 0.062, 0.07, 0.085], [1.79, 0, 0.012, 0.01, 0.01, 0.014]], H => {
      F.plate(H, { y: [1.5, 1.72], a: 0, w: [34, 62, 64, 46], off: 0.001, t: 0.01, nu: 14, nv: 10 }, M('gloss', 0xe2e1de, 2)); F.plate(H, { y: [1.56, 1.69], a: 0, w: [1.5, 3.2, 1.5], off: 0.01, t: 0.005, bev: 0.002, nu: 2, nv: 8 }, glow(2)); F.both(() => F.plate(H, { y: [1.625, 1.639], a: 24, w: [11, 9], off: 0.01, t: 0.004, bev: 0.002, hi: x => x * 0.008, nu: 5, nv: 2 }, glow(2)));
    }, false, 0x2a2c40);
    F.ring(0.155, 0.0075, 0, 1.665, 0.12, mark(2)); F.ring(0.135, 0.0035, 0, 1.665, 0.12, glow(2)); for (let i = 0; i < 5; i++) { const a = Math.PI / 2 + (i - 2) * 0.5; F.box(0.01, 0.045, 0.006, Math.cos(a) * 0.178, 1.665 + Math.sin(a) * 0.178, 0.12, mark(2), 0, 0, a - Math.PI / 2, 0.003); } // 光背のような輪
    const collar = profile([[1.42, 0, 0.005, 0.15, 0.1, 0.13], [1.5, 0, 0.012, 0.125, 0.11, 0.125], [1.6, 0, 0.02, 0.15, 0.13, 0.15]]); F.sheet((u, v, t) => collar(lerp(1.425, 1.592 - Math.abs(u * 2 - 1) ** 4 * 0.06, v), (180 + (u * 2 - 1) * 128) * D2R, t), 20, 4, M('cloth', PAL.cloth, 1), { dark: 0.55 }); F.sheet((u, v, t) => collar(1.585 - Math.abs(u * 2 - 1) ** 4 * 0.06 + v * 0.01, (180 + (u * 2 - 1) * 128) * D2R, t * 1.6), 24, 1, mark(1));
    F.both(() => {
      const S = profile([[1.3, sh + 0.008, 0, 0.066, 0.074, 0.074], [1.39, sh + 0.008, 0, 0.082, 0.09, 0.09], [1.455, sh + 0.002, 0, 0.066, 0.072, 0.072], [1.478, sh, 0, 0.01, 0.01, 0.01]]); F.plate(S, { y: [1.34, 1.476], a: 90, w: [80, 120, 170], off: 0, t: 0.011, lo: x => x * x * 0.03, nu: 16, nv: 7 }, armor(16)); F.plate(S, { y: [1.345, 1.358], a: 90, w: 70, off: 0.011, t: 0.004, bev: 0.002, lo: x => x * x * 0.03, hi: x => x * x * 0.03, nu: 12, nv: 2 }, mark(16));
      const E = profile([[0.875, sh, 0, 0.07, 0.078, 0.092], [0.96, sh, 0, 0.058, 0.064, 0.07], [1.1, sh, 0, 0.053, 0.057, 0.057], [1.28, sh, 0, 0.058, 0.064, 0.064], [1.42, sh, 0, 0.066, 0.07, 0.07]]); F.sheet((u, v, t) => E(lerp(1.42, 0.885, v), u * 6.2832, t), 15, 16, M('cloth', PAL.cloth, p => wa(p).map(([b, w]) => [b === 8 ? 7 : b, w])), { dark: 0.5 }); F.tube(E, mark(7, { off: 0.008 }), 18, 2, 0.88, 0.897); // 袖
      F.plate(leg, { y: [0.1, 0.45], a: 0, w: [60, 70, 54], t: 0.011, hi: x => -x * x * 0.05, nu: 10, nv: 8 }, armor(13)); kneecap(0.012, 0.045);
    });
    const d = bones.push({ parent: -1, at: [-0.44, 1.4, -0.08] }) - 1, o = bones[d].at; bones[d].float = true; // 体のそばに浮かぶ装置
    F.at(new THREE.OctahedronGeometry(0.045), ...o, glow(d)); for (const [r, rx, rz] of [[0.085, 1.2, 0.3], [0.105, 0.35, 0.9]]) F.ring(r, 0.006, ...o, mark(d), rx, 0, rz); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; F.box(0.022, 0.06, 0.01, o[0] + Math.cos(a) * 0.105, o[1], o[2] + Math.sin(a) * 0.105, armor(d), 0, -a + Math.PI / 2, 0, 0.004); }
  }

  function helmet(rings, parts, white, c) { const H = faceH = profile(rings); F.tube(H, white ? armor(2) : M('armor', c ?? PAL.sub, 2), 26, 20); parts(H); }
  function kneecap(t, r, f = armor) { const Q = profile([[KNEE - 0.075, hx, -0.006, 0.03, r * 0.9 * l, 0.02], [KNEE, hx, -0.006, r * l, (r + 0.016) * l, 0.03], [KNEE + 0.075, hx, -0.006, 0.03, r * 1.05 * l, 0.02]]); F.plate(Q, { y: [KNEE - 0.06, KNEE + 0.066], a: 0, w: [50, 78, 50], off: 0.004, t, nu: 8, nv: 6 }, f(13)); }

  // 顔の画像を貼る面。頭の骨から見た位置で作り、正面から見た向きに画像を合わせる
  const face = (() => { const q = faceAt, g = new THREE.PlaneGeometry(1, 1, 16, 16), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const y = q.y + p.getY(i) * q.s, x = -p.getX(i) * q.s, lim = Math.abs(faceH(y, 1.35)[0]), th = Math.abs(x) >= lim ? Math.sign(x) * 1.35 : solve(y, x); const r = faceH(y, th, q.off); u.setXY(i, 0.5 - r[0] / q.s, 0.5 + p.getY(i)); p.setXYZ(i, r[0], r[1] - 1.49, r[2] - 0.005); } g.computeVertexNormals(); return g; })();
  function solve(y, x) { let a = -1.35, b = 1.35; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (faceH(y, m)[0] < x) a = m; else b = m; } return (a + b) / 2; }

  const geometry = F.build(bones); bones.forEach(b => { const p = b.parent < 0 ? [0, 0, 0] : bones[b.parent].at; b.pos = b.at.map((v, i) => v - p[i]); });
  return { cls, geometry, face, bones, cloth, float: bones.findIndex(b => b.float), size: { sh, hx } };
}
