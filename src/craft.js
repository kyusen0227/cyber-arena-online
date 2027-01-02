// 自分で作る遊び。ブロック、壁、灯り、看板などを土地に置き、こわす。置ける場所の判定と、当たり判定、保存の形を受け持つ。
// 見た目は craft-view.js、操作と部品の一覧は craft-ui.js。画面には依存しない。
// 置いた物は [部品, x, z, 高さ(25cmきざみ), 向き, 色, 文字]。x と z は 1m きざみの整数で、そのまま保存も通信もできる。
import { CRAFT, CAR, MOVE } from './config.js';
import { HALF, PLACES, gap } from './field.js';

// 箱は [中心x, 下の高さ, 中心z, 幅, 高さ, 奥行き]。向き 0 のとき正面は +z
// at=置く升目 cell=2m の升目の中 edge=升目の境目 free=1m きざみ  hull=ほかの物と重なるかを見る大きさ  solid=体や弾が当たる箱（なければ hull と同じ） leg=斜面で下へ伸ばす
const POST = 0.1;
export const PARTS = {
  box: { label: 'ブロック', at: 'cell', hull: [2, 2, 2], leg: true },
  slab: { label: '台', at: 'cell', hull: [2, 1, 2], leg: true },
  stair: { label: '階段', at: 'edge', hull: [2, 3, 4], solid: [...Array(10)].map((_, i) => [0, 0, 1.8 - i * 0.4, 2, (i + 1) * 0.3, 0.4]), leg: true },
  floor: { label: '床・屋根', at: 'cell', hull: [2, 0.2, 2], flat: true, leg: true },
  wall: { label: '壁', at: 'edge', hull: [2, 3, 0.2], thin: true, leg: true },
  window: { label: '窓の壁', at: 'edge', hull: [2, 3, 0.2], thin: true, leg: true, solid: [[0, 0, 0, 2, 1, 0.2], [0, 2.2, 0, 2, 0.8, 0.2], [-0.85, 1, 0, 0.3, 1.2, 0.2], [0.85, 1, 0, 0.3, 1.2, 0.2]] },
  door: { label: '入口', at: 'edge', hull: [2, 3, 0.2], thin: true, leg: true, solid: [[0, 2.4, 0, 2, 0.6, 0.2], [-1 + POST / 2, 0, 0, POST, 2.4, 0.2], [1 - POST / 2, 0, 0, POST, 2.4, 0.2]] },
  fence: { label: '柵', at: 'edge', hull: [2, 1, 0.16], thin: true, leg: true },
  lamp: { label: '灯り', at: 'free', hull: [0.5, 2.6, 0.5], solid: [[0, 0, 0, 0.24, 2.4, 0.24]], light: [7, 0xffb260, 0.95, 2.2] },
  neon: { label: '光の線', at: 'edge', hull: [2, 0.16, 0.16], thin: true, line: true, solid: [], light: [3.4, null, 0.5, 0.4] },
  sign: { label: '看板', at: 'edge', hull: [2, 2, 0.3], thin: true, line: true, solid: [[0, 1, 0, 1.9, 0.9, 0.3], [-0.8, 0, 0, 0.14, 1, 0.14], [0.8, 0, 0, 0.14, 1, 0.14]], text: true },
  bench: { label: 'ベンチ', at: 'free', hull: [1.8, 0.5, 0.6] },
  tree: { label: '桜の木', at: 'free', hull: [0.9, 4, 0.9], solid: [[0, 0, 0, 0.5, 4, 0.5]] },
  flag: { label: '拠点の旗', at: 'free', hull: [0.6, 4, 0.6], solid: [[0, 0, 0, 0.16, 4, 0.16]], one: true },
};
export const KEYS = Object.keys(PARTS); // 保存と通信では、この並びの番号を使う。新しい部品は最後に足す
export const HUES = [['木', 0xc79a66], ['白', 0xf2ede2], ['朱', 0xc8402c], ['藍', 0x2f5f9e], ['緑', 0x4f8a5c], ['黄', 0xe6b23c], ['桃', 0xe88aa6], ['墨', 0x3a3a42]].map(([label, c]) => ({ label, c }));
export const WORDS = ['ようこそ', 'わが家', 'ひみつ基地', 'おみせ', 'この先→', '立入禁止'];

