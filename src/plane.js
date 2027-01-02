// 飛行機。飛び方、離陸と着陸、落下傘、空の輪。描画には触れない（見た目は plane-view.js）。
// 乗り降りと壊れ方は車と共通で car.js。向きは人と同じで、前が (-sin, -cos)。pitch>0=上向き roll>0=左へ傾く
import { PLANE, MOVE, ROAM } from './config.js';
import { HALF, WATER } from './field.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; }, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// 傾きまで入れた、席や翼の先の位置。three.js の YXZ と同じ順に回す
export function spotOn(c, [x, y, z], out = {}) {
  const r = c.roll, p = c.pitch, w = c.yaw, x1 = x * Math.cos(r) - y * Math.sin(r), y1 = x * Math.sin(r) + y * Math.cos(r), y2 = y1 * Math.cos(p) - z * Math.sin(p), z2 = y1 * Math.sin(p) + z * Math.cos(p); out.x = c.x + x1 * Math.cos(w) + z2 * Math.sin(w); out.y = c.y + y2; out.z = c.z - x1 * Math.sin(w) + z2 * Math.cos(w); return out;
}
// 足もとの高さ。水の上にも浮く
export const floor = (S, x, z, y) => Math.max(S.phys.ground(x, z, y, 0.3), WATER);
export const above = (S, c) => c.y - floor(S, c.x, c.z, c.y); // 地面や水面からの高さ
// 当たる所。胴の3か所と、翼の両端
const BODY = [[0, 1.5, -2, 0.6], [0, 1.5, 0, 0.6], [0, 1.6, 2.4, 0.5], [-3.3, 1.9, -0.9, 0.5], [3.3, 1.9, -0.9, 0.5]], q = {};
const bump = (S, c, x, z, y) => { const ox = c.x, oy = c.y, oz = c.z; c.x = x; c.y = y; c.z = z; let hit = false; for (const b of BODY) { spotOn(c, b, q); if (S.phys.solid(q.x, q.z, q.y - b[3], b[3] * 2, b[3])) { hit = true; break; } } c.x = ox; c.y = oy; c.z = oz; return hit; };

