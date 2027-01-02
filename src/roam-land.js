// オープンワールドの地面まわりの絵。地面の形、道や林の地図、足もとの暗さ、夜の明かりの広がり、草を作る。
import * as THREE from 'three';
import { HALF, ROADS, RIVER, PLACES, sm, noise, height, gap } from './field.js';
import { blades } from './roam-mat.js';
import { rnd, reseed } from './textures.js';

const N = HALF * 4, STEP = 0.5, at = i => (i + 0.5) * STEP - HALF, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), cell = v => clamp(Math.floor((v + HALF) / STEP), 0, N - 1); // 地図は1ます50cm
// 場所ごとの草の量。0=土のまま
const TURF = { town: 0.3, bridge: 0.12, wind: 0.85, port: 0, power: 0.1, shrine: 0.3, fort: 0, tower: 0.5, ship: 0.05, farm: 0.45, camp: 0.25, ring: 0.9, beach: 0.2, fall: 0.4 };
const SKIP = new Set(['bound', 'shield', 'rail', 'lamp', 'guide', 'fence', 'bollard', 'eave', 'form']);
// 幅 2r+1 の移動平均を2回
function blur(F, r) { const t = new Float32Array(N), w = 1 / (2 * r + 1), line = (o, s) => { for (let k = 0; k < 2; k++) { let q = 0; for (let i = -r; i <= r; i++) q += F[o + clamp(i, 0, N - 1) * s]; for (let i = 0; i < N; i++) { t[i] = q * w; q += F[o + Math.min(N - 1, i + r + 1) * s] - F[o + Math.max(0, i - r) * s]; } for (let i = 0; i < N; i++) F[o + i * s] = t[i]; } }; for (let i = 0; i < N; i++) line(i * N, 1); for (let i = 0; i < N; i++) line(i, N); return F; }
const pic = (d, n, f, type, m = n) => { const t = new THREE.DataTexture(d, n, m, f, type); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };

