// オープンワールド「ネオンフロンティア」の土地。地面の高さ、道、川、建物の当たり判定、木や岩の置き場所を持つ。
// 見た目は stage-roam.js。x は東、z は南が正。画面には依存しない。
import { Terrain } from './terrain.js';
import { Physics } from './physics.js';

export const HALF = 140, WATER = -0.7; // 中心から端までの広さと、水面の高さ
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
export const sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rough = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
// なめらかな凹凸。0〜1
export const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z); let f = x - i, e = z - j; f = f * f * (3 - 2 * f); e = e * e * (3 - 2 * e); return mix(mix(rough(i, j), rough(i + 1, j), f), mix(rough(i, j + 1), rough(i + 1, j + 1), f), e); };

// 場所。w,d=平らにする広さ y=床の高さ blend=まわりの地面とのつなぎの幅
export const PLACES = {
  town: { name: 'ネオンタウン', x: 6, z: 20, w: 66, d: 54, y: 1, blend: 12 },
  bridge: { name: '西の橋', x: -62, z: 2, w: 26, d: 30, y: 1.4, blend: 12 },
  wind: { name: '風の丘', x: -82, z: 78, r: 21, y: 10, blend: 32 },
  port: { name: 'みなと', x: 100, z: 66, w: 44, d: 60, y: 0.8, blend: 10 },
  power: { name: '発電所', x: 98, z: -10, w: 46, d: 40, y: 2.4, blend: 14 },
  shrine: { name: '奥の宮', x: -84, z: -80, r: 23, y: 12, blend: 32 },
  fort: { name: '赤の砦', x: 82, z: -86, w: 64, d: 52, y: 8.5, blend: 6 },
  tower: { name: '展望塔', x: -4, z: -62, r: 10, y: 3.4, blend: 16 },
  ship: { name: '墜落した船', x: 24, z: -110, w: 40, d: 16, y: 3, blend: 14 },
  farm: { name: 'ひまわり農場', x: -22, z: 96, w: 50, d: 34, y: 1.8, blend: 14 },
  camp: { name: '森の野営地', x: -106, z: -14, r: 10, y: 3.2, blend: 12 },
  ring: { name: '石の輪', x: 62, z: 24, r: 10, y: 2.6, blend: 12 },
  beach: { name: '白い浜', x: 64, z: 116, w: 40, d: 10, y: 0.5, blend: 12 },
  fall: { name: '北の滝', x: -41, z: -122, r: 8, y: -1, blend: 6 },
  strip: { name: 'みなとの滑走路', x: 103, z: 23.5, w: 52, d: 21, y: 1.2, blend: 8 },
};
// 川。滝から海まで。[x, z, 水面の幅の半分]
export const RIVER = [[-41, -124, 5], [-38, -104, 4.5], [-46, -74, 4.5], [-40, -38, 5], [-44, -16, 5], [-44, 20, 5], [-38, 42, 5], [-22, 58, 5], [6, 63, 5], [36, 68, 5.5], [58, 88, 6], [84, 112, 9], [104, 150, 18]];
// 道。[x, z] か [x, z, 高さ]。高さがなければ、もとの地面に合わせる
export const ROADS = [
  { w: 3.6, p: [[-27, 2, 1.2], [-34, 2, 1.6], [-54, 2, 1.6], [-62, 2, 1.4], [-76, 4], [-90, 18], [-92, 40], [-84, 58, 8]] }, // 街→西の橋→風の丘
  { w: 3, p: [[-76, 4], [-88, -12], [-96, -34], [-84, -50, 7.5], [-82, -58, 11]] }, // →奥の宮
  { w: 3.6, p: [[6, -7, 1], [4, -24], [-2, -44], [-4, -54, 3.4]] }, // 街→展望塔
  { w: 3, p: [[-4, -70, 3.4], [6, -88], [14, -102, 3]] }, // →墜落した船
  { w: 3.6, p: [[39, 20, 1], [52, 10], [64, 2], [76, -6, 2.4]] }, // 街→発電所
  { w: 3.6, p: [[88, -30, 2.4], [87, -42, 4.2], [82, -58, 8.5], [82, -66, 8.5]] }, // 発電所→赤の砦
  { w: 3.6, p: [[39, 30, 1], [56, 44], [70, 52], [79, 58, 0.8]] }, // 街→みなと
  { w: 3, p: [[86, 36, 0.8], [84, 31, 1.2]] }, // みなと→滑走路
  { w: 3, p: [[78, 20, 1.2], [70, 11], [64, 2]] }, // 滑走路→発電所への道
  { w: 3, p: [[6, 47, 1], [6, 55, 1.6], [6, 71, 1.6], [0, 80], [-4, 86, 1.8]] }, // 街→南の橋→農場
  { w: 2.6, p: [[6, 71, 1.6], [26, 88], [46, 106], [58, 114, 0.5]] }, // →白い浜
  { w: 2.6, p: [[-47, 90, 1.8], [-57, 86, 5.2], [-67, 80, 9.6]] }, // 農場→風の丘
];
// 折れ線までの距離 d と、その場所 (線の番号 i と割合 t)
export function nearLine(L, x, z) {
  let d = Infinity, i = 0, t = 0; for (let k = 0; k < L.length - 1; k++) { const [ax, az] = L[k], [bx, bz] = L[k + 1], ux = bx - ax, uz = bz - az, q = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz), 0, 1), e = Math.hypot(x - ax - ux * q, z - az - uz * q); if (e < d) { d = e; i = k; t = q; } } return { d, i, t };
}
// 場所のふちまでの距離。中なら 0
export const gap = (p, x, z) => p.r ? Math.max(0, Math.hypot(x - p.x, z - p.z) - p.r) : Math.hypot(Math.max(0, Math.abs(x - p.x) - p.w / 2), Math.max(0, Math.abs(z - p.z) - p.d / 2));
const away = (p, x, z) => { const d = gap(p, x, z); return d && Math.max(0, d + (noise(x / 7, z / 7) - 0.5) * Math.min(d, 5)); }; // 場所のふちは、少しゆらす
// 海。東と南東。0=陸 1=沖
export const sea = (x, z) => { const c = 124 + 5 * noise(z / 26, 3) - sm(70, 130, z) * 8, s = 124 + 7 * noise(x / 24, 8) + (1 - sm(0, 46, x)) * 40; return Math.max(sm(c - 9, c + 5, x) * sm(-74, -50, z), sm(s - 9, s + 5, z)); };
function land(x, z) { // 道をつける前の地面
  let h = 1 + 3.2 * noise(x / 44, z / 44) + 1.1 * noise(x / 16 + 9, z / 16 + 4);
  const edge = Math.max(sm(-104, -138, z), sm(-112, -140, x), sm(106, 138, z) * sm(8, -24, x), sm(118, 139, x) * sm(-46, -76, z)); h += edge * (24 + 20 * noise(x / 19 + 30, z / 19)); // 北と西と南西の山
  for (const p of Object.values(PLACES)) h = mix(h, p.y, 1 - sm(0, p.blend, away(p, x, z))); return h;
}
for (const r of ROADS) for (const q of r.p) q[2] ??= land(q[0], q[1]);
export function height(x, z) {
  let h = land(x, z), best = 0, y = 0, sum = 0;
  for (const r of ROADS) { const { d, i, t } = nearLine(r.p, x, z), k = 1 - sm(r.w, r.w + 7, d); if (k > 0) { const a = r.p[i][2], b = r.p[i + 1][2]; sum += k; y += k * mix(a, b, sm(0, 1, t)); best = Math.max(best, k); } } if (sum) h = mix(h, y / sum, best);
  const q = nearLine(RIVER, x, z), w = mix(RIVER[q.i][2], RIVER[q.i + 1][2], q.t) + 1.2 * (noise(x / 9, z / 9) - 0.5); h = mix(-1.55, h, sm(w - 2.5, w + 4.5, q.d)); if (x > 44 && x < 48 && z < -62 && z > -82) h = Math.max(h, 6.4); // 高速道路と砦の斜面のあいだの溝を埋める
  return mix(h, -6, sea(x, z));
}
export const makeTerrain = () => new Terrain(height, HALF);