// このまま飛ぶと、曲がりきれずに地図の外へ出るか。向き直り始めたら、中を向くまで続ける。端に沿って飛ぶのはよい
function offMap(c, R) {
  let out = false, deep = false; for (const [p, v] of [[c.x, -Math.sin(c.yaw)], [c.z, -Math.cos(c.yaw)]]) { const s = Math.sign(p) || 1, o = v * s, gap = HALF - 6 - p * s; if (o > 0.02 && gap < R * 1.35 * (1 - Math.sqrt(Math.max(0, 1 - o * o))) + 2.5) out = true; if (gap < 30 && o > -0.3) deep = true; } return c.turnIn = out || !!c.turnIn && deep;
}
// 当たったとき、いちばん開けている方へ向き直る角度
function away(S, c) { let best = -1, a = 0; for (const t of [1, -1, 1.9, -1.9, 2.8]) { const w = c.yaw + t, h = S.phys.ray({ x: c.x, y: c.y + 1.5, z: c.z }, { x: -Math.sin(w), y: 0, z: -Math.cos(w) }, 40), l = (h ? h.t : 40) - Math.abs(t) * 3; if (l > best) { best = l; a = t; } } return a; }
// 1回分の動き。hurt(c, 傷み) は car.js から渡す
export function fly(S, c, cmd, dt, look, hurt) {
  const P = PLANE, f = cmd.f || 0, r = clamp(cmd.r || 0, -1, 1), up = cmd.jump, down = cmd.crouch, lost = c.lost; c.steer += (r - c.steer) * Math.min(1, dt * 6); c.bump = Math.max(0, c.bump - dt);
  if (!c.air) return roll(S, c, f, cmd.brake || c.brakeOn, dt, hurt);
  c.flew += dt;
  // 速さ。上で速く、下で遅く。上向きでは少し遅く、下向きでは少し速くなる
  const want = lost ? P.cruise : f > 0.2 ? P.cruise + (P.top - P.cruise) * f : f < -0.2 ? P.cruise + (P.cruise - P.slow) * f : P.cruise; c.u += (want - c.u) * Math.min(1, dt * 0.9) - Math.sin(c.pitch) * 4 * dt;
  // 曲がる。左右の操作か、見ている方へ。地図の端では中へ向き直る
  let w = -r * P.turn; if (look) w += clamp(wrap(look.yaw - c.yaw) * 1.7, -P.turn, P.turn); const e = Math.max(1.5, c.u / 13), back = offMap(c, c.u / e); if (back) { const d = wrap(Math.atan2(c.x, c.z) - c.yaw); w = clamp(d * 3, -e, e) || e; if (!(c.edgeT > 0)) { c.edgeT = 12; if (!lost && c.flew > 9) S.emit('edge', { c }); } } c.edgeT = Math.max(0, (c.edgeT || 0) - dt);
  c.spin += (clamp(w, -2, 2) - c.spin) * Math.min(1, dt * 4); c.yaw += c.spin * dt; c.roll += (clamp(c.spin * 0.72, -0.9, 0.9) - c.roll) * Math.min(1, dt * 5);
  // 上下。何もしなければ水平に戻る。山が迫れば機首を上げ、高く上がりすぎたら下げる
  c.climb = f < -0.2 || down ? 0 : Math.max(0, (c.climb || 0) - dt); let p = lost ? -0.55 : up ? 0.52 : down ? -0.42 : look ? clamp(look.pitch + 0.2, -0.75, 0.6) : f < -0.2 && above(S, c) < 9 ? -0.13 : 0; if (c.climb > 0) p = Math.max(p, 0.34); const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), T = S.phys.terrain;
  if (!lost && !down) for (const s of [10, 20, 30]) { const x = clamp(c.x - sn * s, 1 - HALF, HALF - 1), z = clamp(c.z - cs * s, 1 - HALF, HALF - 1), h = T.at(x, z) + 5 - c.y; if (h > 0 && T.at(x, z) > 9) p = Math.max(p, Math.min(0.75, Math.atan2(h, s) + 0.2)); } p = Math.min(p, (P.ceil - c.y) * 0.04);
  c.pitch += (p - c.pitch) * Math.min(1, dt * (lost ? 0.8 : 2.4)); const sink = Math.max(0, P.stall - c.u) * 0.9, k = Math.cos(c.pitch) * c.u; c.vx = -sn * k; c.vz = -cs * k; c.vy = Math.sin(c.pitch) * c.u - sink;
  const x = clamp(c.x + c.vx * dt, 3 - HALF, HALF - 3), z = clamp(c.z + c.vz * dt, 3 - HALF, HALF - 3), y = c.y + c.vy * dt;
  if (bump(S, c, x, z, y)) { const v = Math.max(6, c.u); if (c.bump <= 0) { c.bump = 1.2; S.emit('crash', { c, v }); hurt(S, c, lost ? 1e6 : v * P.crash * 0.45); if (c.gone > 0) return; } c.x -= c.vx * dt * 3; c.z -= c.vz * dt * 3; c.u = 9; c.climb = 0.8; c.yaw += away(S, c); return; }
  const c0 = c.y; c.x = x; c.z = z; c.y = y; const g = floor(S, x, z, c0), n = g > WATER + 0.01 && g - T.at(x, z) < 0.05 ? T.normal(x, z, 1) : UP; if (y > g) return;
  // 地面か水面に触れた。ゆるやかなら着陸、強ければ傷んではね上がる
  const hit = -(c.vx * n.x + c.vy * n.y + c.vz * n.z); c.y = g; if (lost) return hurt(S, c, 1e6); if (n.y > 0.86 && hit < P.soft) { Object.assign(c, { air: false, vy: 0, roll: 0, spin: 0 }); S.emit('carLand', { c, v: Math.max(1, hit), wet: g <= WATER + 0.01 }); return; }
  if (c.bump <= 0) { c.bump = 0.4; S.emit('crash', { c, v: hit }); hurt(S, c, Math.max(0, hit - 4) * P.crash); if (c.gone > 0) return; } c.pitch = Math.max(0.3, Math.atan2(1 - n.y, n.y) + 0.35); c.y = g + 0.3; c.u *= 0.85;
}
const UP = { x: 0, y: 1, z: 0 };
// 地面や水の上を走る。速さがつくと、自分で浮き上がる
function roll(S, c, f, brake, dt, hurt) {
  const P = PLANE, wet = c.y <= WATER + 0.02; c.u += f > 0.05 ? P.accel * f * dt : f < -0.05 ? (c.u > 0.4 ? -12 * dt : (-2.5 - c.u) * Math.min(1, dt * 2)) : -Math.sign(c.u) * Math.min(Math.abs(c.u), (wet ? 3.5 : 2.6) * dt); if (brake) c.u -= Math.sign(c.u) * Math.min(Math.abs(c.u), 11 * dt); if (c.u > P.lift + 2) c.u = P.lift + 2;
  c.spin = -c.steer * P.turn * clamp(c.u / 5, -0.5, 1) * 1.1; c.yaw += c.spin * dt; const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw); c.vx = -sn * c.u; c.vz = -cs * c.u; c.vy = 0;
  const x = clamp(c.x + c.vx * dt, 3 - HALF, HALF - 3), z = clamp(c.z + c.vz * dt, 3 - HALF, HALF - 3), g = floor(S, x, z, c.y + 0.5), up = g - c.y, wall = !bump(S, c, c.x, c.z, c.y) && bump(S, c, x, z, Math.max(c.y, g));
  if (wall || up > 0.5) { const v = Math.abs(c.u); if (v > P.soft && c.bump <= 0) { c.bump = 0.4; S.emit('crash', { c, v }); hurt(S, c, (v - 4) * P.crash * 0.6); if (c.gone > 0) return; } c.u *= -0.25; return; }
  c.x = x; c.z = z; if (up < -0.7 && c.u > 6) { c.air = true; c.y -= 0.02; return; } c.y = up > 0 ? Math.min(g, c.y + 6 * dt) : Math.max(g, c.y - 9 * dt); // がけの先では、そのまま飛び出す
  const at = s => floor(S, c.x - sn * s, c.z - cs * s, c.y + 0.5), p = clamp(Math.atan2(at(1.6) - at(-1.6), 3.2), -0.35, 0.35); c.pitch += (p - c.pitch) * Math.min(1, dt * 7); c.roll *= 1 - Math.min(1, dt * 6);
  if (c.u >= P.lift && f > 0.2) { c.air = true; c.pitch = 0.2; c.climb = 2.2; c.flew = 0; c.y += 0.08; S.emit('takeoff', { c }); }
}

