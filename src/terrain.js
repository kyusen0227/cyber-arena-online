// 起伏のある地面。2mごとの高さの表を、描く形と当たり判定の両方で使う。
// 広い場所でも重くならないように、弾は通る区画だけを調べ、経路はCPUが通る所だけをその場で作る。
import { MOVE, MECH } from './config.js';
import { Physics, CELL } from './physics.js';
import { Nav, DIRS } from './nav.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), CLIFF = 1.04; // この傾き(約46度)より急な所には立てない
export class Terrain {
  // f(x,z)=高さ half=中心から端まで
  constructor(f, half, cell = 2) {
    const n = this.n = Math.round(half * 2 / cell), m = n + 1, H = this.H = new Float32Array(m * m); Object.assign(this, { half, cell, m }); let top = -Infinity, low = Infinity;
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const h = H[j * m + i] = f(i * cell - half, j * cell - half); top = Math.max(top, h); low = Math.min(low, h); } this.top = top; this.low = low;
  }
  // その場所の三角形。四角は、右手前と左奥を結ぶ線で2つに分ける
  tri(x, z) {
    const { H, m, n, cell, half } = this, u = clamp((x + half) / cell, 0, n - 1e-6), v = clamp((z + half) / cell, 0, n - 1e-6), i = Math.floor(u), j = Math.floor(v), p = u - i, q = v - j, k = j * m + i, b = H[k + 1], c = H[k + m], R = this.r ||= { y: 0, gx: 0, gz: 0 };
    if (p + q <= 1) { const a = H[k]; R.y = a + (b - a) * p + (c - a) * q; R.gx = (b - a) / cell; R.gz = (c - a) / cell; } else { const d = H[k + m + 1]; R.y = d + (c - d) * (1 - p) + (b - d) * (1 - q); R.gx = (d - c) / cell; R.gz = (d - b) / cell; } return R;
  }
  at(x, z) { return this.tri(x, z).y; }
  steep(x, z) { const t = this.tri(x, z); return t.gx * t.gx + t.gz * t.gz > CLIFF * CLIFF; }
  normal(x, z, e = 1) { const gx = (this.at(x + e, z) - this.at(x - e, z)) / 2 / e, gz = (this.at(x, z + e) - this.at(x, z - e)) / 2 / e, l = Math.hypot(gx, 1, gz); return { x: -gx / l, y: 1 / l, z: -gz / l }; }
}

