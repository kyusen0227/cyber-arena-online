// 箱だけで構成された地形との当たり判定。描画には依存しない。
import { MOVE } from './config.js';

export const CELL = 6;

export class Physics {
  constructor(solids) {
    this.solids = solids;
    this.grid = new Map();
    for (const b of solids)
      for (let i = Math.floor((b.x0 - 1) / CELL); i <= Math.floor((b.x1 + 1) / CELL); i++)
        for (let j = Math.floor((b.z0 - 1) / CELL); j <= Math.floor((b.z1 + 1) / CELL); j++) {
          const k = i * 1000 + j;
          if (!this.grid.has(k)) this.grid.set(k, []);
          this.grid.get(k).push(b);
        }
  }
  near(x, z) { return this.grid.get(Math.floor(x / CELL) * 1000 + Math.floor(z / CELL)) || []; }
  base() { return 0; } // 地面の高さ。起伏のある場所は terrain.js で決める

  blocked(x, z, y, h = MOVE.height, r = MOVE.radius) {
    for (const b of this.near(x, z))
      if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r &&
          b.y1 > y + MOVE.step && b.y0 < y + h) return true;
    return false;
  }
  ground(x, z, y, r = 0.3) {
    let g = this.base(x, z);
    for (const b of this.near(x, z))
      if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r &&
          b.y1 <= y + MOVE.step && b.y1 > g) g = b.y1;
    return g;
  }
  ceiling(x, z, y, h, r = 0.3) {
    let c = Infinity;
    for (const b of this.near(x, z))
      if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r &&
          b.y0 >= y + h - 0.05 && b.y0 < c) c = b.y0;
    return c;
  }
  // 最初に当たる面までの距離と法線。何にも当たらなければ null
  ray(o, d, max, list = this.solids) { const b = this.hit(o, d, max, list); return this.soil(o, d, b ? b.t : max) || b; }
  soil(o, d, max) { const f = d.y < 0 ? -o.y / d.y : 0; return f > 0 && f < max ? { t: f, n: { x: 0, y: 1, z: 0 }, solid: null } : null; }
  hit(o, d, max, list) { // 箱だけを調べる
    let best = null, t = max;
    for (const b of list) {
      let t0 = 0, t1 = t, ax = 0, sg = 0, miss = false;
      for (let a = 0; a < 3; a++) {
        const oo = a === 0 ? o.x : a === 1 ? o.y : o.z, dd = a === 0 ? d.x : a === 1 ? d.y : d.z;
        const lo = a === 0 ? b.x0 : a === 1 ? b.y0 : b.z0, hi = a === 0 ? b.x1 : a === 1 ? b.y1 : b.z1;
        if (Math.abs(dd) < 1e-9) { if (oo < lo || oo > hi) { miss = true; break; } continue; }
        let n = (lo - oo) / dd, f = (hi - oo) / dd, s = -1;
        if (n > f) { const q = n; n = f; f = q; s = 1; }
        if (n > t0) { t0 = n; ax = a; sg = s; }
        if (f < t1) t1 = f;
        if (t0 > t1) { miss = true; break; }
      }
      if (miss || t0 <= 0 || t0 >= t) continue;
      t = t0;
      best = { t, n: { x: ax === 0 ? sg : 0, y: ax === 1 ? sg : 0, z: ax === 2 ? sg : 0 }, solid: b };
    }
    return best;
  }
  clear(a, b) {
    const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, l = Math.hypot(d.x, d.y, d.z);
    if (l < 1e-6) return true;
    d.x /= l; d.y /= l; d.z /= l;
    return !this.ray(a, d, l);
  }
}
