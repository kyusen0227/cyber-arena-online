// 左上のレーダー。自分の向きが上になる。敵は、撃ったときとメックに乗っている間だけ映る
import { TEAM } from './config.js';
import { plan as chart, known, lot, carIcon } from './roam-map.js';
import { shown } from './car.js';
const PX = 7, NEAR = 25, WIDE = 42, SHOWN = 1.7, TAU = Math.PI * 2;
export class Radar {
  constructor(canvas) { this.cv = canvas; this.g = canvas.getContext('2d'); this.maps = {}; this.seen = new Map(); this.t = 0; }
  reset() { this.seen.clear(); this.t = 0; }
  ping(a) { this.seen.set(a.id, SHOWN); }
  // 床の図は、ステージごとに一度だけ描いておく
  plan(map) {
    if (this.maps[map.stage]) return this.maps[map.stage]; const { x: X, z: Z } = map.bounds, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = X * 2 * PX; c.height = Z * 2 * PX; g.scale(PX, PX); g.translate(X, Z); g.fillStyle = 'rgba(214,222,232,.16)'; g.fillRect(-X, -Z, X * 2, Z * 2);
    const box = (b, f) => { g.fillStyle = f; g.fillRect(b.x0, b.z0, b.w, b.d); }, S = map.solids.filter(b => b.k !== 'bound').sort((a, b) => a.y1 - b.y1);
    for (const b of S) if (b.y0 < 2) box(b, b.y1 < 0.3 ? 'rgba(214,222,232,.1)' : b.y1 < 1.4 ? 'rgba(226,232,240,.34)' : 'rgba(232,238,246,.56)'); for (const b of S) if (b.y0 >= 2 && b.h < 1.5) box(b, 'rgba(190,206,226,.2)'); return this.maps[map.stage] = c;
  }
  // marks=オープンワールドの目印。広い世界では、地図と同じ絵の、まわりだけを映す
  update(dt, sim, me, marks) {
    for (const [k, v] of this.seen) if (v - dt > 0) this.seen.set(k, v - dt); else this.seen.delete(k); if ((this.t -= dt) > 0) return; this.t = 1 / 32;
    const r = this.cv.clientWidth, n = Math.round(r * Math.min(2, devicePixelRatio)); if (!n) return; if (this.cv.width !== n || this.cv.height !== n) this.cv.width = this.cv.height = n; const g = this.g, open = sim.mode === 'roam', W = open ? WIDE : NEAR, R = n / 2, s = R / W, u = n / r; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, n, n);
    g.save(); g.beginPath(); g.arc(R, R, R - u, 0, TAU); g.fillStyle = 'rgba(16,12,24,.6)'; g.fill(); g.clip(); const map = sim.map, c = Math.cos(me.yaw), q0 = Math.sin(me.yaw);
    g.translate(R, R); g.rotate(me.yaw); g.scale(s, s); g.translate(-me.x, -me.z); if (open) { const p = chart(map), k = p.width / 280; g.globalAlpha = 0.82; g.drawImage(p, (me.x - W + 140) * k, (me.z - W + 140) * k, W * 2 * k, W * 2 * k, me.x - W, me.z - W, W * 2, W * 2); g.globalAlpha = 1; } else g.drawImage(this.plan(map), -map.bounds.x, -map.bounds.z, map.bounds.x * 2, map.bounds.z * 2); g.restore();
    const at = (x, z, keep) => { const dx = (x - me.x) * s, dz = (z - me.z) * s; let px = dx * c - dz * q0, py = dx * q0 + dz * c; const l = Math.hypot(px, py), m = R - 7 * u; if (l > m) { if (!keep) return false; px *= m / l; py *= m / l; } g.setTransform(1, 0, 0, 1, R + px, R + py); return true; };
    const arrow = (yaw, k) => { g.rotate(me.yaw - yaw); g.beginPath(); g.moveTo(0, -6.2 * k); g.lineTo(4.4 * k, 4.6 * k); g.lineTo(0, 2.4 * k); g.lineTo(-4.4 * k, 4.6 * k); g.closePath(); g.fill(); };
    for (const z of sim.zones || []) { const q = sim.zone, x = (z.x - me.x) * s, y = (z.z - me.z) * s, px = x * c - y * q0, py = x * q0 + y * c, far = Math.hypot(px, py) > R - 6 * u; g.globalAlpha = q.open ? 1 : 0.5; g.strokeStyle = g.fillStyle = q.both ? '#ffb454' : q.own < 0 ? '#fff' : TEAM[q.own].css; if (far) { at(z.x, z.z, true); g.beginPath(); g.arc(0, 0, 5 * u, 0, TAU); g.fill(); } else { g.setTransform(1, 0, 0, 1, R + px, R + py); g.lineWidth = 1.8 * u; g.beginPath(); g.arc(0, 0, z.r * s, 0, TAU); g.stroke(); g.globalAlpha *= 0.25; g.fill(); } g.globalAlpha = 1; }
    if (open) { g.lineWidth = 1.6 * u; g.strokeStyle = '#1c1208'; for (const c of sim.chests) if (!sim.opened.has(c.id) && Math.hypot(c.x - me.x, c.z - me.z) < W && known(sim, c) && at(c.x, c.z)) { g.fillStyle = c.lock ? '#ff9a5c' : '#ffcf4a'; g.fillRect(-3.4 * u, -2.8 * u, 6.8 * u, 5.6 * u); g.strokeRect(-3.4 * u, -2.8 * u, 6.8 * u, 5.6 * u); } for (const q of sim.lots) if (at(q.x, q.z)) lot(g, 0, 0, u); for (const q of sim.cars) if (q !== me.ride && shown(sim, q) && at(q.x, q.z)) carIcon(g, 0, 0, u * 0.9, q.kind); for (const q of marks || []) { at(q.x, q.z, true); g.fillStyle = q.c; g.beginPath(); if (q.k === 'quest') g.arc(0, 0, 5 * u, 0, TAU); else if (q.k === 'event') g.rect(-4.4 * u, -4.4 * u, 8.8 * u, 8.8 * u); else { const d = 6.4 * u; g.moveTo(0, -d); g.lineTo(d, 0); g.lineTo(0, d); g.lineTo(-d, 0); g.closePath(); } g.fill(); g.stroke(); } }
    if (sim.core?.on && at(map.mech.x, map.mech.z, true)) { g.rotate(Math.PI / 4); g.fillStyle = '#ffb454'; g.fillRect(-4 * u, -4 * u, 8 * u, 8 * u); }
    for (const a of sim.actors) {
      if (a === me || !a.alive) continue; const ally = a.team === me.team, big = a.mech > 0; if (ally) { if (at(a.x, a.z, true)) { g.fillStyle = TEAM[a.team].css; arrow(a.yaw, u * (big ? 1.5 : 1)); } continue; }
      const k = big || open && (a.brain.spotted || a.unit?.left <= 3 && a.unit.hot > 0) ? 1 : Math.min(1, (this.seen.get(a.id) || 0) / 0.6); if (k <= 0 || !at(a.x, a.z, big)) continue; g.globalAlpha = k; g.fillStyle = TEAM[a.team].css; g.beginPath(); g.arc(0, 0, (big ? 7 : 4.4) * u, 0, TAU); g.fill(); g.globalAlpha = 1;
    }
    g.setTransform(1, 0, 0, 1, R, R); g.fillStyle = '#fff'; arrow(me.yaw, u * 1.15);
  }
}
