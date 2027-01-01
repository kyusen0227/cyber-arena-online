// すみの暗さ。ステージの箱をます目に写してぼかし、「まわりがどれだけふさがれているか」を立体の表にしておく。
// 描くときは、面から少し離れた点で表を1回読むだけなので、影を描かない軽い画質でも使える。
// 同じ所で、広い色むら、すみの汚れ、近くで見たときの細かい凹凸も付ける。
import * as THREE from 'three';

const CELL = 0.35, OFF = 0.3; // ますの大きさと、面から離す距離(m)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 幅 2r+1 の移動平均を2回。a は1列分の入れ物
function blur(f, n, stride, count, starts, r) {
  const t = new Float32Array(n), w = 1 / (2 * r + 1);
  for (let s = 0; s < count; s++) for (let pass = 0, o = starts(s); pass < 2; pass++) {
    let sum = 0; for (let i = -r; i <= r; i++) sum += f[o + clamp(i, 0, n - 1) * stride];
    for (let i = 0; i < n; i++) { t[i] = sum * w; sum += f[o + Math.min(n - 1, i + r + 1) * stride] - f[o + Math.max(0, i - r) * stride]; }
    for (let i = 0; i < n; i++) f[o + i * stride] = t[i];
  }
}
export function bakeAO(solids, bounds) {
  const ox = -bounds.x - 1.4, oz = -bounds.z - 1.4, oy = -CELL * 4, nx = Math.ceil(-ox * 2 / CELL), nz = Math.ceil(-oz * 2 / CELL), ny = 28, L = nx * ny, N = L * nz, F = new Float32Array(N);
  const cover = (a, b, o, i) => Math.max(0, Math.min(b, o + (i + 1) * CELL) - Math.max(a, o + i * CELL)) / CELL;
  for (let z = 0; z < nz; z++) for (let y = 0; y < 4; y++) F.fill(1, z * L + y * nx, z * L + y * nx + nx); // 地面より下
  for (const b of solids) {
    if (b.air || b.k === 'bound') continue; const r = (a, c, o, n) => [clamp(Math.floor((a - o) / CELL), 0, n), clamp(Math.ceil((c - o) / CELL), 0, n)], [x0, x1] = r(b.x0, b.x1, ox, nx), [y0, y1] = r(b.y0, b.y1, oy, ny), [z0, z1] = r(b.z0, b.z1, oz, nz);
    for (let z = z0; z < z1; z++) { const cz = cover(b.z0, b.z1, oz, z); for (let y = y0; y < y1; y++) { const c = cz * cover(b.y0, b.y1, oy, y); for (let x = x0; x < x1; x++) { const i = z * L + y * nx + x; F[i] = Math.min(1, F[i] + c * cover(b.x0, b.x1, ox, x)); } } }
  }
  const G = F.slice(), line = f => r => { blur(f, nx, 1, ny * nz, s => s * nx, r); blur(f, ny, nx, nx * nz, s => Math.floor(s / nx) * L + s % nx, r); blur(f, nz, L, L, s => s, r); }; line(F)(1); line(G)(3);
  // 何もない平らな床の上で読める値。これを差し引くと、開けた所がちょうど0になる
  const base = [1, 3].map(r => { const q = new Float32Array(64); q.fill(1, 0, 32); blur(q, 64, 1, 1, () => 0, r); const t = 32 + OFF / CELL - 0.5, i = Math.floor(t); return q[i] + (q[i + 1] - q[i]) * (t - i); });
  const data = new Uint8Array(N * 2); for (let i = 0; i < N; i++) { data[i * 2] = F[i] * 255; data[i * 2 + 1] = G[i] * 255; }
  // 描くときと同じく、まわりの8ますをなめらかにつないで読む
  const near = (x, y, z) => { const g = [[x, ox, nx], [y, oy, ny], [z, oz, nz]].map(([v, o, n]) => { const t = clamp((v - o) / CELL - 0.5, 0, n - 1.001); return [Math.floor(t), t % 1]; }), r = [0, 0]; for (let k = 0; k < 8; k++) { let w = 1; const q = g.map(([c, f], a) => { const h = k >> a & 1; w *= h ? f : 1 - f; return c + h; }), i = q[2] * L + q[1] * nx + q[0]; r[0] += F[i] * w; r[1] += G[i] * w; } return r; };
  return { data, nx, ny, nz, base, origin: [ox, oy, oz], size: [nx * CELL, ny * CELL, nz * CELL],
    at(x, y, z, ax, ay, az) { const [a, b] = near(x + ax * OFF, y + ay * OFF, z + az * OFF); return clamp(1 - Math.max(0, a - base[0]) * K[0] - Math.max(0, b - base[1]) * K[1], 0.16, 1); } };
}
const K = [0.95, 0.75];