// ---- 組み立ての道具 ----
// 場所ごとの座標で箱を置く。k=形の種類 o=見た目の指定（c=色 v=種類 ry=向きなど）
class Kit {
  constructor(F, id) { const p = PLACES[id] || id; Object.assign(this, { F, ox: p.x, oz: p.z, oy: p.y, id }); }
  b(k, w, h, d, x, y, z, o) { const X = x + this.ox, Y = y + this.oy, Z = z + this.oz, b = { k, w, h, d, x: X, y: Y + h / 2, z: Z, x0: X - w / 2, x1: X + w / 2, y0: Y, y1: Y + h, z0: Z - d / 2, z1: Z + d / 2, ...o }; this.F.solids.push(b); return b; }
  t(k, x, y, z, o) { this.F.things.push({ k, x: x + this.ox, y: y + this.oy, z: z + this.oz, ...o }); } // 当たらない飾り
  p(x, z, y = 0) { return { x: x + this.ox, y: y + this.oy, z: z + this.oz }; }
  // 窓や入口のある壁。ax から bx（または az から bz）まで。hole = [真ん中, 幅, 下, 上]
  wall(k, ax, az, bx, bz, y, h, t, holes = [], o) {
    const X = ax !== bx, a = X ? Math.min(ax, bx) : Math.min(az, bz), b = X ? Math.max(ax, bx) : Math.max(az, bz), put = (u0, u1, y0, y1) => { if (u1 - u0 < 0.02 || y1 - y0 < 0.02) return; const u = (u0 + u1) / 2; if (X) this.b(k, u1 - u0, y1 - y0, t, u, y + y0, az, o); else this.b(k, t, y1 - y0, u1 - u0, ax, y + y0, u, o); };
    let u = a; for (const [m, w, lo, hi] of [...holes].sort((p, q) => p[0] - q[0])) { put(u, m - w / 2, 0, h); put(m - w / 2, m + w / 2, 0, lo); put(m - w / 2, m + w / 2, hi, h); this.t(lo > 0 ? 'win' : 'door', X ? m : ax, y + lo, X ? az : m, { w, h: hi - lo, t, q: X ? 0 : 1, s: o?.s }); u = m + w / 2; } put(u, b, 0, h);
  }
  // 部屋。holes = { n, s, e, w } に、その面の穴を並べる
  room(k, w, d, h, x, y, z, holes, o = {}) {
    const t = o.t || 0.3, X = w / 2 - t / 2, Z = d / 2 - t / 2, H = holes, at = (L, c) => (L || []).map(q => [q[0] + c, ...q.slice(1)]);
    this.wall(k, x - w / 2, z - Z, x + w / 2, z - Z, y, h, t, at(H.n, x), o); this.wall(k, x - w / 2, z + Z, x + w / 2, z + Z, y, h, t, at(H.s, x), o);
    this.wall(k, x - X, z - d / 2 + t, x - X, z + d / 2 - t, y, h, t, at(H.w, z), o); this.wall(k, x + X, z - d / 2 + t, x + X, z + d / 2 - t, y, h, t, at(H.e, z), o);
    if (o.roof !== null) this.b(o.roof || 'slab', w + (o.over ?? 0.5), 0.35, d + (o.over ?? 0.5), x, y + h, z, { c: o.rc }); this.t('floor', x, y, z, { w: w - t, d: d - t, v: o.floor }); this.t('bulb', x, y + h - 0.1, z, { w, d, c: o.lc });
  }
  // 階段。dir の向きへ登る
  stairs(w, x, y, z, dir, n, k = 'stair', rise = 0.5, run = 0.9) { const u = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[dir]; for (let i = 0; i < n; i++) this.b(k, u[0] ? run : w, rise * (i + 1), u[0] ? w : run, x + u[0] * run * i, y, z + u[1] * run * i, { dir, i, n, rise }); }
  // 脚のついた台
  deck(w, d, x, y, z, { legs = true, rails = '', c } = {}) {
    this.b('slab', w, 0.35, d, x, y - 0.35, z, { c }); if (legs) for (const a of [-1, 1]) for (const e of [-1, 1]) this.b('post', 0.4, y - 0.35, 0.4, x + a * (w / 2 - 0.35), 0, z + e * (d / 2 - 0.35));
    for (const r of rails) { const v = r === 'n' ? [0, -1] : r === 's' ? [0, 1] : r === 'e' ? [1, 0] : [-1, 0]; this.b('rail', v[0] ? 0.12 : w, 1, v[0] ? d : 0.12, x + v[0] * (w / 2 - 0.06), y, z + v[1] * (d / 2 - 0.06)); }
  }
}
const D = (m, w = 1.8) => [m, w, 0, 2.5], W = (m, w = 1.8) => [m, w, 1.05, 2.15]; // 入口と窓