// ---- 落下傘 ----
// 動いている機体から離れた人は、落下傘でゆっくり下りる。上下左右の操作で流せる
export function drift(S, a, dt) {
  const c = a.cmd, h = a.chute, lead = a.brain && S.me; h.t += dt; let f = c.f || 0, r = c.r || 0, dx, dz; if (lead && a !== lead) { const d = dist(lead, a), k = 1 / (d || 1); const m = d > 9 ? 1 : d < 7 ? -1 : 0; dx = (lead.x - a.x) * k * m; dz = (lead.z - a.z) * k * m; } else { const l = Math.max(1, Math.hypot(f, r)), s = Math.sin(a.yaw), k = Math.cos(a.yaw); dx = (-s * f + k * r) / l; dz = (-k * f - s * r) / l; }
  const C = PLANE.chute, open = h.t > C.wait, e = Math.min(1, dt * (open ? 1.6 : 0.3)); a.vx += (dx * C.move - a.vx) * e; a.vz += (dz * C.move - a.vz) * e; a.vy = open ? a.vy + (-C.fall - a.vy) * Math.min(1, dt * 3.2) : a.vy - MOVE.gravity * dt; if (open && !h.on) { h.on = true; S.emit('chute', { a }); } a.air = true; a.low = a.sprinting = false; a.eyeH += (MOVE.eye - a.eyeH) * Math.min(1, dt * 8);
  const B = HALF - 4, x = clamp(a.x + a.vx * dt, -B, B), z = clamp(a.z + a.vz * dt, -B, B), T = S.phys.terrain, free = (x, z) => T.at(x, z) < a.y + 0.6 && !S.phys.solid(x, z, a.y, MOVE.height, 0.35); if (free(x, z)) { a.x = x; a.z = z; } else if (free(x, a.z)) { a.x = x; a.vz = 0; } else if (free(a.x, z)) { a.z = z; a.vx = 0; }
  const y = a.y + a.vy * dt, g = S.phys.ground(a.x, a.z, a.y + 0.4, 0.3); if (y > Math.max(g, WATER - 0.4) + 0.01) { a.y = y; return; }
  a.chute = null; a.vy = 0; a.vx *= 0.4; a.vz *= 0.4; if (g < ROAM.deep + 0.3) { const at = shore(S, a); S.emit('splash', { a, from: { x: a.x, y: WATER - 1, z: a.z }, deep: true, sky: true }); if (at) { a.x = at.x; a.z = at.z; a.y = at.y; } } else a.y = g; a.air = false; if (!S.phys.blocked(a.x, a.z, a.y)) Object.assign(a.safe, { x: a.x, y: a.y, z: a.z }); a.sink = a.jam = a.swim = a.hang = 0; a.brain?.reset?.(); S.emit('touch', { a });
}
// 近くの、立てる岸
export function shore(S, p) { const P = S.phys; for (let r = 2; r < 90; r += 2) for (let i = 0, n = 8 + r; i < n; i++) { const t = i / n * 6.283, x = p.x + Math.sin(t) * r, z = p.z + Math.cos(t) * r; if (Math.abs(x) > HALF - 8 || Math.abs(z) > HALF - 8) continue; const y = P.ground(x, z, 6, 0.3); if (y > WATER && !P.blocked(x, z, y) && !P.terrain.steep(x, z)) return { x, y, z }; } return null; }
export const bail = a => { Object.assign(a, { chute: { t: 0, on: false }, air: true, hop: null, slide: 0 }); };

