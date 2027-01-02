// 自分で作った物の見た目。全部を1つの形にまとめ、置いたときは後ろに足し、こわしたときだけ並べ直す。
// 材質と夜の明かりの地図は、オープンワールドの建物と同じものを使う。ここには、置く前の見本と、一覧に出す小さな絵もある。
import * as THREE from 'three';
import { Pile, ON, NIGHT } from './roam-parts.js';
import { board } from './roam-mat.js';
import { reseed } from './textures.js';
import { HALF } from './field.js';
import { PARTS, KEYS, HUES } from './craft.js';
import { CRAFT } from './config.js';

const PI = Math.PI, H = PI / 2, DARK = 0x5a4030, INK = 0x2a2420, GOLD = 0xe0b04a;
export const GLOW = [0xffb260, 0xfff2dc, 0xff5a3c, 0x4a9cff, 0x5affa0, 0xffd84a, 0xff7ac0, 0xa070ff]; // 光る部品の色。並びは HUES と同じ
const BLOOM = [0xffb8d0, 0xfff4f4, 0xf06a38, 0x8fb4e8, 0x8fd070, 0xffcf58, 0xff9ac4, 0x9a8a9c]; // 木の花と葉の色
const skin = c => c ? ['plaster', { c: HUES[c].c }] : ['wood', { c: HUES[0].c }], dark = o => ({ c: DARK, ...o });
// 壁の枠。両はしの柱は、となりの壁とぴったり重なる
const frame = (P, h = 3) => { for (const s of [-1, 1]) P.box('wood', 0.2, h, 0.2, s, h / 2, 0, dark({ along: 'y' })); P.box('wood', 1.82, 0.16, 0.17, 0, h - 0.08, 0, dark()); };
const leg = (P, p, w, d, x = 0, z = 0) => { if (p.leg > 0.03) P.box('ishi', w, p.leg, d, x, -p.leg / 2, z, { c: 0xcfc8bc, skip: 'Y' }); };
const MAKE = {
  box(P, p) { const [m, o] = skin(p.c); leg(P, p, 1.9, 1.9); P.box(m, 1.94, 1.72, 1.94, 0, 1, 0, { ...o, skip: 'yY' }); for (const y of [0.07, 1.93]) P.box('wood', 2, 0.14, 2, 0, y, 0, dark()); },
  slab(P, p) { const [m, o] = skin(p.c); leg(P, p, 1.9, 1.9); P.box(m, 1.94, 0.86, 1.94, 0, 0.43, 0, { ...o, skip: 'Y' }); P.box('wood', 2, 0.14, 2, 0, 0.93, 0, dark()); },
  stair(P, p) { const [m, o] = skin(p.c); leg(P, p, 1.9, 3.9); for (let i = 0; i < 10; i++) { const y = (i + 1) * 0.3, z = 1.8 - i * 0.4; P.box(m, 1.9, y - 0.06, 0.4, 0, (y - 0.06) / 2, z, { ...o, skip: i < 9 ? 'zyY' : 'yY' }); P.box('wood', 2, 0.07, 0.46, 0, y - 0.035, z + 0.03, dark({ along: 'x' })); } },
  floor(P, p) { const [m, o] = skin(p.c); leg(P, p, 1.9, 1.9); P.box(m, 2, 0.14, 2, 0, 0.13, 0, { ...o, along: 'x' }); for (const s of [-0.9, 0.9]) P.box('wood', 1.98, 0.08, 0.16, 0, 0.04, s, dark()); },
  wall(P, p) { const [m, o] = skin(p.c); leg(P, p, 2, 0.24); frame(P); P.box(m, 1.82, 2.7, 0.12, 0, 1.49, 0, { ...o, along: 'y', skip: 'xX' }); P.box('wood', 1.82, 0.16, 0.17, 0, 0.08, 0, dark()); },
  window(P, p) { const [m, o] = skin(p.c); leg(P, p, 2, 0.24); frame(P); P.box(m, 1.82, 0.9, 0.12, 0, 0.5, 0, { ...o, along: 'y' }); P.box(m, 1.82, 0.72, 0.12, 0, 2.5, 0, { ...o, along: 'y' }); for (const s of [-1, 1]) P.box(m, 0.24, 1.2, 0.12, s * 0.81, 1.6, 0, { ...o, along: 'y' }); for (const y of [1, 2.16]) P.box('wood', 1.5, 0.1, 0.18, 0, y, 0, dark()); for (const x of [-0.66, -0.22, 0.22, 0.66]) P.box('wood', 0.05, 1.1, 0.05, x, 1.6, 0, dark({ fine: 0 })); P.box('wood', 1.4, 0.05, 0.05, 0, 1.6, 0, dark()); },
  door(P, p) { const [m, o] = skin(p.c); leg(P, p, 0.24, 0.24, -1); leg(P, p, 0.24, 0.24, 1); frame(P); P.box(m, 1.82, 0.44, 0.12, 0, 2.62, 0, { ...o, along: 'x' }); P.box('wood', 1.82, 0.1, 0.18, 0, 2.38, 0, dark()); for (let i = 0; i < 4; i++) P.box('cloth', 0.4, 0.42, 0.03, (i - 1.5) * 0.43, 2.12, 0, { c: p.c ? HUES[p.c].c : 0x2f5f9e, rx: (i % 2 ? 1 : -1) * 0.05 }); },
  fence(P, p) { const [m, o] = skin(p.c); for (const s of [-1, 1]) { P.box('wood', 0.16, 1.08 + p.leg, 0.16, s, (1.08 - p.leg) / 2, 0, dark({ along: 'y' })); } for (const y of [0.34, 0.78]) P.box(m, 1.84, 0.1, 0.06, 0, y, 0, { ...o, along: 'x' }); for (let i = 0; i < 5; i++) P.box(m, 0.16, 0.86, 0.05, (i - 2) * 0.36, 0.5, 0.04, { ...o, along: 'y' }); },
  lamp(P, p) { const c = GLOW[p.c]; P.cyl('stone', 0.2, 0.26, 0.2, 0, 0, 0, 8, { c: 0xb8b0a4 }); P.box('wood', 0.11, 2.3, 0.11, 0, 1.15, 0, dark({ along: 'y' })); P.cyl('glow', 0.2, 0.2, 0.44, 0, 2.06, 0, 10, { c, g: NIGHT(2.1), k: 0.85 }); for (const [y, r] of [[1.82, 0.17], [2.31, 0.17]]) P.cyl('dark', r, r, 0.07, 0, y, 0, 10, { c: INK }); for (const y of [1.95, 2.06, 2.17]) P.cyl('dark', 0.208, 0.208, 0.012, 0, y, 0, 10, { c: INK, open: true }); P.cyl('copper', 0.05, 0.4, 0.2, 0, 2.47, 0, 4, { c: 0x6f8f84, ry: PI / 4 }); },
  neon(P, p) { const c = GLOW[p.c]; P.box('glow', 2, 0.07, 0.07, 0, 0.1, 0, { c, g: ON(1.9) }); for (const x of [-0.9, 0, 0.9]) P.box('metal', 0.06, 0.1, 0.12, x, 0.05, 0, { c: 0x4a4a54 }); },
  sign(P, p, V) { const [m, o] = skin(p.c); for (const s of [-0.8, 0.8]) P.box('wood', 0.12, 1.9 + p.leg, 0.12, s, (1.9 - p.leg) / 2, 0, dark({ along: 'y' })); P.box(m, 1.9, 0.72, 0.16, 0, 1.45, 0, { ...o, along: 'x' }); for (const y of [1.06, 1.84]) P.box('wood', 2, 0.08, 0.22, 0, y, 0, dark()); const s = V.word(p.t); P.sign(s, 1.78, 0.594, 0, 1.45, 0, { both: true, gap: 0.088, c: [2, 3, 4, 7].includes(p.c) ? 0xfff6e4 : 0x2a1c14 }); },
  bench(P, p) { const [m, o] = skin(p.c); for (const z of [-0.2, 0, 0.2]) P.box(m, 1.8, 0.07, 0.17, 0, 0.45, z, { ...o, along: 'x' }); for (const s of [-0.68, 0.68]) P.box('wood', 0.12, 0.42, 0.52, s, 0.21, 0, dark({ along: 'z' })); },
  tree(P, p) { const c = { c: 0x7a5a50 }; P.cyl('bark', 0.13, 0.24, 2.2, 0, 1, 0, 7, c); for (const [a, r, y] of [[0.4, 0.9, 2.9], [2.4, 1, 3.1], [4.5, 0.85, 2.8]]) { P.tube('bark', [[0, 1.9, 0], [Math.sin(a) * r * 0.4, 2.4, Math.cos(a) * r * 0.4], [Math.sin(a) * r, y, Math.cos(a) * r]], 0.06, c, 2, 4); P.clump('sakura', Math.sin(a) * r, y + 0.3, Math.cos(a) * r, 1, 0.62, 1, 13, 1.1, [BLOOM[p.c]]); } P.clump('sakura', 0, 3.7, 0, 1.05, 0.6, 1.05, 12, 1.1, [BLOOM[p.c]]); },
  flag(P, p) { const c = HUES[p.c || 3].c; P.cyl('stone', 0.24, 0.3, 0.24, 0, 0.02, 0, 8, { c: 0xb8b0a4 }); P.cyl('paint', 0.04, 0.05, 4, 0, 2, 0, 7, { c: 0xe8e2d4 }); P.ball('gold', 0.09, 0, 4.05, 0, 8, { c: GOLD }); P.box('paint', 0.7, 0.04, 0.04, 0.34, 3.86, 0, { c: 0xe8e2d4 }); P.box('cloth', 0.62, 2.5, 0.025, 0.37, 2.58, 0, { c }); for (const [y, s] of [[3.3, 0.24], [2.7, 0.3], [2.1, 0.24]]) P.box('cloth', s, s, 0.034, 0.37, y, 0, { c: 0xfff6e4, rz: PI / 4 }); },
};
// 頂点の入れ物。[名前, 1頂点の数, 型, 正規化]
const ATTR = [['position', 3, Float32Array, false, 'P'], ['normal4', 4, Int8Array, true, 'N'], ['uv', 2, Float32Array, false, 'U'], ['tone', 4, Uint8Array, true, 'C'], ['skin', 4, Uint8Array, false, 'M']];
class Bag {
  constructor(group, kind, shadow) { this.kind = kind; this.cv = this.ci = 0; this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()); Object.assign(this.mesh, { castShadow: shadow, receiveShadow: shadow, visible: false, matrixAutoUpdate: false, name: 'craft-' + kind }); group.add(this.mesh); }
  grow(v, i, keep) { // 足りなくなったら倍の大きさで作り直す
    const g = new THREE.BufferGeometry(), old = this.mesh.geometry; this.cv = Math.max(v, this.cv * 2, 1024); this.ci = Math.max(i, this.ci * 2, 1536); for (const [k, n, T, norm] of ATTR) { const A = new T(this.cv * n); if (keep && old.attributes[k]) A.set(old.attributes[k].array); g.setAttribute(k, new THREE.BufferAttribute(A, n, norm)); } g.setAttribute('normal', g.attributes.normal4); const I = new Uint32Array(this.ci); if (keep && old.index) I.set(old.index.array); g.setIndex(new THREE.BufferAttribute(I, 1)); g.boundingSphere = new THREE.Sphere(); old.dispose(); this.mesh.geometry = g;
  }
  write(pots, from = false) { // from=後ろに足すだけ
    if (!from) this.v = this.i = 0; let v = this.v, i = this.i; for (const p of pots) { v += p.n; i += p.I.length; } if (!i) { this.mesh.visible = false; return; } if (v > this.cv || i > this.ci) this.grow(v, i, from); const g = this.mesh.geometry, v0 = this.v, i0 = this.i;
    for (const p of pots) { for (const [k, n, , , s] of ATTR) g.attributes[k].array.set(p[s], this.v * n); const I = g.index.array; for (let q = 0; q < p.I.length; q++) I[this.i + q] = p.I[q] + this.v; this.v += p.n; this.i += p.I.length; }
    for (const [k, n] of ATTR) { const a = g.attributes[k]; a.clearUpdateRanges(); if (this.v > v0) a.addUpdateRange(v0 * n, (this.v - v0) * n); a.needsUpdate = true; } g.index.clearUpdateRanges(); if (this.i > i0) g.index.addUpdateRange(i0, this.i - i0); g.index.needsUpdate = true; g.setDrawRange(0, this.i); this.mesh.visible = this.i > 0;
  }
}
// 看板の文字。1枚の絵を 24 に分けて使う
class Words {
  constructor() { const c = this.cv = document.createElement('canvas'); c.width = 1024; c.height = 920; this.g = c.getContext('2d'); this.t = new THREE.CanvasTexture(c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 4; this.seats = new Map(); }
  get(t) {
    let n = this.seats.get(t); if (n === undefined) { const used = new Set(this.seats.values()); for (n = 0; used.has(n) && n < 23;) n++; this.seats.set(t, n); this.draw(t, n); } const x = n % 3, y = Math.floor(n / 3), m = 2; return { u0: (x * 341 + m) / 1024, u1: (x * 341 + 341 - m) / 1024, v1: 1 - (y * 115 + m) / 920, v0: 1 - (y * 115 + 113) / 920, r: 1 };
  }
  keep(L) { const S = new Set(L); for (const t of [...this.seats.keys()]) if (!S.has(t)) this.seats.delete(t); }
  draw(t, n) { const g = this.g, x = n % 3 * 341, y = Math.floor(n / 3) * 115; g.save(); g.beginPath(); g.rect(x, y, 341, 115); g.clip(); g.clearRect(x, y, 341, 115); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; let p = 84; do g.font = `900 ${p}px "Hiragino Sans","Yu Gothic","Noto Sans JP","Noto Sans CJK JP",sans-serif`; while (g.measureText(t).width > 318 && (p -= 2) > 20); g.fillText(t, x + 170, y + 62); g.restore(); this.t.needsUpdate = true; }
}
const COL = new THREE.Color(), MX = new THREE.Matrix4(), Q0 = new THREE.Quaternion(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), N = HALF * 4; // N=明かりの地図の1辺のます数（50cm）
const cell = v => Math.max(0, Math.min(N - 1, Math.floor((v + HALF) * 2)));
export class CraftView {
  constructor(scene) {
    this.g = new THREE.Group(); scene.add(this.g); this.bags = { solid: new Bag(this.g, 'solid', true), leaf: new Bag(this.g, 'leaf', true), sign: new Bag(this.g, 'sign', false) }; this.bags.sign.mesh.renderOrder = this.bags.leaf.mesh.renderOrder = 1; this.parts = new Map(); this.ver = -1; this.craft = null; this.world = null; this.kits = {};
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color() }, t: { value: 0 } }, vertexShader: 'varying vec2 u;varying vec3 s;void main(){vec3 k=vec3(length(instanceMatrix[0]),length(instanceMatrix[1]),length(instanceMatrix[2]));u=uv;s=abs(normal.x)>.5?vec3(k.z,k.y,0.):abs(normal.y)>.5?vec3(k.x,k.z,0.):vec3(k.x,k.y,0.);gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;varying vec3 s;uniform vec3 c;uniform float t;void main(){vec2 e=min(u,1.-u)*s.xy;float l=smoothstep(.06,.03,min(e.x,e.y));gl_FragColor=vec4(c*(.75+.9*l),.2+.06*sin(t*5.)+.6*l);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    this.ghost = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), m, 16); this.ghost.frustumCulled = false; this.ghost.visible = false; this.ghost.renderOrder = 10; this.g.add(this.ghost);
  }
  word(t) { this.words ||= new Words(); return this.words.get(t); }
  // 1つ分の形。作ったら、こわすまで取っておく
  make(p) { const P = new Pile(this.T, 5000, 10000, null), y = Math.round(p.x * 73 + p.z * 31 + p.q[3]); reseed(Math.abs(y) % 9973 + 1); P.at(p.x, p.y, p.z, p.r * H); MAKE[p.k](P, p, this); const o = {}; for (const [id, q] of P.pots) { const k = id.split(',')[0]; o[k] = q; } return o; }
  clear() { this.craft = null; this.ver = -1; this.parts.clear(); this.g.visible = false; this.show(null); }
  // 置いた物が変わったときだけ、形と明かりを作り直す
  sync(craft, world) {
    const W = this.world !== world.chart; if (craft === this.craft && craft.ver === this.ver && !W) return; const L = craft.list, n = L.length, old = this.parts, more = craft === this.craft && !W && n === old.size + 1 && craft.ver === this.ver + 1 && !old.has(L[n - 1]); this.T = craft.S.map.terrain;
    if (this.words && !more) this.words.keep(L.map(p => p.t).filter(Boolean)); const M = this.parts = more ? old : new Map(); for (const p of more ? [L[n - 1]] : L) M.set(p, old.get(p) || this.make(p));
    for (const [k, B] of Object.entries(this.bags)) { const pots = (more ? [L[n - 1]] : L).map(p => M.get(p)[k]).filter(Boolean); if (!more || pots.length) B.write(pots, more); }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (const { box: b } of L) { x0 = Math.min(x0, b.x0); x1 = Math.max(x1, b.x1); y0 = Math.min(y0, b.y0); y1 = Math.max(y1, b.y1); z0 = Math.min(z0, b.z0); z1 = Math.max(z1, b.z1); } for (const B of Object.values(this.bags)) B.mesh.geometry.boundingSphere?.set(P3.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y1 - y0 + 4, z1 - z0) / 2 + 2);
    const p = more && L[n - 1]; if (!p || p.P.light || p.leg || p.y < this.T.at(p.x, p.z) + 0.4) this.light(L, world.chart); this.craft = craft; this.ver = craft.ver; this.world = world.chart;
  }
  // 夜の明かりと、床の下の草を、土地の地図に書き足す。変わったますだけ元に戻してから書く
  light(L, chart) {
    const E = chart.P.tLit, C = chart.P.tCtl, e = E.image.data, c = C.image.data; if (this.world !== chart || !this.e0) { if (!L.length) { this.e0 = null; return; } this.e0 = e.slice(); this.c0 = c.slice(); this.lit = new Set(); this.bare = new Set(); } const had = this.lit.size + this.bare.size, T = this.T;
    for (const o of this.lit) for (let q = o * 4; q < o * 4 + 4; q++) e[q] = this.e0[q]; for (const o of this.bare) for (let q = o * 4; q < o * 4 + 4; q++) c[q] = this.c0[q]; this.lit.clear(); this.bare.clear();
    for (const p of L) {
      if (p.P.light) { const [r, col, k, top] = p.P.light; COL.set(GLOW[p.c]); const hi = (p.y + top - T.at(p.x, p.z)) / 0.3; for (let j = cell(p.z - r); j <= cell(p.z + r); j++) for (let i = cell(p.x - r); i <= cell(p.x + r); i++) { const d = Math.hypot((i + 0.5) / 2 - HALF - p.x, (j + 0.5) / 2 - HALF - p.z) / r; if (d >= 1) continue; const o = j * N + i, v = k * (1 - d * d) ** 2 / (1 + d * d * 5), q = o * 4; this.lit.add(o); for (const [n, h] of [[0, COL.r], [1, COL.g], [2, COL.b]]) e[q + n] = Math.sqrt(Math.min(1, (e[q + n] / 255) ** 2 + h * v / 4)) * 255; e[q + 3] = Math.max(e[q + 3], Math.min(255, hi)); } }
      if (p.leg || p.y < T.at(p.x, p.z) + 0.4) { const b = p.box, m = p.P.thin ? 0.25 : 0; for (let j = cell(b.z0 - m + 0.01); j <= cell(b.z1 + m - 0.01); j++) for (let i = cell(b.x0 - m + 0.01); i <= cell(b.x1 + m - 0.01); i++) { const o = j * N + i, q = o * 4; this.bare.add(o); c[q + 3] = 0; if (!p.P.flat) c[q + 2] = Math.min(c[q + 2], 120); } }
    }
    if (had || this.lit.size) E.needsUpdate = true; if (had || this.bare.size) C.needsUpdate = true;
  }
  // 置く前の見本。ok=置ける kill=こわす物を示す
  show(p, ok, kill) { const G = this.ghost; G.visible = !!p; if (!p) return; G.material.uniforms.c.value.set(kill ? 0xff6a3a : ok ? 0x48d8ff : 0xff4a3a); const L = this.seen === p ? null : this.shape(p); this.seen = p; if (!L) return; G.count = Math.min(16, L.length); for (let i = 0; i < G.count; i++) { const b = L[i], e = kill ? 0.04 : 0; G.setMatrixAt(i, MX.compose(P3.set(b.x, (b.y0 + b.y1) / 2, b.z), Q0, S3.set(b.w + e, b.y1 - b.y0 + e, b.d + e))); } G.instanceMatrix.needsUpdate = true; }
  shape(p) { const L = p.P.solid?.length ? this.craft.boxes(p) : []; return L.length && p.k !== 'tree' && p.k !== 'flag' && p.k !== 'lamp' ? L : [p.box]; }
  update(time, sim, world) {
    const on = !!sim.craft && !!world.chart; this.g.visible = on; if (!on) return; world.built = sim.craft; this.sync(sim.craft, world); const low = world.lite || !world.rich; this.bags.solid.mesh.material = world.now.solid; this.bags.leaf.mesh.material = world.now.leaf; if (this.words) { if (this.kits.t !== this.words.t) this.kits = { t: this.words.t }; this.bags.sign.mesh.material = this.kits[low] ||= board(low, this.words.t); } this.ghost.material.uniforms.t.value = time % 1000;
  }
}

