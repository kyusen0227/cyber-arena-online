// 照準の補助。指やスティックで狙う人だけに働く（マウスには付けない）。
// 敵の近くで視点の動きをゆるめ、敵が動いた分の一部だけ照準を追わせる。勝手に敵へ吸い付くことはない。
import { SKILL, WEAPONS } from './config.js';
export const ASSIST = { off: { label: 'なし', slow: 0, follow: 0 }, mid: { label: 'ふつう', slow: 0.42, follow: 0.45 }, high: { label: '強め', slow: 0.58, follow: 0.7 } };
const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; }, clamp = (v, k) => Math.max(-k, Math.min(k, v));
const RANGE = 45, FAR = 65; // FAR=のぞき込む銃で届く距離
// S は前のコマの相手を覚えておく入れ物。戻り値は視点の速さに掛ける値
export function assist(sim, a, S, kind, moving) {
  const K = ASSIST[kind] || ASSIST.off, o = sim.eye(a), Z = WEAPONS[a.weapon].aimT && a.cmd.ads, far = Z ? FAR : RANGE, pad = Z ? 0.009 : 0.03; let best = null, bw = 0, by = 0, bp = 0;
  if (K.slow) for (const e of sim.actors) {
    if (!e.alive || e.team === a.team || e.protect > 0) continue; const dx = e.x - o.x, dz = e.z - o.z, d = Math.hypot(dx, dz); if (d > far || d < 0.5 || e.cloak > 0 && d > SKILL.cloak.near) continue;
    const y = e.y + (e.mech > 0 ? 1.6 : e.low ? 0.65 : 1.2), yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(y - o.y, d), R = (Math.atan((e.mech > 0 ? 0.8 : 0.45) / d) + pad) * 2.1, w = 1 - Math.hypot(wrap(yaw - a.yaw), (pitch - a.pitch) * 0.7) / R;
    if (w > bw && sim.phys.clear(o, { x: e.x, y, z: e.z })) { best = e; bw = w; by = yaw; bp = pitch; }
  }
  if (!best) { S.id = -1; return 1; } const k = Math.min(1, bw * 1.8);
  if (S.id === best.id && moving) { a.yaw += clamp(wrap(by - S.yaw) * K.follow * k, 0.05); a.pitch += clamp((bp - S.pitch) * K.follow * k, 0.03); } S.id = best.id; S.yaw = by; S.pitch = bp; return 1 - K.slow * k;
}