// ---- 場所 ----
const BUILD = {
  town(K) {
    K.b('mikuji', 0.9, 2, 1.7, -11.2, 0, 6.4); K.b('mrack', 0.3, 1.7, 3, -11.2, 0, 1.4, { see: true }); // おみくじと、結び所
    // 通りと広場
    for (const [w, d, x, z, v] of [[9, 54, 0, 0, 0], [28.5, 7, -18.75, -18, 0], [28.5, 12, 18.75, 5, 0]]) K.b('pave', w, 0.5, d, x, -0.45, z, { v }); K.b('plaza', 25, 0.5, 25, 0, -0.38, 4);
    K.b('basin', 6.4, 0.7, 6.4, 0, 0.1, 4); K.t('holo', 0, 4.4, 4); for (const s of [-1, 1]) for (const e of [-1, 1]) { K.b('planter', 2.6, 0.8, 2.6, s * 9, 0.1, 4 + e * 9); K.t('tree', s * 9, 0.6, 4 + e * 9, { v: 'sakura', s: 1.05 }); K.b('bench', 1.3, 0.46, 1.3, s * 5.6, 0.1, 4 + e * 5.6, { ry: Math.atan2(-s, -e), see: true }); }
    // 宿、温泉、装備屋、タワー、食堂、車庫、民家、ゲームセンター
    K.b('bldg', 14, 10.5, 10, -18, 0, -8, { v: 0, sign: 'inn' }); K.b('lowwall', 14, 0.9, 0.3, -18, 10.5, -3.15); K.b('lowwall', 14, 0.9, 0.3, -18, 10.5, -12.85); K.b('lowwall', 0.3, 0.9, 9.4, -24.85, 10.5, -8); K.b('lowwall', 0.3, 0.9, 9.4, -11.15, 10.5, -8); K.t('watertank', -21, 10.5, -10);
    K.b('onsen', 12, 3.6, 8, -20, 0, 13.5, { c: 0xe9dcc4 }); K.t('roof', -20, 3.6, 13.5, { w: 15, d: 11, h: 3.4 }); K.b('chimney', 1.4, 12, 1.4, -27.5, 0, 16); K.t('noren', -20, 2.6, 17.55, { v: 'onsen', w: 3.4 });
    K.room('wall', 11, 9, 3.8, 14, 0, -10, { w: [D(1, 2.6)], s: [D(-2), W(2.6, 3)], e: [W(0, 3)] }, { c: 0x46566e, rc: 0x8a93a4, lc: 0x9fdcff, s: 1 }); K.b('desk', 5, 1.1, 0.9, 15, 0, -12.2); K.t('guns', 15, 1.2, -13.9, { w: 7 }); K.stairs(2, 20.6, 0, -6.4, 'n', 8, 'mstair', 0.5, 0.9);
    K.b('tower', 9, 26, 9, 26, 0, -20.5, { v: 1 }); K.b('tower', 11, 3.4, 11, 26, 0, -20.5, { v: 3 }); K.t('spire', 26, 26, -20.5);
    K.room('wall', 10, 7, 3.6, 13.5, 0, 17, { n: [D(0, 6)], w: [D(0)] }, { c: 0x7a3d2c, rc: 0x5a4038, lc: 0xffb36a }); K.b('desk', 6, 1.05, 0.8, 13.5, 0, 16); K.t('noren', 13.5, 2.7, 13.25, { v: 'ramen', w: 6 });
    K.room('corr', 12, 9, 4.6, 26, 0, 20, { n: [D(0, 7)], e: [W(0, 3)] }, { c: 0x8f6a3a, rc: 0x5f6672, lc: 0xffd9a0 }); K.b('car', 4.6, 1.5, 2, 26, 0, 20.5, { v: 0 });
    K.b('house', 7.5, 3.1, 6, -11, 0, 22.5, { c: 0xe6ddcc }); K.t('gable', -11, 3.1, 22.5, { w: 8.6, d: 7.2, h: 2.1, c: 0x3e6e78 }); K.b('house', 8.5, 3.1, 6.5, -25, 0, 23, { c: 0xd9c6b0 }); K.t('gable', -25, 3.1, 23, { w: 9.6, d: 7.7, h: 2.3, c: 0x8a4a3c });
    K.b('bldg', 11, 7.5, 8, 12.5, 0, -22.5, { v: 2, sign: 'game' }); K.b('house', 9, 3.2, 4.6, -14, 0, -24.5, { c: 0xcfd6da }); K.t('gable', -14, 3.2, -24.5, { w: 10, d: 5.8, h: 1.8, c: 0x4a5a86 });
    for (const [x, z, s, c] of [[11, 0.3, 1, 0], [17, 0.3, 1, 1], [23, 0.3, 1, 2], [20, 10.2, -1, 3], [26.5, 10.2, -1, 4]]) { K.b('kiosk', 3.2, 2.7, 1.8, x, 0, z, { v: c, s }); }
    for (const [x, z] of [[-9.6, -13.6], [8.1, 19], [31, -1.5]]) K.b('vending', 2.6, 2.1, 0.9, x, 0, z); K.b('car', 4.6, 1.5, 2, -27, 0, -13.2, { v: 1 }); K.b('truck', 6.4, 2.6, 2.5, 23, 0, 26, { v: 0 });
    for (const [x, z, w, q, s] of [[0, -27.5, 9, 0, 'gate'], [0, 27.5, 9, 0, 'gate'], [-33.5, -18, 8, 1, 'gate'], [33.5, 5, 12, 1, 'gate']]) for (const e of [-1, 1]) { K.b('gate', 0.7, 6, 0.7, x + (q ? 0 : e * (w / 2 + 0.6)), 0, z + (q ? e * (w / 2 + 0.6) : 0)); if (e > 0) K.t('arch', x, 6, z, { w: w + 1.9, q, s }); }
    for (const [x, z] of [[-6, -9], [6, -4], [-6, 19], [6, 12], [-14, -14], [-24, -22], [15, 11.6], [30, 12], [-29, 8], [32, -12]]) K.b('lamp', 0.24, 5, 0.24, x, 0, z, { v: 0 });
    K.b('crate', 2, 2, 2, 31, 0, 14.5); K.b('crateS', 1.2, 1.2, 1.2, 19, 0, 24.5); K.b('crateS', 1.2, 1.2, 1.2, 21.2, 0, -8.6); K.b('barrel', 0.7, 1, 0.7, 18.6, 0, 22.6); K.b('barrel', 0.7, 1, 0.7, 19.5, 0, 14.2);
    K.b('fence', 14, 1.1, 0.16, -25, 0, 27, { see: true }); K.b('fence', 11, 1.1, 0.16, 12, 0, 27, { see: true }); K.b('fence', 0.16, 1.1, 18, -33, 0, 4, { see: true }); K.b('fence', 0.16, 1.1, 9, 33, 0, 19, { see: true }); K.t('lines', 0, 0, 4, { r: 12.5 });
  },
  bridge(K) {
    // 橋。板の上面は 1.6
    K.b('deck', 23, 0.8, 7.4, 18, -0.6, 0); for (const s of [-1, 1]) { for (const x of [8.6, 15, 21, 27.4]) K.b('parapet', 4.6, 1.05, 0.4, x, 0.2, s * 3.45); for (const x of [10, 26]) K.b('pylon', 1.1, 7.6, 1.1, x, -2.6, s * 4.3); K.b('pier', 1.6, 3, 1.6, 18, -3, s * 2.4); } K.t('portal', 10, 5, 0, { w: 9.7 }); K.t('portal', 26, 5, 0, { w: 9.7 });
    K.b('barrier', 3, 1.1, 0.6, 30.5, -0.2, -1.6, { q: 1 }); K.b('truck', 2.5, 2.6, 6.4, 33, -0.1, 6, { v: 1, q: 1 });
    // 検問所
    K.deck(5, 5, -3, 4, -10, { rails: 'nes' }); K.stairs(1.8, -9.9, 0, -10, 'e', 8, 'mstair', 0.5, 0.62);
    K.room('con', 7, 5.4, 3.1, -7.4, 0, -2.2, { e: [D(0.4)], s: [W(0, 2.6)], n: [D(-1.6)] }, { c: 0x8c8f96, lc: 0xff9a6a }); K.stairs(1.6, -11.7, 0, 1.1, 'n', 7, 'mstair', 0.5, 0.62);
    K.b('container', 6.4, 2.7, 2.6, 2.4, 0, -12.4, { c: 0xa8452c }); K.b('containerZ', 2.6, 2.7, 6.4, -9.4, 0, 8.6, { c: 0x2f6f8f }); K.b('container', 6.4, 2.7, 2.6, -2.4, 0, 12.6, { c: 0xb98a2e });
    for (const [x, z, q] of [[6.2, -3.4, 1], [6.2, 4, 1], [1.2, -5.6, 0], [0.6, 6.8, 0], [-3.4, 4.2, 1]]) K.b('bag', q ? 0.9 : 2.8, 1.05, q ? 2.8 : 0.9, x, 0, z, { q }); K.b('crate', 2, 2, 2, 6.6, 0, -8.6); K.b('crateS', 1.2, 1.2, 1.2, 6.4, 0, 8.8); K.b('gen', 2.2, 1.5, 1.3, -11.4, 0, 5); K.b('lamp', 0.3, 6.4, 0.3, 8.8, 0, 7.6, { v: 1 }); K.b('lamp', 0.3, 6.4, 0.3, 8.8, 0, -7.4, { v: 1 });
  },
  wind(K) {
    K.b('turb', 2.6, 1.4, 2.6, 0, 0, -6, { v: 0 }); K.b('mast', 1.3, 17, 1.3, 0, 1.4, -6); K.t('rotor', 0, 18.2, -4.9, { r: 9, v: 0 });
    K.room('con', 8, 6, 3.2, -11, 0, 4, { e: [D(0)], n: [W(-1.5, 2.4)], s: [D(2), W(-2, 2)] }, { c: 0xdfe4e6, rc: 0xa9c0c4, lc: 0xbfe9ff }); K.stairs(1.6, -11.5, 0, 8.2, 'w', 7, 'mstair', 0.5, 0.62);
    for (const [x, z] of [[9, 3], [9, 7.2], [13.4, 3], [13.4, 7.2]]) K.b('batt', 2.4, 2.1, 1.6, x, 0, z); for (const [x, z] of [[-5, 12.5], [2, 12.5], [9, 13], [-13, -6.5], [-13, -10.5], [12, -7], [12, -11]]) K.b('solar', 5, 1.3, 1.6, x, 0, z);
    for (const [x, z, q] of [[17, -2, 1], [18, 11, 1], [-18.5, 0, 1], [-4, 17.5, 0], [6, 17.6, 0], [5.5, -16, 0], [-7, -16.4, 0]]) K.b('rubble', q ? 0.9 : 5, 1.15, q ? 5 : 0.9, x, 0, z, { q }); K.b('crateS', 1.2, 1.2, 1.2, 4.2, 0, 3.4); K.b('crate', 2, 2, 2, -5, 0, -3.4); K.b('crateS', 1.2, 1.2, 1.2, -5.4, 0, -1.4);
  },
  strip(K) { // 海へ突き出た滑走路と、格納庫。滑走路の上面は地面と同じ高さ
    K.b('runway', 61, 3, 11, 4.5, -2.98, 3.5); K.room('corr', 11, 8, 5, -17, 0, -6.4, { s: [D(0, 7.6)], w: [W(0, 3)] }, { c: 0xd8dde0, rc: 0xc8442c, lc: 0xffe0b0 }); K.b('crate', 2, 2, 2, -13.2, 0, -8.6); K.b('crateS', 1.2, 1.2, 1.2, -13.4, 0, -6.6); K.b('barrel', 0.7, 1, 0.7, -21, 0, -9); K.b('barrel', 0.7, 1, 0.7, -20.2, 0, -9.3);
    K.b('mast', 0.24, 6, 0.24, -8, 0, -5); K.t('sock', -8, 6, -5); K.b('tank', 3, 2.6, 3, -4, 0, -7.6); K.b('bench', 1.3, 0.46, 1.3, -10.6, 0, -4.4, { ry: 0, see: true });
  },
  port(K) {
    K.b('quay', 44, 2.6, 60, 0, -2.6, 0); for (let i = 0; i < 6; i++) K.b('bollard', 0.5, 0.6, 0.5, 20.8, 0, -25 + i * 10);
    for (const [k, x, y, z, c] of [['Z', -14, 0, -20, 0], ['Z', -14, 2.7, -20, 1], ['Z', -14, 0, -12.6, 2], ['X', -6.4, 0, -22, 3], ['X', -6.4, 0, -18.6, 0], ['X', -6.4, 2.7, -22, 2], ['Z', -2.4, 0, -11, 1], ['X', 5.6, 0, -19, 2], ['X', 5.6, 2.7, -19, 0], ['X', 6.6, 0, -25, 1], ['Z', 2.4, 0, 12, 3], ['Z', 2.4, 0, 19.4, 0], ['Z', 2.4, 2.7, 19.4, 1], ['X', 9.6, 0, 22, 2], ['Z', -17, 0, -2, 0]]) K.b(k === 'X' ? 'container' : 'containerZ', k === 'X' ? 6.4 : 2.6, 2.7, k === 'X' ? 2.6 : 6.4, x, y, z, { c: [0x2f6f8f, 0xa8452c, 0xb98a2e, 0x3e6a52][c] });
    K.room('corr', 17, 13, 6.2, -12, 0, 17.5, { n: [D(-2, 4)], e: [D(2, 3.6)], w: [D(-3)] }, { c: 0x5f8496, rc: 0x4c5864, lc: 0xffe0b0, t: 0.35 }); K.deck(4.4, 12.2, -17.9, 3.2, 17.5); K.b('rail', 0.12, 1, 7.4, -15.76, 3.2, 19.9, { see: true }); K.stairs(1.5, -14.9, 0, 11.9, 's', 7, 'mstair', 0.46, 0.66); K.b('crate', 2, 2, 2, -8, 0, 19.8); K.b('crateS', 1.2, 1.2, 1.2, -9.8, 0, 20.4); K.b('crate', 2, 2, 2, -11.4, 0, 16); K.b('crateS', 1.2, 1.2, 1.2, -11.4, 2, 16); K.b('crateS', 1.2, 1.2, 1.2, -5.4, 0, 14);
    for (const x of [10.5, 19.5]) for (const z of [-6, 8]) K.b('leg', 1.1, 15, 1.1, x, 0, z); K.t('crane', 15, 15, 1);
    for (const [x, z, w, d] of [[-7, -3, 4, 0.6], [6, -4.5, 4, 0.6], [-6.5, 7.6, 4, 0.6], [14.6, -12.5, 0.6, 4], [15, 15, 0.6, 4]]) K.b('barrier', w, 1.1, d, x, 0, z, { q: d > w ? 1 : 0 }); for (const [x, z] of [[-20.6, -7.4], [19.4, -15.4], [-3.4, 26.6], [10, -9.4]]) K.b('lamp', 0.3, 6.4, 0.3, x, 0, z, { v: 1 }); K.b('tank', 3, 2.6, 3, 16.4, 0, -19.6); K.b('tank', 3, 2.6, 3, 16.4, 0, -23.4); K.b('fork', 2.8, 2.1, 1.4, 6, 0, 4.8); for (const [x, z] of [[-9.4, -6.4], [-8.6, -6.9], [12.6, 18.6], [13.3, 17.9]]) K.b('barrel', 0.7, 1, 0.7, x, 0, z);
    // 貨物船
    K.b('hull', 10.6, 5.2, 40, 28.6, -3.4, 2); K.b('lowwall', 0.3, 0.9, 17, 23.45, 1.8, -9.5, { v: 1 }); K.b('lowwall', 0.3, 0.9, 16, 23.45, 1.8, 14, { v: 1 }); K.b('lowwall', 0.3, 0.9, 40, 33.75, 1.8, 2, { v: 1 }); K.b('lowwall', 10, 0.9, 0.3, 28.6, 1.8, 21.85, { v: 1 }); K.b('lowwall', 10, 0.9, 0.3, 28.6, 1.8, -17.85, { v: 1 }); K.stairs(2.6, 20, 0, 2.5, 'e', 3, 'mstair', 0.5, 0.9); K.b('gang', 2.4, 0.3, 2.6, 22.7, 1.45, 2.5);
    K.b('cabin', 8, 5.4, 6.4, 28.8, 1.8, 16.6); K.b('cabin', 6, 2.6, 4.4, 28.8, 7.2, 16.8, { v: 1 }); K.t('mast', 28.8, 9.8, 17); K.b('container', 6.4, 2.7, 2.6, 29, 1.8, -12.4, { c: 0xa8452c }); K.b('container', 6.4, 2.7, 2.6, 29, 1.8, -9, { c: 0x2f6f8f }); K.b('crate', 2, 2, 2, 31, 1.8, -3.4); K.b('crateS', 1.2, 1.2, 1.2, 26, 1.8, 7.6);
  },
  power(K) {
    K.b('pad', 46, 0.6, 40, 0, -0.52, 0); for (const [w, d] of [[16.8, 5.6], [5.6, 16.8], [15, 9.2], [9.2, 15], [12.4, 12.4]]) K.b('cool', w, 21, d, 12, 0, -9); K.t('cooling', 12, 0, -9, { r: 8.8, h: 22 });
    K.room('con', 19, 11.5, 6.6, -10, 0, 11, { n: [D(-5, 3), W(1.5, 4), D(6.5)], w: [D(0)], e: [D(-2, 2.6)] }, { c: 0x9aa2aa, rc: 0x6a727e, lc: 0xbfe4ff, t: 0.4 }); K.b('dynamo', 5, 2.3, 2.6, -14, 0, 11.6); K.b('dynamo', 5, 2.3, 2.6, -6.4, 0, 11.6); K.deck(12.4, 2.4, -12.8, 3.4, 15.2, { rails: 'n' }); K.stairs(1.8, -1.7, 0, 15.3, 'w', 7, 'mstair', 0.48, 0.76);
    for (const x of [-16, -11, -6]) K.b('trans', 2.8, 3, 2.2, x, 0, -13); K.b('fence', 17, 1.1, 0.16, -11, 0, -9.6, { see: true }); for (const [x, z, w, d] of [[-9, -5, 9, 1], [5.6, 4, 1, 8], [-19.5, -3, 1, 8]]) K.b('pipe', w, 1.15, d, x, 0, z, { q: d > w ? 1 : 0 }); K.t('duct', -2, 7.4, 1, { a: [6, -6], b: [-8, 6] });
    K.b('tank', 4.2, 4.4, 4.2, 17.6, 0, 8.4); K.b('tank', 4.2, 4.4, 4.2, 17.6, 0, 14.6); K.deck(5, 5, 9, 3.6, 13, { rails: 'ews' }); K.stairs(1.6, 9, 0, 5.9, 's', 7, 'mstair', 0.5, 0.72);
    for (const [x, z, w, d] of [[0.5, 0.4, 4, 0.6], [-13, 1, 4, 0.6], [1.6, -11, 0.6, 4]]) K.b('barrier', w, 1.1, d, x, 0, z, { q: d > w ? 1 : 0 }); K.b('crate', 2, 2, 2, -3, 0, -3.4); K.b('crateS', 1.2, 1.2, 1.2, 12.6, 0, 2.6); K.b('gen', 2.2, 1.5, 1.3, 4.4, 0, 17); K.b('lamp', 0.3, 6.4, 0.3, 2.6, 0, -16, { v: 1 }); K.b('lamp', 0.3, 6.4, 0.3, 20, 0, 0, { v: 1 }); K.b('lamp', 0.3, 6.4, 0.3, -20.6, 0, 3.4, { v: 1 });
  },
  shrine(K) {
    // 石の壇、本殿、五重塔、手水、社務所、鳥居
    K.b('terrace', 19, 1.5, 12, 0, 0, -10); for (const s of [-1, 1]) { K.b('koran', 5.8, 0.95, 0.3, s * 6.4, 1.5, -4.2); K.b('pillar', 0.6, 4, 0.6, s * 4.4, 1.5, -7.2); } K.stairs(6.4, 0, 0, -1.6, 'n', 3, 'sstair', 0.5, 0.8); K.b('honden', 11, 4, 6, 0, 1.5, -11.4); K.t('roof', 0, 5.5, -10.6, { w: 15, d: 11.4, h: 4.6, v: 1 });
    K.b('pagoda', 5, 4, 5, -15, 0, 1); K.b('pagoda', 3.8, 14, 3.8, -15, 4, 1, { v: 1 }); K.t('pagoda', -15, 0, 1);
    K.room('shoji', 8, 6, 3, 14.4, 0, 0, { w: [D(0)], s: [W(1, 2.6)], n: [D(-1.5)] }, { c: 0xe8dcc6, roof: null, lc: 0xffc88a }); K.b('ceil', 8, 0.2, 6, 14.4, 3, 0); K.t('roof', 14.4, 3.2, 0, { w: 10.4, d: 8.4, h: 2.8 });
    K.b('mikuji', 0.9, 2, 1.7, -7.6, 0, 4.6); K.b('mrack', 0.3, 1.7, 3, -11.4, 0, 5.6, { see: true }); K.b('bowl', 2.4, 0.9, 1.3, 9, 0, 11); for (const a of [-1, 1]) for (const e of [-1, 1]) K.b('pillar', 0.3, 2.7, 0.3, 9 + a * 1.7, 0, 11 + e * 1.2); K.t('roof', 9, 2.7, 11, { w: 5.2, d: 4, h: 1.7 });
    for (const [x, z, s] of [[0, 15, 1], [0.6, 20, 0.72], [1.2, 23.5, 0.72], [1.8, 27, 0.72], [2.2, 30.5, 0.72], [2.4, 34, 0.72]]) { for (const e of [-1, 1]) K.b('tpost', 0.75 * s, 6.6 * s, 0.75 * s, x + e * 3.3 * (s < 1 ? 0.8 : 1), s < 1 ? -3 * sm(18, 36, z) : 0, z, { ext: 2 }); K.t('torii', x, s < 1 ? -3 * sm(18, 36, z) : 0, z, { s, w: 3.3 * (s < 1 ? 0.8 : 1) }); }
    for (const s of [-1, 1]) { K.b('koma', 1.1, 2.3, 1.5, s * 5.4, 0, 2.6); for (const z of [7, 11.4]) K.b('toro', 0.9, 2.2, 0.9, s * 3.4, 0, z); } K.b('toro', 0.9, 2.2, 0.9, -9.6, 0, -2); K.b('toro', 0.9, 2.2, 0.9, 9.6, 0, -4);
    K.b('sacred', 2, 8, 2, -13, 0, -12); K.t('tree', -13, 0, -12, { v: 'sacred', s: 2.2 }); for (const [x, z, w, h, d] of [[-8, 9, 2.6, 1.6, 2], [15.6, 9, 2.8, 2, 2.4], [-16, -6, 2.2, 1.5, 2], [6.6, 6.4, 1.8, 1.15, 1.4], [-4.6, 12.4, 2, 1.1, 1.6]]) K.b('rock', w, h, d, x, 0, z);
    for (const [x, z, v] of [[-9, 14, 'maple'], [13, 15, 'maple'], [18.5, 6, 'maple'], [-19.5, 8, 'maple'], [17, -10, 'maple'], [-19, -8, 'ginkgo'], [8, 17.5, 'ginkgo'], [-5, 19, 'maple'], [20, -5, 'maple']]) { K.b('trunk', 0.45, 3, 0.45, x, 0, z); K.t('tree', x, 0, z, { v, s: 1.1 }); }
  },
  fort(K) {
    // 城壁と門、天守、兵舎
    for (const s of [-1, 1]) { K.b('fwall', 24.4, 5, 1.6, s * 16.8, 0, 22.4, { f: 's' }); K.b('fwall', 1.6, 5, 43.4, s * 28.4, 0, 0, { f: s < 0 ? 'w' : 'e' }); for (const e of [-1, 1]) { K.b('bastion', 5, 7.6, 5, s * 28, 0, e * 22); K.t('brazier', s * 28, 7.6, e * 22); } K.b('bastion', 3, 7.2, 3, s * 5.6, 0, 22.4, { v: 1 }); } K.b('fwall', 56.8, 5, 1.6, 0, 0, -22.4, { f: 'n' }); K.t('fgate', 0, 0, 22.4, { w: 8.4, h: 5.4 });
    K.b('keep', 21, 7, 11, 0, 0, -14.6, { v: 0 }); K.b('keep', 14, 5, 8, 0, 7, -15, { v: 1 }); K.b('keep', 8, 4, 5.4, 0, 12, -15.2, { v: 2 }); K.t('fspire', 0, 16, -15.2);
    for (const s of [-1, 1]) { K.room('fort', 10, 8, 3.3, s * 20, 0, -2, { [s < 0 ? 'e' : 'w']: [D(0, 2.2)], s: [W(0, 3)], n: [D(s * 2)] }, { c: 0x5a3434, rc: 0x3a2c30, lc: 0xff8a5a }); K.stairs(1.8, s * 14.2, 0, 8.2, 'n', 7, 'mstair', 0.5, 0.75); K.deck(2, 3.2, s * 14.2, 3.65, 2.1, { legs: false });
      K.b('fpillar', 1.6, 4.4, 1.6, s * 8, 0, 12.4); K.b('fpillar', 1.6, 4.4, 1.6, s * 8, 0, 2.4); K.b('cover', 3.2, 1.25, 1, s * 4.6, 0, 7.4); K.b('cover', 1, 1.25, 3.2, s * 12, 0, 14.6, { q: 1 }); K.b('cover', 3.2, 1.25, 1, s * 9.4, 0, -4.4); K.b('crate', 2, 2, 2, s * 24.6, 0, 9); K.b('crateS', 1.2, 1.2, 1.2, s * 24.4, 0, 11.2); K.b('tank', 3, 2.8, 3, s * 24.2, 0, -12); K.b('bag', 2.8, 1.05, 0.9, s * 18, 0, 12.6, { q: 0 }); }
    K.b('cpad', 5, 0.25, 5, 0, -0.1, 4); const N = { air: true }; for (const s of [-1, 1]) { K.b('shield', 0.5, 16, 50, s * 30.6, -1, 0, N); K.b('shield', 61, 16, 0.5, 0, -1, s * 24.8, N); } K.b('shield', 61, 0.5, 50, 0, 15, 0, N);
  },
  tower(K) {
    K.b('pad', 13, 0.6, 13, 0, -0.5, 0, { v: 1 }); for (const a of [-1, 1]) for (const e of [-1, 1]) K.b('leg', 0.7, 28.5, 0.7, a * 4.5, 0, e * 4.5, { v: 1 });
    for (const [x, y] of [[-1.9, 6], [1.9, 12], [-1.9, 18], [1.9, 24]]) { K.b('slab', 5.6, 0.35, 8.4, x, y - 0.35, 0, { c: 0x7f8ea0 }); for (const e of [-1, 1]) K.b('rail', 5.6, 1, 0.12, x, y, e * 4.1, { see: true }); K.b('rail', 0.12, 1, 8.2, x + Math.sign(x) * 2.74, y, 0, { see: true }); } K.t('lattice', 0, 0, 0, { h: 28.5, w: 9 }); K.t('crown', 1.9, 28.5, 0);
    K.b('crateS', 1.2, 1.2, 1.2, 4.6, 0, -7.4); K.b('gen', 2.2, 1.5, 1.3, -6, 0, 6.6); K.b('vending', 2.6, 2.1, 0.9, 6.6, 0, 6.4);
  },
  ship(K) {
    for (const s of [-1, 1]) K.b('wreck', 17, 5, 1.1, -7, -0.4, s * 3.6, { v: 0 }); K.b('wreck', 17, 0.7, 8.2, -7, 4.6, 0, { v: 1 }); K.b('wreck', 11, 3.3, 7, 12, -0.4, 1.4, { v: 2 }); K.b('form', 11, 1.2, 4.6, 12, 2.9, 1.4); K.b('wreck', 3.4, 3, 4.6, 18.5, -0.4, 2, { v: 3 }); K.b('form', 1.8, 2.3, 2.8, 21.1, -0.4, 2); K.b('form', 1, 1.5, 1.5, 22.5, -0.4, 2); K.t('airship', 0, 0, 0);
    K.b('crate', 2, 2, 2, 2.8, 0, -5.2); K.b('crateS', 1.2, 1.2, 1.2, 4.4, 0, -6); K.b('scrap', 3.4, 1.2, 2, 3.4, 0, 6.4); K.b('scrap', 2.2, 1.1, 2.8, -14, 0, 6.8); K.b('scrap', 2.6, 1.3, 1.8, 14, 0, -6); for (const s of [-1, 1]) K.b('engine', 4, 2.8, 2.8, -17.4, -0.2, s * 5.6);
  },
  farm(K) {
    K.room('wood', 13, 9.5, 4.8, -14, 0, -6, { e: [D(0, 3.4)], w: [D(0, 3)], s: [W(-3.4), W(3.4)] }, { c: 0xa8402e, roof: null, lc: 0xffd28a, floor: 1 }); K.b('ceil', 13, 0.25, 9.5, -14, 4.8, -6); K.t('gable', -14, 5, -6, { w: 14.4, d: 11.4, h: 3.2, c: 0x6a7078, v: 1 }); K.b('silo', 4, 9, 4, -4.6, 0, -11.6); K.b('silo', 4, 7, 4, -4.6, 0, -6.9);
    for (const [x, z, y] of [[-10, 3], [-8, 3.2], [-9, 3.1, 1.3], [-20, 4.6], [-3, 2], [2, -10]]) K.b('hay', 1.8, 1.3, 1.4, x, y || 0, z); K.b('hay', 1.8, 1.3, 1.4, -17.6, 0, -8.6); K.b('hay', 1.8, 1.3, 1.4, -17.6, 1.3, -8.6); K.b('tractor', 3.6, 2, 2, -3, 0, 7.4); K.b('fence', 26, 1.1, 0.16, 11, 0, 16.6, { see: true }); K.b('fence', 0.16, 1.1, 20, 24, 0, 6.6, { see: true }); K.b('fence', 14, 1.1, 0.16, -17, 0, 16.6, { see: true });
    K.t('flowers', 12, 0, 4, { w: 22, d: 22 }); K.b('mast', 0.6, 9, 0.6, 3.6, 0, -14); K.t('windpump', 3.6, 9, -14, { r: 2.1 });
  },
  camp(K) {
    K.b('tent', 3.6, 2.1, 3.4, -5, 0, -4, { c: 0x5a6b46 }); K.b('tent', 3.6, 2.1, 3.4, 4.6, 0, -5.4, { c: 0x6b5a3c }); K.b('tent', 3.4, 2.1, 3.6, -6, 0, 4, { c: 0x4d5f58, q: 1 }); K.t('fire', 0, 0, 0); for (const [x, z, q] of [[0, 2.6, 0], [2.8, 0.4, 1], [-2.6, 0.6, 1]]) K.b('log', q ? 0.6 : 2.4, 0.55, q ? 2.4 : 0.6, x, 0, z, { q });
    K.b('crate', 2, 2, 2, 6.8, 0, 1); K.b('crateS', 1.2, 1.2, 1.2, 6.4, 0, 3); K.b('bag', 2.8, 1.05, 0.9, 3.4, 0, 7, { q: 0 }); K.b('barrel', 0.7, 1, 0.7, 8.4, 0, 2.6);
  },
  ring(K) { for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832 + 0.2; K.b('mono', 1.5, 3.6 - i % 3 * 0.7, 1.5, Math.sin(a) * 8, -0.2, Math.cos(a) * 8, { ry: a }); } K.b('altar', 2.8, 0.5, 2.8, 0, -0.1, 0); K.b('altar', 1.8, 0.9, 1.8, 0, -0.1, 0); K.t('crystal', 0, 2.1, 0); K.b('rock', 2, 1.1, 1.6, 4.6, 0, 2.4); K.b('rock', 2.2, 1.3, 1.7, -4, 0, -3); },
  beach(K) {
    K.room('wood', 7, 5.4, 2.9, -12, 0.2, -1, { s: [D(0, 3.4)], e: [W(0, 2)] }, { c: 0xe8eef0, rc: 0x3f9aa6, lc: 0xffe2b0, floor: 1 }); K.b('boat', 5.4, 1.3, 2.2, -1.4, 0, 1.6, { c: 0xe9f1f4 }); K.b('boat', 5.4, 1.3, 2.2, 11, 0, -3, { c: 0xd8523c }); K.b('pier', 2.6, 0.5, 25, 5, -0.1, 10, { v: 1 }); for (const [x, z] of [[-4, 5], [-13, 5.4], [-8, 5.8]]) K.t('parasol', x, 0, z, { c: z > 5 ? 0xff6a5a : 0x3fc8d8 }); K.b('crateS', 1.2, 1.2, 1.2, -7.4, 0, -3); K.b('rock', 2.6, 1.3, 2, 15, 0, 1);
    for (const [x, z] of [[-17, 4], [-4, -4], [6, -6], [9, 2.6], [-20, -3]]) { K.b('trunk', 0.4, 4, 0.4, x, 0, z); K.t('tree', x, 0, z, { v: 'palm', s: 1 }); }
  },
  fall(K) { K.t('fall', 0, 0, -9.5, { w: 9, h: 35 }); K.b('rock', 3.2, 2, 2.6, 4.6, 0, -4.4); K.b('rock', 2.6, 1.9, 2.2, -5, 0, -3); K.b('rock', 3, 1.7, 3, 0, 0, -5.4, { v: 1 }); K.b('rock', 2, 1.6, 1.8, 6.4, 0, 2); K.b('rock', 3.4, 3.2, 2.8, -5.2, 0, -6.6); K.b('rock', 3, 2.6, 2.6, 5.4, 0, -7.4); K.b('rock', 2, 1.3, 1.8, -2.4, 0, -7.9); K.b('rock', 1.8, 1.1, 1.8, 2.4, 0, -8); },
};