// ---- 空の輪 ----
// 1つ目をくぐると時間を計り始め、最後までくぐると記録が残る
export function ringStep(S, dt) {
  const L = S.map.rings, A = S.lap, c = S.me.ride, on = c?.kind === 'plane' && !S.me.seat; if (!on) { A.n = 0; A.on = false; A.p = null; return; } A.on = true; if (A.n) { A.t += dt; if (A.t > PLANE.lap) { A.n = 0; S.emit('lap', { st: 'gone' }); } }
  const o = { x: c.x, y: c.y + 1.5, z: c.z }, p = A.p || o, R = L[A.n], v = { x: o.x - p.x, y: o.y - p.y, z: o.z - p.z }, l = v.x * v.x + v.y * v.y + v.z * v.z, k = l ? clamp(((R.x - p.x) * v.x + (R.y - p.y) * v.y + (R.z - p.z) * v.z) / l, 0, 1) : 0, d = Math.hypot(p.x + v.x * k - R.x, p.y + v.y * k - R.y, p.z + v.z * k - R.z); A.p = o; if (!c.air || d > PLANE.ring) return;
  if (!A.n) A.t = 0; A.n++; if (A.n < L.length) { S.emit('lap', { st: 'step', n: A.n, at: R }); return; }
  const t = Math.round(A.t * 10), was = S.save.air, best = !was || t < was; A.n = 0; if (best) S.save.air = t; S.emit('lap', { st: 'done', t: t / 10, best, first: !was, at: R }); S.gain(was ? PLANE.again : PLANE.first, '空の輪'); if (!was) S.chip('air');
}