// 頭の上のふさがり。0=空が見える 1=屋根の下
export function lids(solids) {
  const G = new Map(); for (const b of solids) { if (SKIP.has(b.k) || b.w * b.d < 1.1 || b.k === 'foot') continue; for (let j = cell(b.z0); j <= cell(b.z1); j++) for (let i = cell(b.x0); i <= cell(b.x1); i++) { const x = at(i), z = at(j); if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue; const k = j * N + i; G.has(k) ? G.get(k).push(b.y0) : G.set(k, [b.y0]); } }
  const one = (x, y, z) => { const L = G.get(cell(z) * N + cell(x)); if (L) for (const v of L) if (v > y - 0.06) return 1; return 0; }; return (x, y, z) => G.has(cell(z) * N + cell(x)) || G.has(cell(z + 0.8) * N + cell(x + 0.8)) || G.has(cell(z - 0.8) * N + cell(x - 0.8)) ? (one(x, y, z) * 2 + one(x + 0.8, y, z + 0.8) + one(x - 0.8, y, z - 0.8) + one(x + 0.8, y, z - 0.8) + one(x - 0.8, y, z + 0.8)) / 6 : 0;
}
// 地図の絵を描く。lights=夜の明かり [x, z, 半径, 色, 強さ]
export function charts(F, lights) {
  const T = F.terrain, C = new Uint8Array(N * N * 4), W = new Uint16Array(N * N * 4), A = new Float32Array(N * N), B = new Float32Array(N * N), R = new Float32Array(N * N), D = new Float32Array(N * N).fill(50), S = new Float32Array(N * N), fx = new Float32Array(N * N), fz = new Float32Array(N * N), H = new Float32Array(N * N), half = THREE.DataUtils.toHalfFloat;
  const box = (x0, x1, z0, z1, f) => { for (let j = cell(z0); j <= cell(z1); j++) for (let i = cell(x0); i <= cell(x1); i++) f(j * N + i, at(i), at(j)); }, disc = (x, z, r, f) => box(x - r, x + r, z - r, z + r, (k, a, b) => { const d = Math.hypot(a - x, b - z) / r; if (d < 1) f(k, d); });
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = T.at(at(i), at(j));
  for (const r of ROADS) { let sum = 0; for (let i = 0; i < r.p.length - 1; i++) { const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], ux = bx - ax, uz = bz - az, L = Math.hypot(ux, uz); box(Math.min(ax, bx) - 8, Math.max(ax, bx) + 8, Math.min(az, bz) - 8, Math.max(az, bz) + 8, (k, x, z) => { const t = clamp(((x - ax) * ux + (z - az) * uz) / (L * L), 0, 1), d = Math.hypot(x - ax - ux * t, z - az - uz * t); if (d < Math.abs(D[k])) { D[k] = d * ((x - ax) * uz - (z - az) * ux > 0 ? 1 : -1); S[k] = Math.sin((sum + t * L) * Math.PI / 4) + (r.w < 3.2 ? 5 : 0); } }); sum += L; } }
  for (let i = 0; i < RIVER.length - 1; i++) { const [ax, az, aw] = RIVER[i], [bx, bz, bw] = RIVER[i + 1], ux = bx - ax, uz = bz - az, L = Math.hypot(ux, uz), m = Math.max(aw, bw) + 6; box(Math.min(ax, bx) - m, Math.max(ax, bx) + m, Math.min(az, bz) - m, Math.max(az, bz) + m, (k, x, z) => { const t = clamp(((x - ax) * ux + (z - az) * uz) / (L * L), 0, 1), d = Math.hypot(x - ax - ux * t, z - az - uz * t), q = (1 - sm(0.55, 1.25, d / (aw + (bw - aw) * t))) * (1 - sm(96, 122, z)); if (q > Math.hypot(fx[k], fz[k])) { fx[k] = ux / L * q; fz[k] = uz / L * q; } }); } blur(fx, 3); blur(fz, 3);
  const bare = new Uint8Array(N * N); for (const b of F.solids) if (!SKIP.has(b.k) && b.k !== 'foot' && b.y0 - T.at(b.x, b.z) < 0.5) box(b.x0 - 0.2, b.x1 + 0.2, b.z0 - 0.2, b.z1 + 0.2, k => { bare[k] = 1; }); for (const t of F.things) if (t.k === 'floor' || t.k === 'flowers') box(t.x - t.w / 2 - 0.3, t.x + t.w / 2 + 0.3, t.z - t.d / 2 - 0.3, t.z + t.d / 2 + 0.3, k => { bare[k] = 1; }); // 床や石の下には草を生やさない
  for (const b of F.solids) { // 足もとの暗さ
    if (SKIP.has(b.k) || b.k === 'pave' || b.k === 'plaza' || b.k === 'pad') continue; const g = T.at(b.x, b.z), lift = b.y0 - g, tall = b.y1 - g; if (tall < 0.2) continue; const v = lift < 0.7 ? Math.min(1, tall / 1.4) : 0.72 / (1 + lift / 7);
    box(b.x0, b.x1, b.z0, b.z1, (k, x, z) => { const c = clamp((Math.min(b.x1, x + 0.25) - Math.max(b.x0, x - 0.25)) * 2, 0, 1) * clamp((Math.min(b.z1, z + 0.25) - Math.max(b.z0, z - 0.25)) * 2, 0, 1); A[k] = Math.max(A[k], v * c); });
  }
  for (const t of F.things) if (t.k === 'tree') { const r = (t.v === 'sugi' ? 3 : 3.8) * t.s, pine = t.v === 'dead' || t.v === 'palm' ? 0.2 : t.v === 'sakura' ? 0.5 : 1; disc(t.x, t.z, r, (k, d) => { A[k] = Math.max(A[k], 0.42 * (1 - d * d)); }); disc(t.x, t.z, r * 1.5, (k, d) => { R[k] = Math.min(1, R[k] + pine * (1 - d * d) * 0.85); }); } else if (t.k === 'roof' || t.k === 'gable') box(t.x - t.w / 2, t.x + t.w / 2, t.z - t.d / 2, t.z + t.d / 2, k => { A[k] = Math.max(A[k], 0.5); });
  B.set(A); blur(A, 1); blur(B, 4); blur(R, 2);
  const places = Object.entries(PLACES); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, x = at(i), z = at(j), y = H[k]; let g = 1; for (const [id, p] of places) { const d = gap(p, x, z); if (d < 6) g = Math.min(g, TURF[id] + (1 - TURF[id]) * sm(id === 'fort' ? 0 : -0.5, 6, d)); } const o = k * 4;
    const s = Math.hypot(H[i < N - 1 ? k + 1 : k] - H[i ? k - 1 : k], H[j < N - 1 ? k + N : k] - H[j ? k - N : k]); // 1m進むと何m上がるか。急な岩肌には草を生やさない
    C[o] = R[k] * 255; C[o + 1] = clamp(sm(0.95, 0.15, y) * 255 + (x > 30 && z > 104 ? sm(1.5, 0.7, y) * 200 : 0), 0, 255); C[o + 2] = clamp(1 - A[k] * 0.62 - B[k] * 0.5, 0.12, 1) * 255; C[o + 3] = bare[k] ? 0 : clamp(g - 0.35 * sm(0.62, 0.8, noise(x / 11 + 40, z / 11)), 0, 1) * sm(1, 0.62, s) * 255; W[o] = half(clamp(D[k], -50, 50)); W[o + 1] = half(S[k]); W[o + 2] = half(fx[k]); W[o + 3] = half(fz[k]);
  }
  // 夜の明かり。A=届く高さ（30cm きざみ）。部屋の明かり(w, d 付き)は壁の中だけを照らす
  const Q = new Float32Array(N * N * 3), c = new THREE.Color(), E = new Uint8Array(N * N * 4), G = new Float32Array(N * N); for (const [x, z, r, color, k, top, w, d] of lights) { c.set(color); const add = (o, q) => { Q[o * 3] += c.r * q; Q[o * 3 + 1] += c.g * q; Q[o * 3 + 2] += c.b * q; if (q > G[o]) { G[o] = q; E[o * 4 + 3] = clamp(top / 0.3, 4, 255); } }; w ? box(x - w, x + w, z - d, z + d, (o, a, b) => { const e = Math.hypot(a - x, b - z) / r; add(o, k / (1 + e * e * 1.6)); }) : disc(x, z, r, (o, e) => add(o, k * (1 - e * e) ** 2 / (1 + e * e * 5))); } for (let i = 0; i < N * N; i++) for (let q = 0; q < 3; q++) E[i * 4 + q] = Math.sqrt(clamp(Q[i * 3 + q] / 4, 0, 1)) * 255;
  const n = HALF * 2 + 1, Y = new Uint16Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) Y[j * n + i] = half(T.at((i + 0.5) / n * HALF * 2 - HALF, (j + 0.5) / n * HALF * 2 - HALF));
  const P = { tCtl: pic(C, N, THREE.RGBAFormat), tWay: pic(W, N, THREE.RGBAFormat, THREE.HalfFloatType), tLit: pic(E, N, THREE.RGBAFormat), tHgt: pic(Y, n, THREE.RedFormat, THREE.HalfFloatType) }; return { P, far: H, ao: (x, z) => C[(cell(z) * N + cell(x)) * 4 + 2] / 255, lit: (x, z) => { const o = (cell(z) * N + cell(x)) * 4; return [E[o], E[o + 1], E[o + 2]].map(v => (v / 255) ** 2 * 4); }, road: (x, z) => Math.abs(D[cell(z) * N + cell(x)]), turf: (x, z) => C[(cell(z) * N + cell(x)) * 4 + 3] / 255 };
}
// 当たらない外側の山。歩ける所の外まで、地面を続ける
export const beyond = (x, z) => { const o = Math.max(0, Math.abs(x) - HALF, Math.abs(z) - HALF), h = height(clamp(x, -300, 300), clamp(z, -300, 300)); return h < -3 ? -7 : h + sm(0, 120, o) * (16 + 46 * noise(x / 52 + 11, z / 52 + 5)) * sm(4, 18, h); };
export function landMesh(T, mat) {
  const { m, n, cell: c, H } = T, P = [], V = [], I = []; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const x = i * c - HALF, z = j * c - HALF, q = T.normal(x, z, 2); P.push(x, H[j * m + i], z); V.push(q.x, q.y, q.z); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * m + i, b = a + 1, d = a + m; I.push(a, d, b, b, d, d + 1); } // 当たり判定と同じ切り方（右手前と左奥を結ぶ）
  // 外側の山は 11m きざみの粗い格子。内側のふちは、歩ける地面の下へ少し潜り込ませて、すき間を隠す
  const e = HALF - 2, c0 = 12, k = 27, base = P.length / 3, C = i => Math.sign(i) * (Math.abs(i) <= c0 ? Math.abs(i) * e / c0 : e + (Math.abs(i) - c0) * 11), low = (x, z) => { let y = 99; for (const u of [-5.7, -2, 0, 2, 5.7]) for (const v of [-5.7, -2, 0, 2, 5.7]) y = Math.min(y, T.at(clamp(x + u, -HALF, HALF), clamp(z + v, -HALF, HALF))); return y - 0.4; }, Y = (x, z) => Math.max(Math.abs(x), Math.abs(z)) < e + 0.1 ? low(x, z) : beyond(x, z), w = k * 2 + 1;
  for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) { const x = C(i), z = C(j), a = new THREE.Vector3(beyond(x - 5, z) - beyond(x + 5, z), 10, beyond(x, z - 5) - beyond(x, z + 5)).normalize(); P.push(x, Math.min(Math.abs(i), Math.abs(j)) < c0 && Math.max(Math.abs(i), Math.abs(j)) < c0 ? 0 : Y(x, z), z); V.push(a.x, a.y, a.z); }
  for (let j = -k; j < k; j++) for (let i = -k; i < k; i++) { if (i >= -c0 && i < c0 && j >= -c0 && j < c0) continue; const a = base + (j + k) * w + i + k, b = a + 1, d = a + w; if (P[a * 3 + 1] < -5 && P[b * 3 + 1] < -5 && P[d * 3 + 1] < -5) continue; I.push(a, d, b, b, d, d + 1); }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(V, 3)); q.setIndex(I); const s = new THREE.Mesh(q, mat); s.receiveShadow = true; s.frustumCulled = false; s.renderOrder = 2; s.name = 'land'; return s;
}
// 高さ y のがけの表面が、どの z にあるか（北向きのがけ）
export const cliff = (T, x, y, z0 = -122) => { for (let z = z0; z > -HALF; z -= 0.25) if (T.at(x, z) >= y) return z; return -HALF; };
// 草。1株は細い葉4枚
export function grassMesh(count, span) {
  reseed(61); const g = new THREE.InstancedBufferGeometry(), P = [], I = []; for (let b = 0; b < 4; b++) { const a = b * 1.7 + 0.3, r = 0.05 + b * 0.035, x = Math.cos(a) * r, z = Math.sin(a) * r, w = 0.02 + 0.006 * (b % 2), h = 0.62 + b * 0.13, ox = Math.cos(a) * 0.2, oz = Math.sin(a) * 0.2, c = Math.cos(a + 1.57) * w, s = Math.sin(a + 1.57) * w, o = P.length / 3; P.push(x - c, 0, z - s, x + c, 0, z + s, x + ox * 0.35 - c * 0.8, h * 0.55, z + oz * 0.35 - s * 0.8, x + ox * 0.35 + c * 0.8, h * 0.55, z + oz * 0.35 + s * 0.8, x + ox, h, z + oz); I.push(o, o + 1, o + 3, o, o + 3, o + 2, o + 2, o + 3, o + 4); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(I); const S = new Float32Array(count * 3); for (let i = 0; i < count; i++) { S[i * 3] = rnd(); S[i * 3 + 1] = rnd(); S[i * 3 + 2] = rnd(0.02, 1); } g.setAttribute('seat', new THREE.InstancedBufferAttribute(S, 3)); g.instanceCount = count;
  const m = new THREE.Mesh(g, blades(span)); m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 1; m.name = 'grass'; return m;
}