export class FieldPhysics extends Physics {
  constructor(solids, terrain) { super(solids); this.terrain = terrain; this.deep = -Infinity; this.shots = new Map([...this.grid].map(([k, L]) => [k, L.filter(b => !b.see)])); } // see=柵など、体は通れないが弾は通るもの
  add(list) { for (const b of list) { this.solids.push(b); for (let i = Math.floor((b.x0 - 1) / CELL); i <= Math.floor((b.x1 + 1) / CELL); i++) for (let j = Math.floor((b.z0 - 1) / CELL); j <= Math.floor((b.z1 + 1) / CELL); j++) { const k = i * 1000 + j; for (const G of b.see ? [this.grid] : [this.grid, this.shots]) G.has(k) ? G.get(k).push(b) : G.set(k, [b]); } } } // 人が置いた物
  drop(list) { const S = new Set(list); this.solids = this.solids.filter(b => !S.has(b)); for (const G of [this.grid, this.shots]) for (const [k, L] of G) if (L.some(b => S.has(b))) G.set(k, L.filter(b => !S.has(b))); } // 門を開けるときなど
  solid(x, z, y, h, r) { return this.near(x, z).some(b => b.k !== 'bound' && x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r && b.y1 > y + MOVE.step && b.y0 < y + h); } // 建物だけを調べる。空を飛ぶもの用
  base(x, z) { return this.terrain.at(x, z); } // deep=これより低い地面は深い水の底。歩いては入れない
  blocked(x, z, y, h, r) { const g = this.terrain.at(x, z); return g < this.deep && y < this.deep + 0.5 || g > y + MOVE.step || g > y + 1e-3 && this.terrain.steep(x, z) || super.blocked(x, z, y, h, r); }
  settle(a, dt) { // 急な崖には立てず、下へすべる
    const t = this.terrain.tri(a.x, a.z), l = Math.hypot(t.gx, t.gz); if (l <= CLIFF || a.y > t.y + 0.02) return; const s = 7 * dt, x = a.x - t.gx / l * s, z = a.z - t.gz / l * s;
    const deep = this.deep; this.deep = -Infinity; if (!this.blocked(x, z, a.y)) { a.x = x; a.z = z; } this.deep = deep; a.y = this.ground(a.x, a.z, a.y); a.air = true; a.coyote = 0; // がけの下が深い水なら、そのまま落ちて、少し前の場所へ戻る（roam.js）
  }
  ray(o, d, max, list) { const b = list ? this.hit(o, d, max, list) : this.walk(o, d, max); return this.soil(o, d, b ? b.t : max) || b; }
  walk(o, d, max) { // 通る区画の箱だけを、手前から順に調べる
    let i = Math.floor(o.x / CELL), j = Math.floor(o.z / CELL), best = null; const si = Math.sign(d.x), sj = Math.sign(d.z), ax = Math.abs(d.x), az = Math.abs(d.z);
    let tx = ax < 1e-9 ? Infinity : ((si > 0 ? i + 1 : i) * CELL - o.x) / d.x, tz = az < 1e-9 ? Infinity : ((sj > 0 ? j + 1 : j) * CELL - o.z) / d.z;
    for (;;) {
      const L = this.shots.get(i * 1000 + j), out = Math.min(tx, tz); if (L) best = this.hit(o, d, best ? best.t : max, L) || best;
      if (best && best.t <= out || out >= max) return best; if (tx < tz) { i += si; tx += CELL / ax; } else { j += sj; tz += CELL / az; }
    }
  }
  soil(o, d, max) { // 地面をくぐる所を、1mずつ進んで探す
    const T = this.terrain; if (d.y >= 0 && o.y >= T.top) return null; let a = o.y > T.top ? Math.max(0, (o.y - T.top) / -d.y - 0.01) : 0; if (a >= max) return null; // 端数で地面の下から始まらないよう、少し手前から
    const step = Math.min(6, 1 / Math.max(1e-6, Math.hypot(d.x, d.z))), up = t => o.y + d.y * t - T.at(o.x + d.x * t, o.z + d.z * t); let h = up(a);
    while (a < max) {
      const b = Math.min(max, a + step), g = up(b);
      if (h >= 0 && g < 0) { let lo = a, hi = b; for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; if (up(m) >= 0) lo = m; else hi = m; } return { t: lo, n: T.normal(o.x + d.x * lo, o.z + d.z * lo), solid: null }; }
      if (d.y >= 0 && o.y + d.y * b > T.top) return null; a = b; h = g;
    }
    return null;
  }
}