const KEY = 'ca-next-made', int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, clean = t => [...String(t ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').trim()].slice(0, CRAFT.text).join('');
export const cleanText = clean;
// 1つ分。形がおかしければ null。升目に合わない場所も受け付けない
export function cleanPiece(q) {
  if (!Array.isArray(q) || !int(q[0], 0, KEYS.length - 1) || !int(q[1], -HALF, HALF) || !int(q[2], -HALF, HALF) || !int(q[3], -16, CRAFT.top * 4) || !int(q[4], 0, 3) || !int(q[5], 0, HUES.length - 1)) return null;
  const P = PARTS[KEYS[q[0]]], [ox, oz] = P.at === 'free' ? [0, 0] : P.at === 'cell' || !(q[4] % 2) ? [1, P.at === 'cell' ? 1 : 0] : [0, 1]; if (P.at !== 'free' && (Math.abs(q[1] % 2) !== ox || Math.abs(q[2] % 2) !== oz)) return null;
  return P.text ? [...q.slice(0, 6), clean(q[6]) || WORDS[0]] : q.slice(0, 6);
}
export const cleanMade = o => { const L = Array.isArray(o) ? o : o?.L; return Array.isArray(L) ? L.slice(0, CRAFT.max).map(cleanPiece).filter(Boolean) : []; };
export const loadMade = () => { try { return cleanMade(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return []; } };
export const saveMade = L => { try { localStorage.setItem(KEY, JSON.stringify({ v: 1, L })); } catch { /* 保存できなくても遊べる */ } };

// 向きを付けた箱 {x0..z1}
const turn = (p, [x, y, z, w, h, d]) => { const s = [0, 1, 0, -1][p.r], c = [1, 0, -1, 0][p.r], X = p.x + c * x + s * z, Z = p.z - s * x + c * z, W = p.r % 2 ? d : w, D = p.r % 2 ? w : d; return { x: X, z: Z, w: W, d: D, h, x0: X - W / 2, x1: X + W / 2, y0: p.y + y, y1: p.y + y + h, z0: Z - D / 2, z1: Z + D / 2 }; };
const over = (a, b, m) => a.x0 < b.x1 - m && a.x1 > b.x0 + m && a.z0 < b.z1 - m && a.z1 > b.z0 + m && a.y0 < b.y1 - m && a.y1 > b.y0 + m;
// 保存の並びから、部品を作る
export function piece(q) { const k = KEYS[q[0]], P = PARTS[k], p = { q, k, P, x: q[1], z: q[2], y: q[3] / 4, r: q[4], c: q[5], t: q[6] || '', leg: 0 }; p.box = turn(p, [0, 0, 0, ...P.hull]); return p; }
const same = (a, b) => a.q.every((v, i) => v === b.q[i]);

export class Craft {
  // S=オープンワールドの試合
  constructor(S, L = []) { this.S = S; this.list = []; this.ver = 0; for (const q of L) this.add(piece(q)); }
  data() { return this.list.map(p => p.q); }
  get flag() { return this.list.find(p => p.k === 'flag') || null; }
  // 升目。同じ所に同じ種類は1つだけ
  clash(p, o) {
    if (p.P.thin && o.P.thin) return p.x === o.x && p.z === o.z && !p.P.line === !o.P.line && (!p.P.line || p.k === o.k) && Math.min(p.box.y1, o.box.y1) - Math.max(p.box.y0, o.box.y0) > 0.05; if (p.P.thin || o.P.thin) return false; if (p.P.flat && o.P.flat) return p.x === o.x && p.z === o.z && Math.abs(p.y - o.y) < 0.9;
    if (p.P.flat || o.P.flat) { const f = p.P.flat ? p : o, b = f === p ? o : p; return over(f.box, b.box, 0.1) && f.y > b.box.y0 + 0.1 && f.y < b.box.y1 - 0.3; } return over(p.box, o.box, 0.1);
  }
  // 足もとの地面。[低い所, 高い所]
  ground(p) { const T = this.S.map.terrain, b = p.box, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2; let lo = Infinity, hi = -Infinity; for (const [u, v] of [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1], [x, z]]) { const y = T.at(u, v); lo = Math.min(lo, y); hi = Math.max(hi, y); } return [lo, hi]; }
  // 斜面で足もとにすき間ができるときに、下へ伸ばす長さ。下に別の部品があれば伸ばさない
  legs(p) { if (!p.P.leg) return 0; const [lo, hi] = this.ground(p), b = p.box; return p.y < hi + 1.2 && !this.list.some(({ box: o }) => p.x > o.x0 - 0.02 && p.x < o.x1 + 0.02 && p.z > o.z0 - 0.02 && p.z < o.z1 + 0.02 && o.y0 < b.y0 - 0.1 && o.y1 > b.y0 - 0.3) ? Math.max(0, p.y - lo + 0.1) : 0; }
  // 置けない理由。置けるなら空
  why(p) {
    if (this.list.length >= CRAFT.max && !(p.P.one && this.flag)) return `置けるのは${CRAFT.max}個まで`; if (p.y > CRAFT.top || Math.abs(p.x) > HALF - 6 || Math.abs(p.z) > HALF - 6) return 'これ以上は広げられない';
    for (const o of this.list) if (!(p.P.one && o.k === p.k) && this.clash(p, o)) return 'ほかの物と重なっている';
    const S = this.S, [lo, hi] = this.ground(p), b = p.box, near = S.phys.near(p.x, p.z); if (b.y1 < hi + 0.1) return '地面に埋まってしまう';
    const no = this.taboo(p); if (no) return no; if (p.P.text && this.list.filter(o => o.P.text).length >= CRAFT.signs) return `看板は${CRAFT.signs}枚まで`; const m = p.P.thin || p.P.flat ? 0.08 : 0.15, grown = { x0: b.x0 - 0.15, x1: b.x1 + 0.15, y0: b.y0 - 0.3, y1: b.y1 + 0.15, z0: b.z0 - 0.15, z1: b.z1 + 0.15 }; let held = b.y0 < hi + 0.6;
    for (const s of this.solids(b, near)) { if (s.craft) continue; if (over(b, s, m)) return '建物や岩と重なっている'; if (!held && over(grown, s, 0)) held = true; }
    for (const a of S.actors) if (a.alive && !a.away && a.x > b.x0 - 0.45 && a.x < b.x1 + 0.45 && a.z > b.z0 - 0.45 && a.z < b.z1 + 0.45 && a.y < b.y1 - 0.02 && a.y + 1.8 > b.y0 + 0.02 && this.boxes(p).some(s => a.x > s.x0 - 0.42 && a.x < s.x1 + 0.42 && a.z > s.z0 - 0.42 && a.z < s.z1 + 0.42 && a.y < s.y1 - MOVE.step && a.y + 1.8 > s.y0 + 0.02)) return a === S.me ? '自分と重なっている' : '人が立っている';
    for (const c of S.cars) if (!(c.gone > 0) && Math.hypot(c.x - Math.max(b.x0, Math.min(b.x1, c.x)), c.z - Math.max(b.z0, Math.min(b.z1, c.z))) < 2.7 && c.y < b.y1 && c.y + 2.5 > b.y0) return '乗り物がある';
    return held || this.list.some(o => over(grown, o.box, 0)) ? '' : '何かにくっつけて置こう';
  }
  *solids(b, near) { yield* near; const P = this.S.phys, seen = new Set([near]); for (const x of [b.x0, b.x1]) for (const z of [b.z0, b.z1]) { const L = P.near(x, z); if (!seen.has(L)) { seen.add(L); yield* L; } } }
  // ふさぐと困る所。敵の拠点、宝箱、飛び台、滑走路、人や車が現れる所
  taboo(p) {
    const S = this.S, b = p.box, F = S.map, far = q => Math.hypot(q.x - Math.max(b.x0, Math.min(b.x1, q.x)), q.z - Math.max(b.z0, Math.min(b.z1, q.z))), hit = (L, r) => L.some(q => far(q) < r && b.y0 < q.y + 3 && b.y1 > q.y - 0.5);
    for (const s of S.sites) if (s.own && gap(s, p.x, p.z) < 8) return '敵の拠点のそばには作れない'; for (const c of S.camps) if (gap(PLACES[c.id], p.x, p.z) < 8) return '敵の野営地には作れない'; if (gap(PLACES.strip, p.x, p.z) < 2) return '滑走路には作れない';
    this.keep ||= [[[...F.chests, ...F.sites.map(s => s.chest)], 1.6, '宝箱'], [F.pads.flatMap(q => [q.from, q.to]), 2, '飛び台'], [F.luck.flatMap(q => [q.box, q.tie]), 1.8, 'おみくじ'], [F.cars, CAR.r + 2.6, '車の置き場'], [[...F.homes, ...F.sites.flatMap(s => [...s.back, ...s.posts, ...s.rear, s.flag])], 1.1, '人が現れる所']];
    for (const [L, r, name] of this.keep) if (hit(L, r)) return `${name}をふさいでしまう`; const h = F.things.find(t => t.k === 'holo'); return Math.hypot(h.x - p.x, h.z - p.z) < 5 ? '広場の中央には作れない' : '';
  }
  // 当たり判定の箱。地面に接するものは、斜面のすき間を埋める足を下へ伸ばす
  boxes(p) { return (p.P.solid || [[0, 0, 0, ...p.P.hull]]).map(b => { const s = turn(p, b); if (p.leg && b[1] === 0) { s.y0 -= p.leg; s.h += p.leg; } return Object.assign(s, { k: 'made', craft: p }); }); }
  add(p) {
    p.leg = this.legs(p); p.solids = this.boxes(p); this.list.push(p); this.ver++; this.join(p); return p;
  }
  join(p) { this.S.phys?.add(p.solids); this.touch(p); }
  // 置く。q=保存の並び a=置いた人。置けなければ理由を返す
  put(q, a) {
    q = cleanPiece(q); if (!q) return '置けない形'; const p = piece(q), no = this.why(p); if (no) return no; if (p.P.one && this.flag) this.take(this.flag, a, true); this.add(p); this.S.emit('put', { p, a }); return '';
  }
  // こわす。p=この一覧の部品
  take(p, a, quiet) { const i = this.list.indexOf(p); if (i < 0) return false; this.list.splice(i, 1); this.ver++; this.S.phys.drop(p.solids); this.touch(p); this.S.emit('unput', { p, a, quiet }); return true; }
  find(q) { return this.list.find(p => same(p, { q })); }
  // 経路を、変わった所のまわりだけ調べ直す
  touch(p) {
    const N = this.S.nav; if (!N?.cols) return; const b = p.box, i0 = Math.floor(b.x0) - 2, i1 = Math.floor(b.x1) + 2, j0 = Math.floor(b.z0) - 2, j1 = Math.floor(b.z1) + 2;
    for (let i = i0 - 2; i <= i1 + 2; i++) for (let j = j0 - 2; j <= j1 + 2; j++) { const k = i * 1000 + j, L = N.cols.get(k); if (!L) continue; if (i < i0 || i > i1 || j < j0 || j > j1) for (const n of L) n.list = null; else N.cols.delete(k); } if (N.ring) N.ring.k = N.ring.t = 0;
    for (const a of this.S.actors || []) if (a.brain && Math.hypot(a.x - p.x, a.z - p.z) < 40) { a.brain.path = null; a.brain.repathT = 0; }
  }
  under(a) { return !!this.list.length && this.S.phys.near(a.x, a.z).some(b => b.craft && a.x > b.x0 && a.x < b.x1 && a.z > b.z0 && a.z < b.z1 && Math.abs(b.y1 - a.y) < 0.12); } // 自分で置いた物の上に立っているか
  // 見ている先の部品。壁などの向こうにあるものは選ばない
  look(o, d, reach = CRAFT.reach) {
    const wall = this.S.phys.ray(o, d, reach), L = []; for (const p of this.list) if (Math.abs(p.x - o.x) < reach + 3 && Math.abs(p.z - o.z) < reach + 3) L.push(Object.assign({ p }, p.box)); const h = this.S.phys.hit(o, d, reach, L); return h && (!wall || wall.solid?.craft === h.solid.p || h.t <= wall.t + 0.05) ? { p: h.solid.p, t: h.t } : wall?.solid?.craft ? { p: wall.solid.craft, t: wall.t } : null;
  }
  // 見ている先に置く場所を決める。k=部品 yaw=向き rot=回した回数 c=色 t=文字。{ p, why } を返す
  aim(a, { k, rot = 0, c = 0, t = '', quad }) {
    const S = this.S, P = PARTS[k], o = S.eye(a), d = S.aim(a.yaw, a.pitch), hit = S.phys.ray(o, d, CRAFT.reach), end = hit ? Math.max(0.6, hit.t - 0.06) : CRAFT.reach, r0 = (quad ?? Math.round(a.yaw / (Math.PI / 2))) & 3, r = r0 + rot & 3, odd = v => Math.floor(v / 2) * 2 + 1, even = v => Math.round(v / 2) * 2, n = KEYS.indexOf(k), T = S.map.terrain; let first = null;
    const own = hit?.solid?.craft, foot = Math.round((a.y - 0.05 - (P.flat ? 0.15 : 0)) * 4), tried = new Set();
    for (let s = end; s > 0.8; s -= 0.9) {
      const on = s === end && hit, step = on && own?.P.flat && P.flat && hit.n.y > 0.5, x = step ? own.x + [0, -2, 0, 2][r0] : o.x + d.x * s, y = o.y + d.y * s, z = step ? own.z + [-2, 0, 2, 0][r0] : o.z + d.z * s, X = P.at === 'free' ? Math.round(x) : P.at === 'cell' ? odd(x) : r % 2 ? even(x) : odd(x), Z = P.at === 'free' ? Math.round(z) : P.at === 'cell' ? odd(z) : r % 2 ? odd(z) : even(z), H = []; // step=床の上を見て床を選ぶと、その先へ延ばす
      const base = piece([n, X, Z, 0, r, c]), [, hi] = this.ground(base), low = Math.ceil((hi - 0.05) * 4);
      if (step) H.push(own.q[3]); else if (on && own) { if (hit.n.y > 0.5) H.push(Math.round((own.box.y1 - (own.P.flat ? 0.2 : 0)) * 4), ...(!['tree', 'lamp', 'flag'].includes(own.k) ? [Math.ceil(own.box.y1 * 4)] : [])); else if (hit.n.y < -0.5) H.push(Math.round((own.y - P.hull[1]) * 4)); else H.push(own.q[3], Math.round(own.box.y1 * 4), low); }
      else if (on && hit.solid) H.push(hit.n.y > 0.5 ? Math.ceil((hit.solid.y1 - 0.05) * 4) : Math.round((y - P.hull[1] / 2) * 4)); // もとからある建物の上や壁ぎわ
      if (y < hi + 1.2) { let best = null, far = 7; for (const q of this.list) if (q.leg && Math.abs(q.q[3] - low) < 5) { const e = Math.hypot(q.x - X, q.z - Z); if (e < far) { far = e; best = q; } } if (best) H.push(best.q[3]); H.push(low); } // となりの地面の部品と高さをそろえる
      if (!on) { const b = base.box, L = []; for (const q of this.list) { const e = q.box; if (e.x0 > b.x1 + 0.15 || e.x1 < b.x0 - 0.15 || e.z0 > b.z1 + 0.15 || e.z1 < b.z0 - 0.15) continue; if (P.flat !== !q.P.flat || !P.flat) L.push(q.q[3]); if (!q.P.flat) L.push(Math.round(e.y1 * 4)); } H.push(...[...new Set(L)].filter(h => Math.abs(h / 4 - y) < 1.8).sort((u, v) => Math.abs(u / 4 - y) - Math.abs(v / 4 - y))); } // 壁の上や床のとなりにそろえる
      if (!on) H.push(foot, Math.round((y - (P.flat ? 0 : P.hull[1] / 2)) * 4));
      for (const h of H) { if (!on && Math.abs(h / 4 + P.hull[1] / 2 - y) > P.hull[1] / 2 + 1) continue; const id = X * 1e6 + Z * 1e3 + h; if (tried.has(id)) continue; tried.add(id); const q = [n, X, Z, h, r, c]; if (P.text) q.push(t || WORDS[0]); const p = piece(q), why = this.why(p); if (!why) { p.leg = this.legs(p); return { p, why }; } first ||= { p, why }; }
    }
    return first || { p: null, why: '遠すぎる' };
  }
  // 旗のそばの、立てる所。復帰と移動に使う
  camp() {
    const f = this.flag; if (!f) return null; if (this.campV === this.ver) return this.campAt; this.campV = this.ver; const P = this.S.phys, back = []; for (let i = 0; i < 24 && back.length < 3; i++) { const t = i * 2.4, r = 1.6 + (i % 8) * 0.5, x = f.x + Math.sin(t) * r, z = f.z + Math.cos(t) * r, y = P.ground(x, z, f.y + 0.6); if (Math.abs(y - f.y) < 1.2 && !P.blocked(x, z, y) && back.every(q => Math.hypot(q.x - x, q.z - z) > 1)) back.push({ x, y, z, yaw: Math.atan2(x - f.x, z - f.z) }); }
    return this.campAt = back.length ? { id: 'mine', name: '自分の拠点', x: f.x, y: f.y, z: f.z, r: 5, back } : null;
  }
}