// 壊れた高速道路。街の北東から赤の砦の西まで。切れ目は走って跳べば渡れる
function highway(K, T) {
  const top = 7; for (const [a, b] of [[-12, -34], [-38.6, -60], [-64, -80]]) { const L = a - b, z = (a + b) / 2; K.b('hdeck', 8.4, 0.9, L, 0, top - 0.9, z); for (const s of [-1, 1]) K.b('parapet', 0.4, 1, L - 2.4, s * 4, top, z + s * 0.6, { q: 1 }); for (let p = a - 4; p > b + 2; p -= 9.5) { const g = T.at(K.ox, p) - 0.6; K.b('hpier', 4.4, top - 0.9 - g, 1.5, 0, g, p); } }
  const g = T.at(K.ox, 0) - 0.4; for (let i = 0; i < 13; i++) { const y = top - 0.44 * (i + 1); if (y > g + 0.5) K.b('hstep', 8, y - g, 0.95, 0, g, -11.5 + i * 0.95, { i }); }
  K.b('car', 2, 1.5, 4.6, 1.8, top, -22, { v: 2, q: 1 }); K.b('barrier', 3, 1.1, 0.6, -2, top, -30, { q: 0 }); K.b('car', 2, 1.5, 4.6, -1.6, top, -47, { v: 3, q: 1 }); K.b('barrier', 3, 1.1, 0.6, 2, top, -54.5, { q: 0 }); K.b('crate', 2, 2, 2, 2.4, top, -68.4); K.b('crateS', 1.2, 1.2, 1.2, -2.4, top, -74);
  for (const z of [-16, -32, -44, -58, -70]) K.b('lamp', 0.24, 5, 0.24, z % 32 ? 3.5 : -3.5, top, z, { v: 2 });
}
// 南の橋、奥の宮へ渡る朱塗りの橋、みなとの手前に沈んだコンテナ
function bridges(K) {
  K.b('deck', 7.4, 0.8, 21, 6, 0.8, 63, { q: 1 }); for (const s of [-1, 1]) { for (const z of [55.4, 63, 70.6]) K.b('parapet', 0.4, 1.05, 4.8, 6 + s * 3.45, 1.6, z, { q: 1 }); for (const z of [56, 70]) K.b('pylon', 1, 7, 1, 6 + s * 4.3, -1.2, z); K.b('pier', 1.6, 3, 1.6, 6 + s * 2.4, -2, 63); } for (const z of [56, 70]) K.t('portal', 6, 6.2, z, { w: 9.6, q: 1 });
  for (let i = 0; i < 9; i++) { const u = i / 8 * 2 - 1, y = 1.3 + 1.25 * (1 - u * u); K.b('redbridge', 2.3, 0.5, 4, -43 + u * 8.4, y, -57, { i, u }); for (const e of [-1, 1]) K.b('rrail', 2.1, 0.9, 0.14, -43 + u * 8.4, y + 0.5, -57 + e * 1.92, { see: true }); } K.t('redbridge', -43, 1.8, -57, { w: 19, h: 1.25 });
  for (const [x, y, z, c] of [[50, -2.3, 83.4, 0x2f6f8f], [54.6, -2, 79.4, 0xb98a2e], [45.6, -2.1, 87, 0xa8452c]]) K.b('containerZ', 2.6, 2.7, 6.4, x, y, z, { c });
}
// 道ばたの廃墟。隠れる場所になる [x, z, 向き, 大きさ]
const RUINS = [[-20, -32, 0, 1], [26, 6, 1, 0], [-72, 28, 1, 1], [-112, 42, 0, 1], [-66, -28, 1, 0], [60, -24, 0, 1], [64, -44, 1, 0], [-10, -96, 1, 1], [52, 76, 0, 0], [26, 98, 1, 1], [-60, 52, 0, 0], [102, 2, 1, 1], [-22, -84, 0, 0], [66, 44, 1, 0], [-110, -48, 1, 0], [10, -38, 1, 0]];
const WRECKS = [[-26, 7.2, 0, 2], [-80, 10.5, 1, 3], [61, 6.2, 0, 2], [60.5, 41.5, 1, 3], [89.5, -37.5, 1, 2], [3.6, -34, 1, 3], [20, 79, 0, 2]];
// 道しるべ [x, z, [[行き先, 向き], …]]
const GUIDES = [[-71, 7.2, [['奥の宮', 'n'], ['風の丘', 's']]], [1.6, -30, [['展望塔', 'n'], ['街', 's']]], [43.6, 15.2, [['発電所', 'e'], ['みなと', 's']]], [11.4, 71.4, [['ひまわり農場', 'w'], ['白い浜', 'e']]], [93, -33, [['赤の砦', 'n'], ['発電所', 's']]], [-36.6, -2.8, [['西の橋', 'w'], ['街', 'e']]], [43, 34.6, [['みなと', 'e'], ['街', 'w']]], [0.6, -75, [['墜落した船', 'n'], ['展望塔', 's']]]];