const RISE = 0.95, WET = 1.7; // 1mで上がれる高さと、水の中を歩くときの遠回りの度合い
class Link {
  constructor(a, n, c) { this.a = a; this.n = n; this.c = c; }
  get big() { const a = this.a, n = this.n; return this.b ??= a.big && n.big && !a.nav.phys.blocked((a.x + n.x) / 2, (a.z + n.z) / 2, Math.max(a.y, n.y) + 0.1, MECH.height, MECH.radius); }
}
class Spot { // 経路の点。つながりは、初めて通るときに調べる
  constructor(nav, i, j, x, y, z, soil) { Object.assign(this, { nav, i, j, x, y, z, soil, list: null, b: undefined, g: 0, f: 0, from: null, run: 0 }); }
  get links() { return this.list ||= this.nav.link(this); }
  get big() { return this.b ??= !this.nav.phys.blocked(this.x, this.z, this.y + 0.1, MECH.height, MECH.radius); }
}
export class FieldNav extends Nav {
  // water=この高さより低い地面は、水の中とみなして避けぎみにする
  constructor(phys, bounds, { cap = 5000, water = -Infinity } = {}) { super(phys, bounds, true); Object.assign(this, { cap, near: true, w: 1.2, water, made: 0 }); }
  col(i, j) {
    const k = i * 1000 + j; let c = this.cols.get(k); if (c) return c; this.cols.set(k, c = []); const B = this.bounds, P = this.phys, x = i + 0.5, z = j + 0.5; if (i < -B.x || i >= B.x || j < -B.z || j >= B.z) return c;
    const s = P.base(x, z), hs = new Map(); if (!P.terrain.steep(x, z)) hs.set(s, true); for (const b of P.near(x, z)) if (b.k !== 'bound' && b.k !== 'eave' && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 > s) hs.set(b.y1, false);
    for (const [y, soil] of hs) if (!P.blocked(x, z, y) && Math.abs(P.ground(x, z, y) - y) <= MOVE.step) { c.push(new Spot(this, i, j, x, y, z, soil)); this.made++; } return c;
  }
  link(n) {
    const P = this.phys, out = [], under = m => m.y < n.y - MOVE.step && P.ground(m.x, m.z, n.y, 0.05) > m.y + MOVE.step, side = (i, j) => this.col(i, j).some(m => Math.abs(m.y - n.y) <= (n.soil && m.soil ? RISE : 0.01));
    for (const [dx, dz] of DIRS) {
      if (dx && dz && !(side(n.i + dx, n.j) && side(n.i, n.j + dz))) continue;
      for (const m of this.col(n.i + dx, n.j + dz)) {
        const dy = m.y - n.y, soft = n.soil && m.soil; if (dy > (soft ? RISE : 1.1) || dy < -3.2 || dx && dz && Math.abs(dy) > (soft ? RISE : 0.01) || under(m)) continue; // under=あいだに床があって、落ちられない
        if (soft || dy > MOVE.step) { let y = n.y, bad = false; for (let k = 1; k <= 5; k++) { const x = n.x + dx * k / 5, z = n.z + dz * k / 5; if (P.blocked(x, z, y)) { bad = true; break; } y = P.ground(x, z, y); } if (bad || Math.abs(y - m.y) > MOVE.step) continue; } // 細かい階段は、実際に歩いてみて確かめる
        else if (P.blocked((n.x + m.x) / 2, (n.z + m.z) / 2, Math.max(n.y, m.y)) || dy < -MOVE.step && P.blocked(m.x, m.z, n.y)) continue;
        out.push(new Link(n, m, (Math.hypot(dx, dz) + (dy < -MOVE.step && !soft ? 1.5 : Math.abs(dy))) * (m.soil && m.y < this.water ? WET : 1)));
      }
    }
    // 台のふちの真下は、体がつかえて点がない。1つ先の点へ飛び降りる道も作り、屋根や箱の上に取り残されないようにする
    if (!n.soil) for (const [dx, dz] of DIRS.slice(0, 4)) {
      if (this.col(n.i + dx, n.j + dz).some(m => m.y < n.y + 1.1 && m.y > n.y - 3.2)) continue; let run = 0; for (let k = 1; k <= 10 && run === k - 1; k++) if (!P.blocked(n.x + dx * k / 5, n.z + dz * k / 5, n.y)) run = k; if (run < 10) continue;
      for (const m of this.col(n.i + dx * 2, n.j + dz * 2)) if (m.y < n.y - 0.05 && m.y > n.y - 3.2 && !under(m)) out.push(new Link(n, m, 3.5));
    }
    return out;
  }
  // p のまわり r メートルを、近い方から1回に n マスずつ先に調べておく。CPUが初めて通るときに、計算がまとまって重くならない
  warm(p, r, n) {
    const i = Math.floor(p.x), j = Math.floor(p.z), W = this.ring ||= { i, j, k: 0, t: 0 }; if (Math.hypot(W.i - i, W.j - j) > r * 0.3) Object.assign(W, { i, j, k: 0, t: 0 });
    for (let tries = n * 12; n > 0 && tries > 0 && W.k <= r; tries--) { const k = W.k, t = W.t, [x, z] = !k ? [0, 0] : t < 2 * k ? [t - k, -k] : t < 4 * k ? [k, t - 3 * k] : t < 6 * k ? [5 * k - t, k] : [-k, 7 * k - t]; if (++W.t >= Math.max(1, 8 * k)) { W.k++; W.t = 0; } const c = this.col(W.i + x, W.j + z); if (c.done) continue; c.done = true; for (const s of c) s.links; n--; }
  }
  // 地面の高さに合わせて、まっすぐ歩いて行けるか
  straight(a, b, big = false) {
    const P = this.phys, T = P.terrain, l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(l / 0.5)); let y = a.y;
    for (let i = 1; i <= n; i++) { const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n, g = P.ground(x, z, y, 0.1); if (g - y > MOVE.step || y - g > 0.4 || g > y + 1e-3 && g < T.at(x, z) + 0.02 && T.steep(x, z) || P.blocked(x, z, big ? g + 0.1 : g, big ? MECH.height : MOVE.height, big ? MECH.radius + 0.08 : 0.5)) return false; y = g; }
    return Math.abs(y - b.y) < 0.35;
  }
}