// 表示中のステージの表。全部の材質で共有し、ステージを切り替えたら中身だけを替える
const U = { aoT: { value: null }, aoO: { value: new THREE.Vector3() }, aoS: { value: new THREE.Vector3(1, 1, 1) }, aoB: { value: new THREE.Vector2() }, aoK: { value: 0 }, aoG: { value: null }, aoD: { value: 1 }, aoC: { value: new THREE.Color(0.3, 0.25, 0.2) } };
export function aoTexture(b) { const t = new THREE.Data3DTexture(b.data, b.nx, b.ny, b.nz); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return { t, b }; }
export function useAO({ t, b }, grime) { U.aoT.value = t; U.aoO.value.fromArray(b.origin); U.aoS.value.fromArray(b.size); U.aoB.value.fromArray(b.base); U.aoK.value = 1; U.aoC.value.set(grime); }
export const aoDetail = on => { U.aoD.value = on ? 1 : 0; };

// 細かい凹凸。RG=傾き B=濃淡
function grain() {
  const n = 256, h = new Float32Array(n * n); let s = 11; const R = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (const [k, a] of [[8, 0.5], [32, 0.3], [128, 0.35]]) { const g = Array.from({ length: k * k }, R), m = n / k; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / m, v = y / m, i = u | 0, j = v | 0, f = u - i, e = v - j, q = (a, b) => g[(b % k) * k + a % k]; h[y * n + x] += a * ((q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - e) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * e); } }
  for (let i = 0; i < 420; i++) { const x = R() * n | 0, y = R() * n | 0, r = 1 + R() * 2; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) if (a * a + b * b <= r * r) h[((y + b + n) % n) * n + (x + a + n) % n] -= 0.35; } // 小さなあばた
  const d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = (a, b) => h[((b + n) % n) * n + (a + n) % n], i = (y * n + x) * 4; d[i] = clamp(128 + (q(x - 1, y) - q(x + 1, y)) * 260, 0, 255); d[i + 1] = clamp(128 + (q(x, y - 1) - q(x, y + 1)) * 260, 0, 255); d[i + 2] = clamp(h[y * n + x] * 220, 0, 255); d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return t;
}
// 材質に、すみの暗さを読む処理を足す。surface=床や壁(汚れと凹凸も付ける)
// bump=細かい凹凸の強さ。塗った鉄板では弱くする
export function withAO(m, surface, bump = 1) {
  U.aoG.value ||= grain(); const prev = m.onBeforeCompile, key = 'ao' + (surface ? bump : 0) + prev.toString().length;
  m.onBeforeCompile = (s, r) => {
    prev.call(m, s, r); Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAo;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvAo=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vAo;uniform highp sampler3D aoT;uniform vec3 aoO,aoS,aoC;uniform vec2 aoB;uniform float aoK,aoD;uniform sampler2D aoG;float aoV;vec3 aoGr;
float aoRead(vec3 n){vec3 q=(vAo+n*${OFF}-aoO)/aoS;vec3 e=min(q,1.-q);if(min(e.x,min(e.y,e.z))<0.)return 1.;vec2 o=max(texture(aoT,q).rg-aoB,0.);return clamp(1.-(o.r*${K[0]}+o.g*${K[1]})*aoK,.16,1.);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 aoN0=inverseTransformDirection(normalize(vNormal),viewMatrix);aoV=aoRead(aoN0);aoGr=vec3(.5);${surface ? `
{float m=.5,e=.5;vec2 p=abs(aoN0.y)>.6?vAo.xz:vec2(vAo.x+vAo.z,vAo.y);if(aoD>.5){m=clamp((texture2D(aoG,p*.037).b-.5)*1.7+.5,0.,1.);e=texture2D(aoG,p*.21+.3).b;}
diffuseColor.rgb*=.86+.28*m;float g=(1.-aoV)*smoothstep(.15,.75,e*.6+m*.55);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*aoC*1.5,g*.75);
if(aoD>.5){aoGr=texture2D(aoG,p*1.35).rgb;float f=smoothstep(13.,3.,length(vViewPosition));diffuseColor.rgb*=1.+(aoGr.b-.5)*${(0.34 * bump).toFixed(3)}*f;aoGr.xy=(aoGr.xy-.5)*f;}else aoGr.xy=vec2(0.);}` : ''}`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=aoV;reflectedLight.indirectSpecular*=mix(aoV,1.,.25);reflectedLight.directDiffuse*=mix(1.,aoV,.35);');
    if (surface) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n#ifdef USE_NORMALMAP_TANGENTSPACE\nnormal=normalize(normal+tbn*vec3(aoGr.xy*${(0.75 * bump).toFixed(3)},0.));\n#endif`);
  };
  m.customProgramCacheKey = () => key + prev.toString(); return m;
}