// 一覧に出す小さな絵。部品を斜め上から見た形で描く
const ICON = {
  lamp: [[0, 0, 0, 0.3, 0.2, 0.3, 0x9a948a], [0, 0.2, 0, 0.14, 1.5, 0.14, DARK], [0, 1.7, 0, 0.62, 0.8, 0.62, 'glow'], [0, 2.5, 0, 0.9, 0.2, 0.9, 0x6f8f84]], neon: [[0, 0.5, 0, 2.6, 0.26, 0.26, 'glow']], sign: [[-0.8, 0, 0, 0.16, 1, 0.16, DARK], [0.8, 0, 0, 0.16, 1, 0.16, DARK], [0, 1, 0, 2.2, 1, 0.2, 0]],
  tree: [[0, 0, 0, 0.36, 1.6, 0.36, 0x7a5a50], [0, 1.5, 0, 2, 1.2, 2, 'leaf'], [0, 2.7, 0, 1.2, 0.6, 1.2, 'leaf']], flag: [[0, 0, 0, 0.14, 3.4, 0.14, 0xe8e2d4], [0.5, 1.1, 0, 0.9, 2.2, 0.08, 0]], bench: [[-0.6, 0, 0, 0.16, 0.5, 0.6, DARK], [0.6, 0, 0, 0.16, 0.5, 0.6, DARK], [0, 0.5, 0, 2, 0.18, 0.8, 0]], floor: [[0, 0, 0, 2.2, 0.24, 2.2, 0]],
  fence: [[-0.9, 0, 0, 0.2, 1.2, 0.2, DARK], [0, 0.3, 0, 1.7, 0.2, 0.1, 0], [0, 0.8, 0, 1.7, 0.2, 0.1, 0], [0.9, 0, 0, 0.2, 1.2, 0.2, DARK]],
};
export function thumb(cv, k, c) {
  const g = cv.getContext('2d'), L = (ICON[k] || (PARTS[k].solid || [[0, 0, 0, ...PARTS[k].hull]]).map(b => [...b, 0])).slice(), a = 0.866, W = cv.width, HH = cv.height; let x0 = 9, x1 = -9, y0 = 9, y1 = -9; const P = (x, y, z) => [(x - z) * a, (x + z) * 0.42 - y]; for (const [x, y, z, w, h, d] of L) for (const i of [-1, 1]) for (const j of [0, 1]) for (const q of [-1, 1]) { const [u, v] = P(x + i * w / 2, y + j * h, z + q * d / 2); x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
  const s = Math.min((W - 6) / (x1 - x0), (HH - 6) / (y1 - y0)), at = (x, y, z) => { const [u, v] = P(x, y, z); return [W / 2 + (u - (x0 + x1) / 2) * s, HH / 2 + (v - (y0 + y1) / 2) * s]; }; g.clearRect(0, 0, W, HH); L.sort((p, q) => p[0] + p[2] - q[0] - q[2] || p[1] - q[1]);
  for (const [x, y, z, w, h, d, q] of L) { const hue = q === 'glow' ? GLOW[c] : q === 'leaf' ? BLOOM[c] : q || HUES[k === 'flag' && !c ? 3 : c].c, [X0, X1, Y0, Y1, Z0, Z1] = [x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2], face = (m, ...L) => { COL.set(hue); g.fillStyle = `rgb(${[COL.r, COL.g, COL.b].map(v => Math.round(Math.min(1, Math.pow(v, 1 / 2.2) * m) * 255)).join()})`; g.beginPath(); L.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...at(...p))); g.closePath(); g.fill(); }; face(1.08, [X0, Y1, Z0], [X1, Y1, Z0], [X1, Y1, Z1], [X0, Y1, Z1]); face(q === 'glow' ? 1 : 0.86, [X0, Y0, Z1], [X1, Y0, Z1], [X1, Y1, Z1], [X0, Y1, Z1]); face(q === 'glow' ? 0.94 : 0.66, [X1, Y0, Z0], [X1, Y0, Z1], [X1, Y1, Z1], [X1, Y1, Z0]); }
}
