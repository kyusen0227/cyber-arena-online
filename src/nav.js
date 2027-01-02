// 1m間隔の多層グリッドで経路を探す（階段、橋の上と下、飛び降りに対応）
import { MOVE, MECH } from './config.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export class Nav {
  constructor(phys, bounds) {
    this.phys = phys;
    this.nodes = [];
    this.cols = new Map();
    const key = (i, j) => i * 1000 + j;
    for (let i = -bounds.x; i < bounds.x; i++)
      for (let j = -bounds.z; j < bounds.z; j++) {
        const x = i + 0.5, z = j + 0.5, hs = new Set([0]);
        for (const b of phys.near(x, z))
          if (b.k !== 'bound' && b.k !== 'eave' && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) hs.add(+b.y1.toFixed(3));
        for (const y of hs) {
          if (phys.blocked(x, z, y) || Math.abs(phys.ground(x, z, y) - y) > MOVE.step) continue;
          const n = { id: this.nodes.length, i, j, x, y, z, big: !phys.blocked(x, z, y, MECH.height, MECH.radius), links: [], // big=メックでも通れる
            g: 0, f: 0, from: null, run: 0 };
          this.nodes.push(n);
          const k = key(i, j);
          if (!this.cols.has(k)) this.cols.set(k, []);
          this.cols.get(k).push(n);
        }
      }
    const col = (i, j) => this.cols.get(key(i, j)) || [];
    for (const n of this.nodes)
      for (const [dx, dz] of DIRS) {
        if (dx && dz) {
          const flat = (i, j) => col(i, j).some(m => Math.abs(m.y - n.y) <= 0.01);
          if (!flat(n.i + dx, n.j) || !flat(n.i, n.j + dz)) continue;
        }
        for (const m of col(n.i + dx, n.j + dz)) {
          const dy = m.y - n.y;
          if (dy > MOVE.step || dy < -3.2) continue;
          if ((dx && dz) && Math.abs(dy) > 0.01) continue;
          if (phys.blocked((n.x + m.x) / 2, (n.z + m.z) / 2, Math.max(n.y, m.y))) continue;
          if (dy < -MOVE.step && phys.blocked(m.x, m.z, n.y)) continue;
          n.links.push({ n: m, big: n.big && m.big && !phys.blocked((n.x + m.x) / 2, (n.z + m.z) / 2, Math.max(n.y, m.y), MECH.height, MECH.radius), c: Math.hypot(dx, dz) + (dy < -MOVE.step ? 1.5 : Math.abs(dy)) });
        }
      }
    this.run = 0;
  }
  nearest(p, big) {
    let best = null, bd = Infinity;
    const ci = Math.floor(p.x), cj = Math.floor(p.z);
    for (let r = 0; r < 4 && bd > 2; r++) // 真上や真下の別の階を現在地と取り違えない
      for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++)
        for (const n of this.cols.get(i * 1000 + j) || []) {
          if (big && !n.big) continue; const d = Math.hypot(n.x - p.x, n.z - p.z) + Math.abs(n.y - p.y) * 3;
          if (d < bd) { bd = d; best = n; }
        }
    return best;
  }
  path(a, b, big = false) {
    const s = this.nearest(a, big), e = this.nearest(b, big);
    if (!s || !e) return null;
    const run = ++this.run, h = n => Math.hypot(n.x - e.x, n.z - e.z);
    const heap = [];
    const push = n => {
      let i = heap.push(n) - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (heap[p].f <= heap[i].f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last; let i = 0;
        for (;;) {
          let c = i * 2 + 1; if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++;
          if (heap[i].f <= heap[c].f) break;
          [heap[i], heap[c]] = [heap[c], heap[i]]; i = c;
        }
      }
      return top;
    };
    s.run = run; s.g = 0; s.f = h(s); s.from = null; push(s);
    while (heap.length) {
      const n = pop();
      if (n === e) { const out = []; for (let c = e; c; c = c.from) out.push(c); return out.reverse(); }
      for (const l of n.links) {
        if (big && !l.big) continue; const g = n.g + l.c, m = l.n;
        if (m.run === run && m.g <= g) continue;
        m.run = run; m.g = g; m.f = g + h(m); m.from = n; push(m);
      }
    }
    return null;
  }
  // 同じ高さをまっすぐ歩けるか（経路の角を省くため）
  straight(a, b, big = false) {
    if (Math.abs(a.y - b.y) > 0.1) return false;
    const l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(l / 0.4);
    for (let i = 1; i <= n; i++) {
      const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n;
      if (this.phys.blocked(x, z, a.y, big ? MECH.height : MOVE.height, big ? MECH.radius + 0.08 : 0.5) || Math.abs(this.phys.ground(x, z, a.y, 0.1) - a.y) > 0.1) return false;
    }
    return true;
  }
}