// ---- 拠点 ----
// n=倒す人数 max=同時に出る人数 lv=強さ kits=いる敵の武器 posts=見張りの立つ所 rear=援軍が出てくる所 flag=旗 chest=取り返すと開く宝箱 back=復帰する所。[x, z, 床からの高さ]
export const SITES = [
  { id: 'bridge', n: 7, max: 4, lv: 0, kits: ['rifle', 'smg', 'rifle', 'scatter'], flag: [-0.6, 1], chest: [-9.4, -3.6], back: [[-3, 6], [-6, 7], [3.4, 1]], posts: [[4, 0], [4.6, -4], [-3, -10, 4], [-7, -2], [0, 9.4], [-9, 2.6], [12, 0, 0.2]], rear: [[-12.4, 14.6], [-12.5, -7], [-6, -13.4]] },
  { id: 'wind', n: 8, max: 4, lv: 1, kits: ['rifle', 'burst', 'sniper', 'smg'], flag: [1, 2], chest: [-13.6, 5], back: [[3, 6], [-3, 6], [0, 9]], posts: [[3, -2], [-11, 4], [11.2, 5], [-7, 9.6], [-13, 4, 3.55], [14, -9], [0, 14.6], [-8, -8]], rear: [[-18, 8], [16, 14], [8, -17]] },
  { id: 'port', n: 9, max: 5, lv: 1, kits: ['smg', 'scatter', 'lmg', 'rifle'], flag: [2, 2.6], chest: [-18, 13.4, 3.2], back: [[0, 5.6], [5, 0], [-3, 2]], posts: [[-10, -10], [1, -15], [-8, 15.4], [9, 11], [28.6, 4, 1.8], [13, -2], [-10, 3], [7, 16], [-17.9, 20, 3.2]], rear: [[-19, 27], [18, -28], [-19, -27], [18, 27]] },
  { id: 'power', n: 9, max: 5, lv: 2, kits: ['burst', 'lmg', 'rifle', 'scatter'], flag: [1.4, -2.6], chest: [9.8, 13.8, 3.6], back: [[-2, 2], [4, 1.4], [0.6, -7]], posts: [[-4, -7], [-10, 9], [9, 12.4, 3.6], [-12, 15.2, 3.4], [7.6, 0], [-16, 3], [2, 8], [-14.6, -7]], rear: [[21, -18], [-21, -17], [-21, 17.6], [14, 18.4]] },
  { id: 'shrine', n: 9, max: 5, lv: 2, kits: ['smg', 'scatter', 'sniper', 'burst'], flag: [0, 5], chest: [0, -15.2, 1.5], back: [[3, 1.4], [-3, 1.4], [0, 9]], posts: [[0, 1], [0, -6, 1.5], [14, 0], [-10, 4], [8, 8], [-7, -7, 1.5], [0, 18], [7, -7, 1.5]], rear: [[-16, -12], [17, -12], [-20, 3]] },
];
export const FORT = { id: 'fort', n: 12, max: 6, lv: 3, kits: ['rifle', 'lmg', 'burst', 'scatter', 'smg', 'sniper'], flag: [0, 13], chest: [0, -6.6], back: [[0, 18], [3, 17], [-3, 17]], posts: [[0, 10], [-10, 6], [10, 6], [-20, -2], [20, -2], [-20, -2, 3.65], [20, -2, 3.65], [0, -5], [-14, 16], [14, 16], [-15, -7], [15, -7]], rear: [[-25, -18], [25, -18], [-25, 17], [25, 17]], boss: [0, -6] };
// 街（いつでも安全）の復帰する所と、野営地や道の見回り
// おみくじを引く所と、結ぶ所。どちらも台の前に立つ場所
const MIKUJI = [['town', [-9.9, 6.4], [-10, 1.4]], ['shrine', [-6.3, 4.6], [-10.2, 5.6]]];
// 車を置く所 [場所, x, z, 向き]。向きは、0=北 π/2=西。拠点の車は、取り返すと使える
const PARKS = [['town', 3, -13, 0], ['town', 30, 4, -1.57], ['farm', 26, -18, 1.57], ['bridge', -17, -6, 1.2], ['wind', 19, -9, -2], ['port', -23, 4, 0.1], ['power', -28, -2, 2.2], ['strip', -18.5, 3.5, -Math.PI / 2, 'plane']];
// 空の輪。[x, 高さ, z] を順にくぐる。滑走路の先から、砦、塔、奥の宮、風の丘、農場と回って戻る
const AIR = [[128, 20, 4], [112, 30, -40], [82, 36, -84], [38, 30, -104], [-4, 42, -64], [-46, 36, -84], [-86, 38, -52], [-84, 26, -4], [-60, 34, 52], [-24, 22, 88], [22, 16, 66], [64, 18, 96], [116, 16, 70], [122, 12, 34]];
const HOME = [[-4, -4], [4, -4], [-7, 8], [7, 8], [0, 13]];
const CAMPS = [{ id: 'camp', kits: ['rifle', 'smg', 'scatter'], at: [[2, 4], [-1.4, -3], [6.4, -1.6]] }, { id: 'farm', kits: ['rifle', 'scatter', 'smg'], at: [[-14, -6], [0, 4.6], [4, -6]] }, { id: 'ship', kits: ['lmg', 'rifle', 'burst'], at: [[-7, 0], [6, -4.6], [2, 4.4]] }, { id: 'tower', kits: ['burst', 'smg', 'rifle'], at: [[6, -3], [-6.4, 3], [1, 7]] }, { id: 'beach', kits: ['rifle', 'smg', 'burst'], at: [[-8, 2], [2.4, -1.6], [5, 6, 0.5]] }, { id: 'ring', kits: ['smg', 'rifle', 'scatter'], at: [[3, 3], [-4, 2], [0, -5]] }];
const CHESTS = { // 場所ごとの宝箱
  town: [[19.3, -22], [-16, -8, 10.5], [-29.6, 12.4]], wind: [[14, -14]], port: [[30.6, 8.4, 1.8], [-6.4, -18.6, 2.7]], power: [[-18, 15.3, 3.4], [20.6, -17.6]], shrine: [[-16.4, -13.4], [19, 2]], fort: [[20, -4, 3.65], [-20, -4, 3.65], [7.6, -21]], tower: [[1.9, 2.8, 24]],
  ship: [[-12.5, 0], [20, -2.5]], farm: [[-18.6, -3.4], [14.6, 4], [-7.6, -14.4]], camp: [[-8.8, 0.4]], ring: [[0, 3.2]], beach: [[5, 18, 0.5], [-14, -2, 0.2]], fall: [[0, -5.6, 1.7]],
};
const WILD_CHESTS = [[42.4, -78, 7], [42.4, -57.4, 7], [-111, 18], [-30, -95.5], [112, 16], [-114, 49.5], [48, 94.5], [-62, -24], [-113, 106.5], [112, -40]];
export const CHEST_IDS = [...Object.entries(CHESTS).flatMap(([id, L]) => L.map((_, i) => id + i)), ...WILD_CHESTS.map((_, i) => 'wild' + i), ...[...SITES, FORT].map(s => s.id + '!')]; // id! は、拠点を取り返すと開く宝箱
// 見晴らしのよい所 [場所, x, z, 高さ, 呼び名]
const VIEWS = [['tower', 1.9, 1.2, 24, '展望塔の一番上'], ['town', -18, -6, 10.5, '宿の屋上'], ['port', 28.6, -15.8, 1.8, '貨物船のへさき'], ['wind', -11, 4, 3.55, '風の丘の小屋の屋根'], [null, 42.4, -76, 7, '高速道路の端'], ['shrine', 0, -5.4, 1.5, '奥の宮の拝殿前']];
// 飛び台。from から to へ、up だけ高く弧を描いて飛ぶ [場所, x, z, 高さ]
const PADS = [
  { from: ['tower', -7.6, 0], to: ['tower', -2.6, 0, 6], up: 2 }, { from: ['tower', -3, 2.4, 6], to: ['tower', 2.2, 2.4, 12], up: 2 }, { from: ['tower', 3, -2.4, 12], to: ['tower', -2.2, -2.4, 18], up: 2 }, { from: ['tower', -3, 2.4, 18], to: ['tower', 2.2, 2.4, 24], up: 2 },
  { from: ['tower', 1.6, -2.6, 24], to: ['shrine', 10, 13.6], up: 4.5 }, { from: ['town', -7.4, -8.4], to: ['town', -17, -7.4, 10.5], up: 5 }, { from: ['shrine', 15, 13], to: ['bridge', -4, -17], up: 12 }, { from: ['wind', 15, 4.8], to: ['farm', -24, 1], up: 10 },
  { from: ['power', -2, 18.4], to: ['port', -2, -28], up: 10 }, { from: ['port', -20, 6], to: ['ring', 2, 9], up: 9 }, { from: ['ring', -7, 4.6], to: ['town', 29, 8], up: 8 }, { from: ['ship', 7, 7], to: ['tower', 1, -8.6], up: 9 },
];
const WOODS = [[-108, -22, 44, 0.85], [-58, -44, 24, 0.5], [8, -94, 34, 0.5], [-70, 40, 24, 0.42], [28, 86, 20, 0.4], [60, -24, 20, 0.34], [-104, 52, 26, 0.5], [70, 46, 16, 0.3], [-20, -34, 26, 0.3], [110, 24, 18, 0.34], [-36, 74, 18, 0.34], [60, -120, 16, 0.3], [-60, -112, 24, 0.5], [-116, -84, 24, 0.5]]; // 林 [x, z, 半径, 濃さ]

// 浮いた箱を地面に着け、下をくぐると頭がつかえる低いすき間は、土台（foot）でふさぐ
function seat(F, T) {
  const G = new Physics(F.solids), all = [...F.solids], LOW = 1.95, under = (b, x, z) => { const g = T.at(x, z); return G.near(x, z).some(o => o !== b && o.y0 < b.y0 && o.y1 > g + 0.2 && x >= o.x0 && x <= o.x1 && z >= o.z0 && z <= o.z1) ? null : b.y0 - g; }; // 別の箱が下にある所は数えない
  const gaps = (b, x0, x1, z0, z1) => { let lo = Infinity, hi = -Infinity; const n = Math.max(1, Math.ceil((x1 - x0) / 0.6)), m = Math.max(1, Math.ceil((z1 - z0) / 0.6)); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const d = under(b, x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * j / m); if (d === null) continue; lo = Math.min(lo, d); hi = Math.max(hi, d); } return [lo, hi]; };
  for (const b of all) {
    if (b.k === 'bound' || b.k === 'shield') continue; let [lo, hi] = gaps(b, b.x0, b.x1, b.z0, b.z1); if (hi < 0.05 || lo > LOW && b.k !== 'tpost') continue;
    if (lo > 0 && ['boat', 'car', 'rock', 'trunk'].includes(b.k)) { b.y -= lo; b.y0 -= lo; b.y1 -= lo; hi -= lo; lo = 0; } // 形の決まったものは、伸ばさずに下ろす
    if ((hi < LOW + 0.3 || b.k === 'tpost') && !['boat', 'car'].includes(b.k)) { b.y0 -= hi + 0.05; b.h = b.y1 - b.y0; b.y = (b.y0 + b.y1) / 2; continue; }
    const X = b.x1 - b.x0 > b.z1 - b.z0, a = X ? b.x0 : b.z0, L = (X ? b.x1 : b.z1) - a, n = Math.max(1, Math.ceil(L)); let run = null; // 長いものは、低い所だけを輪切りにしてふさぐ
    for (let i = 0; i <= n; i++) { const u = a + L * i / n, v = a + L * (i + 1) / n, g = i < n && (X ? gaps(b, u, v, b.z0, b.z1) : gaps(b, b.x0, b.x1, u, v)), bad = g && g[0] < LOW && g[1] > 0.05; if (bad) run = run ? [run[0], v, Math.max(run[2], g[1])] : [u, v, g[1]]; else if (run) { const [p, q, d] = run, x0 = X ? p : b.x0, x1 = X ? q : b.x1, z0 = X ? b.z0 : p, z1 = X ? b.z1 : q, h = d + 0.05; F.solids.push({ k: 'foot', of: b.k, w: x1 - x0, h, d: z1 - z0, x: (x0 + x1) / 2, y: b.y0 - h / 2, z: (z0 + z1) / 2, x0, x1, y0: b.y0 - h, y1: b.y0, z0, z1, at: b.at }); run = null; } }
  }
}

export function buildField() {
  const F = { solids: [], things: [] }, T = makeTerrain(), B = { x: HALF - 3, z: HALF - 3 }; let seed = 20270102; const R = (a = 0, b = 1) => { seed = seed * 16807 % 2147483647; return a + seed / 2147483647 * (b - a); };
  for (const s of [-1, 1]) for (const [w, d, x, z] of [[2, B.z * 2 + 4, s * (B.x + 1), 0], [B.x * 2 + 4, 2, 0, s * (B.z + 1)]]) new Kit(F, { x: 0, z: 0, y: -8 }).b('bound', w, 90, d, x, 0, z, { air: true });
  for (const id in BUILD) { const a = F.solids.length; BUILD[id](new Kit(F, id)); for (let i = a; i < F.solids.length; i++) F.solids[i].at = id; }
  const W = new Kit(F, { x: 0, z: 0, y: 0 }); bridges(W); highway(new Kit(F, { x: 42.4, z: 0, y: 0 }), T);
  // 廃墟、壊れた車、道の明かり、道しるべ
  for (const [x, z, q, big] of RUINS) { const y = T.at(x, z) - 0.35, put = (u, v, w, h, c) => W.b('rubble', q ? 0.7 : w, h + 0.35, q ? w : 0.7, x + (q ? v : u), y, z + (q ? u : v), { q, v: c }); put(-2.4, 0, 3.6, 1.2, 0); put(2, 0, 2.2, big ? 2.6 : 1.6, 1); W.b('rubble', q ? 3.2 : 0.7, 1.5, q ? 0.7 : 3.2, x + (q ? 1.9 : 3), y, z + (q ? 3 : 1.9), { q: 1 - q, v: 0 }); if (big) { put(-3.4, 4.4, 3, 2.2, 1); W.b('rock', 1.6, 1.2, 1.4, x + (q ? 3 : 0.4), y + 0.1, z + (q ? 0.4 : 3)); } }
  for (const [x, z, q, v] of WRECKS) W.b('car', q ? 2 : 4.6, 1.5, q ? 4.6 : 2, x, T.at(x, z) - 0.06, z, { q, v });
  for (const [x, z, to] of GUIDES) { const y = T.at(x, z); W.b('guide', 0.2, 2.6, 0.2, x, y, z); W.t('guide', x, y, z, { to }); }
  const busy = (x, z, r) => F.solids.some(b => b.k !== 'bound' && b.k !== 'shield' && x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r), road = (x, z, r) => ROADS.some(o => nearLine(o.p, x, z).d < o.w + r), wet = (x, z, r) => { const q = nearLine(RIVER, x, z); return q.d < mix(RIVER[q.i][2], RIVER[q.i + 1][2], q.t) + r || sea(x, z) > 0.02; }, home = (x, z, r) => Object.values(PLACES).some(p => gap(p, x, z) < r);
  for (const o of ROADS) { let left = 8, n = 0; for (let i = 0; i < o.p.length - 1; i++) { const [ax, az] = o.p[i], [bx, bz] = o.p[i + 1], L = Math.hypot(bx - ax, bz - az); for (let s = left; s < L; s += 17) { const e = n++ % 2 ? 1 : -1, x = ax + (bx - ax) * s / L - (bz - az) / L * e * (o.w + 1.3), z = az + (bz - az) * s / L + (bx - ax) / L * e * (o.w + 1.3); if (!wet(x, z, 2) && !home(x, z, 1) && !busy(x, z, 1) && !road(x, z, 0.6)) W.b('lamp', 0.24, 5, 0.24, x, T.at(x, z) - 0.1, z, { v: 2, ry: Math.atan2((bz - az) * e, -(bx - ax) * e) }); } left = 9; } }
  // 宝箱、拠点、飛び台を、足もとの高さに合わせて置く。上に何かがあって開けられない所は、テストで見つける
  const top = (x, z, y) => { let g = T.at(x, z); for (const b of F.solids) if (b.k !== 'bound' && b.k !== 'shield' && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 <= y + 0.6 && b.y1 > g) g = b.y1; return g; }, spot = (id, [x, z, h = 0]) => { const p = PLACES[id], X = p.x + x, Z = p.z + z; return { x: X, y: top(X, Z, p.y + h), z: Z }; };
  const sites = [...SITES, FORT].map(s => { const on = L => L.map(q => spot(s.id, q)), p = PLACES[s.id]; return { ...s, name: p.name, x: p.x, z: p.z, y: p.y, r: p.r || Math.max(p.w, p.d) / 2, flag: spot(s.id, s.flag), chest: spot(s.id, s.chest), back: on(s.back), posts: on(s.posts), rear: on(s.rear), ...(s.boss && { boss: spot(s.id, s.boss) }) }; });
  const chests = [...Object.entries(CHESTS).flatMap(([id, L]) => L.map((q, i) => ({ ...spot(id, q), at: id, id: id + i }))), ...WILD_CHESTS.map(([x, z, y], i) => ({ x, z, y: top(x, z, y ?? 99), at: 'wild', id: 'wild' + i }))], camps = CAMPS.map(c => ({ id: c.id, kits: c.kits, name: PLACES[c.id].name, x: PLACES[c.id].x, z: PLACES[c.id].z, at: c.at.map(q => spot(c.id, q)) })), pads = PADS.map(({ from, to, up }) => ({ from: spot(from[0], from.slice(1)), to: spot(to[0], to.slice(1)), up }));
  // 木と岩。道、水、建物、宝箱や飛び台のまわりは空ける
  const keep = [...chests, ...pads.flatMap(p => [p.from, p.to]), ...sites.flatMap(s => s.rear)], clear = (x, z, r) => keep.every(q => Math.hypot(q.x - x, q.z - z) > r), trees = []; const kind = (x, z) => { const near = id => Math.hypot(x - PLACES[id].x, z - PLACES[id].z); return near('shrine') < 52 ? R() < 0.45 ? 'maple' : R() < 0.3 ? 'ginkgo' : 'sugi' : near('fort') < 52 ? 'dead' : near('beach') < 34 || x > 112 ? 'palm' : x < -52 || z < -84 ? R() < 0.72 ? 'sugi' : 'broad' : near('town') < 58 && R() < 0.28 ? 'sakura' : R() < 0.84 ? 'broad' : 'sugi'; };
  for (let j = -HALF; j < HALF; j += 5.8) for (let i = -HALF; i < HALF; i += 5.8) {
    const x = i + R(0.3, 5.5), z = j + R(0.3, 5.5), q = R(), y = T.at(x, z); let k = 0.075; for (const [a, b, r, d] of WOODS) k = Math.max(k, d * (1 - sm(r * 0.45, r, Math.hypot(x - a, z - b)))); if (Math.abs(x) > HALF - 5 || Math.abs(z) > HALF - 5 || wet(x, z, 3) || road(x, z, 2.2) || home(x, z, 2.5) || T.steep(x, z) || y > 24 || busy(x, z, 1.4) || !clear(x, z, 3.4)) continue;
    if (q < k) { const v = kind(x, z), s = R(0.85, 1.35); trees.push({ v, x, y, z, s, ry: R(0, 6.28) }); W.b('trunk', 0.5, 4, 0.5, x, y - 0.3, z); } else if (q > 0.955 - 0.05 * sm(8, 16, y)) { const s = R(0.8, 2), h = s * R(0.7, 1.25); W.b('rock', s * 1.5, h + 0.4, s * 1.35, x, y - 0.4, z, { ry: R(0, 6.28) }); }
  }
  seat(F, T);
  // 瓦屋根は、段々の箱を重ねた形で当てる。弾が止まり、上にも乗れる
  for (const t of F.things) if (t.k === 'gable' || t.k === 'roof') { const hip = t.k === 'roof', n = Math.ceil(t.h / 0.52), sag = hip || t.v ? 0 : 0.4, up = a => hip ? (1 - a) * (0.42 + 0.58 * (1 - a)) : (1 - a) * (1 - sag * a), g = t.w * 0.3, a0 = 1 - (t.w / 2 - g) * 2 / t.d; for (let i = 0; i < n; i++) { let a = 1; while (up(a) < (i + 0.5) / n) a -= 0.01; W.b('eave', hip ? 2 * (g + Math.max(0, a - a0) / (1 - a0) * (t.w / 2 - g)) : t.w, t.h / n, t.d * a, t.x, t.y + t.h * i / n, t.z); } }
  // 何もない開けた所。乱入の場所に使う
  const open = []; for (let x = -HALF + 16; x < HALF - 16; x += 7) for (let z = -HALF + 16; z < HALF - 16; z += 7) { const y = T.at(x, z); if (y > 14 || wet(x, z, 4) || busy(x, z, 3) || home(x, z, 9) || gap(PLACES.town, x, z) < 15 || gap(PLACES.fort, x, z) < 16) continue; let d = 0; for (let i = 0; i < 8; i++) d = Math.max(d, Math.abs(T.at(x + Math.sin(i * 0.785) * 3, z + Math.cos(i * 0.785) * 3) - y)); if (d < 0.9) open.push({ x, y, z }); }
  const views = VIEWS.map(([id, x, z, h, name]) => ({ ...(id ? spot(id, [x, z, h]) : { x, y: top(x, z, h), z }), name }));
  const cars = PARKS.map(([id, x, z, yaw, kind = 'car']) => ({ at: id, ...spot(id, [x, z]), yaw, kind })), rings = AIR.map(([x, y, z]) => ({ x, y, z }));
  const luck = MIKUJI.map(([id, a, b]) => ({ at: id, box: spot(id, a), tie: spot(id, b) }));
  const mech = { ...spot('fort', [0, 4]), r: 2.2, top: 3.3 }; mech.top += mech.y; const face = (q, to) => Math.atan2(q.x - to.x, q.z - to.z), homes = HOME.map(q => { const p = spot('town', q); return { ...p, yaw: face(p, PLACES.town) + Math.PI }; });
  return { stage: 'roam', bounds: B, terrain: T, solids: F.solids, things: [...F.things, ...trees.map(t => ({ k: 'tree', ...t }))], sites, camps, chests, pads, luck, cars, rings, open, views, homes, spawns: [homes, homes], line: [homes, homes], mech, range: homes[0], zones: [], points: [PLACES.town, ...Object.values(PLACES)].map(p => ({ x: p.x, y: p.y, z: p.z })) };
}
let made = null; export const field = () => made ||= buildField(); // 土地は一度だけ作り、ルールと絵で同じものを使う
