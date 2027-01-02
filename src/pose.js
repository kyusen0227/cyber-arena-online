// 骨の動き。試合の状態から、足は地面に、手は銃に合うように関節の角度を計算する。座標はキャラクターの足元が原点。
import * as THREE from 'three';
import { B } from './suit.js';
import { WEAPONS } from './config.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const V = (...a) => new THREE.Vector3(...a), Q = () => new THREE.Quaternion(), E = new THREE.Euler(), M4 = new THREE.Matrix4(), ID = Q();
const eul = (q, x, y, z = 0) => q.setFromEuler(E.set(x, y, z, 'YXZ'));
const a0 = V(), a1 = V(), a2 = V(), a3 = V(), x0 = V(), y0 = V(), z0 = V(), q0 = Q(), q1 = Q(), q2 = Q();
const THIGH = 0.41, SHIN = 0.4, UPPER = 0.29, FORE = 0.27;
const RH = eul(Q(), Math.PI / 2 - 0.12, 0, 0); // 右手: 指先を前に向け、手のひらを左へ
const LH = (() => { const X = V(0, 1, 0), Y = V(-0.72, -0.08, 0.68).normalize(), Z = V().crossVectors(X, Y).normalize(); X.crossVectors(Y, Z); return Q().setFromRotationMatrix(M4.makeBasis(X, Y, Z)); })(); // 左手: 手のひらを上へ
const PALM = (() => { const X = V(0, 0, -1), Y = V(0.15, -1, 0).normalize(), Z = V().crossVectors(X, Y).normalize(); return Q().setFromRotationMatrix(M4.makeBasis(X, Y, Z)); })(); // 手のひらを前へ突き出す

// 試合の外でのくつろいだ立ち姿。aim=銃の向き、at=銃床の位置(胸から)、left=左手の置き場所
const REST = {
  tank: { aim: eul(Q(), 1.2, -0.45, 0), at: V(0.25, -0.18, -0.2), blade: -0.12, left: 'hip' }, assassin: { aim: eul(Q(), -0.62, 0.95, 0.1), at: V(0.05, 0.24, -0.06), blade: -0.4, left: 'gun' },
  support: { aim: eul(Q(), -1.05, 0.35, 0), at: V(0.2, 0.2, -0.05), blade: -0.12, left: 'ear' }, esper: { aim: eul(Q(), -1.2, 0.15, 0), at: V(0.25, 0.17, -0.02), blade: 0.05, left: 'up' },
};
const EAR = eul(Q(), Math.PI - 0.25, 0, 0.25), HIP = eul(Q(), 0.5, 0.9, 0.9);

export function makeBones(list, root) { const J = []; for (const b of list) { const o = new THREE.Bone(); o.position.fromArray(b.pos); (b.parent < 0 ? root : J[b.parent]).add(o); J.push(o); } return J; }

// 付け根 r から t まで、pole の側へ曲げて2本の骨を届かせる。fwd=1 はひざ、-1 はひじ
export function reach(r, t, pole, la, lb, fwd, qu, ql) {
  a0.subVectors(t, r); const L = clamp(a0.length(), 0.06, (la + lb) * 0.9995); a0.normalize(); a1.copy(pole).addScaledVector(a0, -pole.dot(a0)); if (a1.lengthSq() < 1e-6) a1.set(0, 0, -1).addScaledVector(a0, a0.z); a1.normalize();
  const c = clamp((la * la + L * L - lb * lb) / (2 * la * L), -1, 1), s = Math.sqrt(1 - c * c); a2.copy(a0).multiplyScalar(c).addScaledVector(a1, s); // 上の骨の向き
  a3.copy(a0).multiplyScalar(L).addScaledVector(a2, -la).normalize(); z0.copy(a1).multiplyScalar(-fwd); y0.copy(a2).negate(); x0.crossVectors(y0, z0).normalize(); z0.crossVectors(x0, y0); qu.setFromRotationMatrix(M4.makeBasis(x0, y0, z0));
  y0.copy(a3).negate(); z0.crossVectors(x0, y0).normalize(); ql.setFromRotationMatrix(M4.makeBasis(x0, y0, z0));
}

export class Pose {
  constructor(cls, J, suit, gun) {
    Object.assign(this, { cls, J, suit, gun, gripR: V(), gripL: V(), ph: Math.random(), t: Math.random() * 9, run: 0, legYaw: 0, low: 0, sl: 0, air: 0, spr: 0, rl: 0, rp: 0, palm: 0, nd: 0, dr: 0, tossT: 0, pitch: 0, kick: 0, land: 0, was: null, dead: 0, lf: 0, lr: 0, qh: Q(), qc: Q(), hip: V(), f: [this.foot(), this.foot()], qu: Q(), ql: Q(), th: [0, 0], sh: [0, 0], aim: Q(), gp: V(), heavy: cls === 'tank' ? 1 : 0 });
    this.cl = suit.cloth.map(c => c.ids.map(() => ({ x: 0, z: 0, vx: 0, vz: 0 })));
  }
  foot() { return { p: V(), q: Q() }; }
  fire() { this.kick = 1; } toss() { this.tossT = 1; }

  update(dt, a, hit = 0) {
    dt = Math.min(dt, 0.1); const to = (k, v, r) => this[k] += (v - this[k]) * (1 - Math.exp(-r * dt)); this.t += dt; const t = this.t, J = this.J, S = this.suit.size;
    const sn = Math.sin(a.yaw), cs = Math.cos(a.yaw), f = a.ride ? 0 : clamp(-sn * a.vx - cs * a.vz, -40, 40), r = a.ride ? 0 : clamp(cs * a.vx - sn * a.vz, -40, 40), sp = Math.hypot(f, r), car = a.ride || null, sit = !!car && a.seat % 3 === 0, slide = a.slide > 0 || sit;
    const ax = (f - this.lf) / Math.max(dt, 0.008); this.lf = f; this.lr = r; to('push', clamp(ax * 0.006, -0.16, 0.16), 8); if (!Number.isFinite(this.push)) this.push = 0;
    to('run', Math.min(1, sp / 5), 11); to('sl', slide ? 1 : 0, 14); to('low', a.low && !slide ? 1 : 0, 13); to('air', a.air ? 1 : 0, 15); to('spr', a.sprinting ? 1 : 0, 9); to('pitch', sit ? 0 : clamp(a.pitch, -1.5, 1.5), 20); to('dr', sit ? 1 : 0, 16); const dr = this.dr; this.kick = Math.max(0, this.kick - dt * 9);
    if (this.was && !a.air) this.land = 1; this.was = a.air; to('land', 0, 7); to('rest', a.rest ? 1 : 0, 9); const rs = this.rest, RS = REST[this.cls]; const beam = a.sk?.k === 'beam'; to('palm', beam ? 1 : 0, 13); this.tossT = Math.max(0, this.tossT - dt / 0.45); to('nd', a.nadeH > 0 || this.tossT > 0.4 ? 1 : 0, 14); to('rl', a.reload > 0 ? 1 : 0, 11); if (a.reload > 0) this.rp = clamp(1 - a.reload / (WEAPONS[a.weapon]?.reload || 1.9), 0, 1);
    const q = this.run * (1 - this.sl) * (1 - this.air), lo = this.low, sl = this.sl, air = this.air, back = f < -0.5 ? -1 : 1, heavy = this.heavy;
    // 歩幅と足の回転。速いほど、両足が浮いている時間が長くなる
    const duty = mix(0.6, 0.32, clamp(sp / 8, 0, 1)), rate = clamp(0.95 + sp * 0.175, 1, 2.9) * (1 - heavy * 0.06), half = Math.min(sp * duty / rate / 2, mix(0.4, 0.27, clamp(Math.abs(r) / (sp + 0.1), 0, 1))) * (1 - lo * 0.35); this.ph = (this.ph + dt * rate * (sp > 0.3 ? 1 : 0)) % 1;
    const w = Math.sin(this.ph * 6.2832), w2 = Math.cos(this.ph * 12.566), br = Math.sin(t * 1.9);
    to('legYaw', sp > 1 ? clamp(Math.atan2(-r * back, Math.abs(f) + 0.3), -0.95, 0.95) : 0, 10);

    // 胴。銃を構えるため左肩を前に出す
    const blade = mix(mix(-0.62, -0.38, this.spr) * (1 - this.palm * 0.35), RS.blade, rs) * (1 - dr), hy = mix(-0.28, RS.blade * 0.5, rs) * (1 - q) * (1 - dr) + this.legYaw * 0.75 + w * 0.1 * q * (1 - lo), lean = -(0.05 * (1 - rs) + 0.2 * q + 0.16 * this.spr * q + lo * 0.34 - sl * 0.5 - air * 0.02 + this.push * back);
    eul(this.qh, lean * 0.45 + sl * 0.12, hy, w * 0.035 * q - clamp(r * 0.006, -0.05, 0.05)); const cx = lean + this.pitch * 0.28 + this.kick * 0.035 + this.land * -0.16 + hit * 0.16; eul(this.qc, cx, blade - w * 0.07 * q, clamp(-r * 0.009, -0.08, 0.08) + hit * 0.05);
    eul(q0, clamp(this.pitch * 0.8, -1, 1) - this.land * 0.08, (a.look || 0) * Math.max(rs, dr), -0.05 * (1 - this.spr) * (1 - rs)); // 頭は狙う方を見る
    // 頭の高さを当たり判定に合わせ、そこから腰の位置を決める
    a0.set(0, 0.1, 0).applyQuaternion(this.qh).add(a1.set(0, 0.45, 0.005).applyQuaternion(this.qc)).add(a1.set(0, 0.13, 0).applyQuaternion(q0));
    const top = mix(mix(1.615 + w2 * 0.022 * q * (1 + heavy * 0.5) + br * 0.004, 1.08 + w2 * 0.01 * q, lo), 1.08, sl) - this.land * 0.13; const h = this.hip.set(-a0.x * 0.9, clamp(top - a0.y, 0.24, 0.96), -a0.z * 0.9 + sl * 0.06);
    J[0].position.copy(h); J[0].quaternion.copy(this.qh); q1.copy(this.qh).invert(); J[1].quaternion.copy(q1).multiply(this.qc); J[2].quaternion.copy(q2.copy(this.qc).invert()).multiply(q0);
    const chest = this.chest ||= V(); chest.set(0, 0.1, 0).applyQuaternion(this.qh).add(h);

    // 足
    const dx = sp > 0.3 ? r / sp : 0, dz = sp > 0.3 ? -f / sp : -1, ly = this.legYaw;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, F = this.f[i], p = (this.ph + (i ? 0 : 0.5)) % 1; let al, up = 0, fp;
      if (p < duty) { const k = p / duty; al = half * (1 - 2 * k); fp = mix(0.22, 0, ss(0, 0.25, k)) - ss(0.6, 1, k) * 0.6 * (half / 0.4); } else { const k = (p - duty) / (1 - duty); al = half * (2 * ss(0, 1, k) - 1); up = Math.sin(Math.PI * Math.pow(k, 0.8)) * mix(0.07, 0.3, clamp(sp / 9, 0, 1)) * (1 - lo * 0.5); fp = mix(-0.6 * (half / 0.4), 0.22, ss(0.1, 0.9, k)) - Math.sin(Math.PI * k) * 0.45 * clamp(sp / 8, 0, 1); }
      fp *= back; const wx = S.hx + mix(0.02, -0.012, this.spr), c = Math.cos(ly), n = Math.sin(ly); // 走っているとき
      a0.set(c * s * wx + dx * al + h.x * 0.5, up, -n * s * wx + dz * al + 0.03);
      a1.set(s * (S.hx + 0.035 + lo * 0.03), 0, s * (0.13 + lo * 0.1) + h.z * 0.3); // 立ち止まっているとき
      a1.lerp(a0, q); let pitch = fp * q; if (lo > 0.01) pitch -= (i ? 0.75 : 0) * lo * (1 - q); let yaw = mix(i ? -0.42 : 0.02, ly * 0.9, q);
      if (air > 0.01) { a0.set(h.x + s * (S.hx + 0.02), h.y - (i ? 0.78 : 0.62), h.z + (i ? 0.16 : -0.2)); a1.lerp(a0, air); a1.y = Math.max(a1.y, 0) ; pitch = mix(pitch, i ? -0.65 : -0.25, air); }
      if (sl > 0.01) { a0.set(s * (S.hx + 0.04), i ? 0.06 : 0.0, i ? -0.72 : -0.3); a1.lerp(a0, sl); pitch = mix(pitch, i ? 0.55 : 0, sl); yaw = mix(yaw, 0, sl); }
      a1.y += 0.09 * Math.cos(pitch) + Math.max(0, 0.19 * Math.sin(-pitch), 0.08 * Math.sin(pitch)); F.p.copy(a1); eul(F.q, pitch, yaw);
      this.leg(i, s, a2.set(-Math.sin(ly * 0.8) + s * (0.14 + lo * 0.3 + sl * 0.2), 0.1, -Math.cos(ly * 0.8)).clone());
    }

    // 銃。肩に当て、狙う向きに合わせる
    const R = this.rl * (1 - ss(0.86, 1, this.rp)), sw = this.spr * q, pm = this.palm, g = this.gun.group; eul(this.aim, this.pitch - sw * 0.5 + R * 0.2 - pm * 0.5 + this.kick * 0.035, sw * 0.75 + R * 0.12 - pm * 0.25, R * 0.3);
    this.gp.set(S.sh * 0.66 - sw * 0.03, 0.365 - sw * 0.13 - pm * 0.12, -0.02 - heavy * 0.05).applyQuaternion(this.qc).add(chest).add(a0.set(0, -0.012, -0.292 + this.kick * 0.028 + sw * 0.05).applyQuaternion(this.aim)); 
    if (rs > 0.001) { a1.set(0, 0, -0.292).applyQuaternion(RS.aim).add(RS.at).add(a0.set(0, br * 0.006, 0)).add(chest); this.gp.lerp(a1, rs); this.aim.slerp(RS.aim, rs); } g.position.copy(this.gp); g.quaternion.copy(this.aim);
    const grip = (out, x, y, z, hq, gx) => { q2.copy(this.aim).multiply(hq); return out.set(x, y, z).applyQuaternion(this.aim).add(this.gp).sub(a3.set(gx, -0.082, 0).applyQuaternion(q2)); };
    grip(this.gripR, 0, -0.058, 0.032, RH, -0.026); const wt = (car?.steer || 0) * 1.2, wc = Math.cos(wt) * 0.17, ws = Math.sin(wt) * 0.17; if (dr > 0.01) this.gripR.lerp(a0.set(wc, 0.63 - ws, -0.44), dr); // 運転席ではハンドルを握る
    this.arm(6, 1, this.gripR, a2.set(0.75, -1, 0.35).clone(), q0.copy(this.aim).multiply(RH).clone(), chest);
    grip(this.gripL, 0, -0.012, this.gun.left * 0.74, LH, 0.03); const hq = this.hq ||= Q(); hq.copy(this.aim).multiply(LH);
    if (this.rl > 0.01) { // 弾倉を抜き、腰から新しいものを出して差し込む
      const p = this.rp, m = ss(0.02, 0.16, p) * (1 - ss(0.72, 0.88, p)) * this.rl, wst = ss(0.2, 0.38, p) * (1 - ss(0.44, 0.64, p)); a0.set(0, -0.17, -0.1).applyQuaternion(this.aim).add(this.gp); a1.set(-S.sh - 0.02, h.y + 0.05, h.z - 0.02); a0.lerp(a1, wst); a0.y -= ss(0.16, 0.2, p) * (1 - ss(0.2, 0.3, p)) * 0.05; this.gripL.lerp(a0, m); if (this.gun.mag) this.gun.mag.visible = !(p > 0.2 && p < 0.56 && a.reload > 0);
    } else if (this.gun.mag) this.gun.mag.visible = true;
    if (pm > 0.01) { a0.set(-0.1, 0.06, -0.47).applyQuaternion(eul(q2, this.pitch, 0)).add(a1.set(-S.sh * 0.7, 0.34, 0).applyQuaternion(this.qc).add(chest)); this.gripL.lerp(a0, pm); hq.slerp(eul(q2, this.pitch, 0).multiply(PALM), pm); }
    if (this.nd > 0.01) { const f = a.nadeH > 0 ? 0 : ss(0, 0.35, 1 - this.tossT); a0.set(-S.sh - 0.13 + f * 0.16, 0.62 - f * 0.06, 0.14 - f * 0.62).applyQuaternion(this.qc).add(chest); this.gripL.lerp(a0, this.nd); hq.slerp(eul(q2, this.pitch * 0.5 - f * 0.9, 0).multiply(PALM), this.nd); } // 振りかぶって投げる
    if (dr > 0.01) this.gripL.lerp(a0.set(-wc, 0.63 + ws, -0.44), dr);
    let px = -0.55, pz = 0.1; if (rs > 0.001 && RS.left !== 'gun') {
      const m = RS.left; if (m === 'hip') { a0.set(-S.sh - 0.05, h.y + 0.1, h.z + 0.02); hq.slerp(HIP, rs); px = -2.5; pz = 0.9; } else if (m === 'ear') { a0.set(-0.225, 0.03, 0).applyQuaternion(q0.copy(this.qc).multiply(J[2].quaternion)).add(a1.set(0, 0.45, 0).applyQuaternion(this.qc)).add(chest); hq.slerp(q2.copy(this.qc).multiply(J[2].quaternion).multiply(EAR), rs); px = -1.4; pz = -0.2; } else { a0.set(-0.3, h.y + 0.24 + br * 0.008, h.z - 0.3); hq.slerp(LH, rs); }
      this.gripL.lerp(a0, rs);
    }
    this.arm(3, -1, this.gripL, a2.set(px, -1, pz).clone(), hq, chest); this.drape(dt, f, r, sp, lean);
    if (this.suit.float >= 0) { const o = J[this.suit.float], k = ss(0, 1, pm); a0.set(-S.sh - 0.25 + Math.sin(t * 1.3) * 0.02, h.y + 0.46 + Math.sin(t * 1.9) * 0.035, -0.1 + clamp(f * 0.02, -0.1, 0.22)); a1.set(0, 0, -0.2).applyQuaternion(eul(q2, this.pitch, 0)).add(this.gripL); a0.lerp(a1, k); a0.lerp(a1.copy(this.gripL).add(a2.set(0.06, 0.2 + Math.sin(t * 1.9) * 0.015, -0.07)), rs); o.position.lerp(a0, 1 - Math.exp(-dt * 12)); o.rotation.set(t * 0.5, t * (1.2 + k * 9), Math.sin(t) * 0.2); }
  }
  leg(i, s, pole) {
    const J = this.J, S = this.suit.size, F = this.f[i], b = i ? 12 : 9; a3.set(s * S.hx, -0.04, 0).applyQuaternion(this.qh).add(this.hip); reach(a3.clone(), F.p, pole, THIGH, SHIN, 1, this.qu, this.ql);
    q1.copy(this.qh).invert(); J[b].quaternion.copy(q1).multiply(this.qu); J[b + 1].quaternion.copy(this.qu).invert().multiply(this.ql); J[b + 2].quaternion.copy(this.ql).invert().multiply(F.q);
    a0.set(0, -1, 0).applyQuaternion(J[b].quaternion); this.th[i] = Math.atan2(-a0.z, -a0.y); a0.set(0, -1, 0).applyQuaternion(J[b + 1].quaternion).applyQuaternion(J[b].quaternion); this.sh[i] = Math.atan2(-a0.z, Math.max(0.02, -a0.y));
  }
  arm(b, s, t, pole, hq, chest) {
    const J = this.J, S = this.suit.size; a3.set(s * S.sh, 0.36, 0).applyQuaternion(this.qc).add(chest); reach(a3.clone(), t, pole, UPPER, FORE, -1, this.qu, this.ql);
    q1.copy(this.qc).invert(); J[b].quaternion.copy(q1).multiply(this.qu); J[b + 1].quaternion.copy(this.qu).invert().multiply(this.ql); J[b + 2].quaternion.copy(this.ql).invert().multiply(hq); J[s > 0 ? B.padR : B.padL].quaternion.copy(ID).slerp(J[b].quaternion, 0.42);
  }
  // 布。走ると後ろへなびき、脚に押されて動く
  drape(dt, f, r, sp, lean) {
    const t = this.t, n = Math.max(1, Math.ceil(dt / 0.017)), h = dt / n, lo = Math.max(this.low, this.sl * 0.8);
    this.suit.cloth.forEach((c, k) => {
      const st = this.cl[k], tail = c.kind === 'tail', i = c.leg === 12 ? 1 : 0, th = this.th[i], sh = this.sh[i], fl = Math.min(1, sp / 8);
      c.ids.forEach((id, j) => {
        const o = st[j], w = Math.sin(t * (7 + k * 1.3) - j * 1.1 + k * 2) * (0.03 + fl * 0.13) * (c.free || 1); let x, z, mn = -2, mx = 2;
        if (tail) { x = j ? -fl * (0.1 + j * 0.05) + w : -clamp(f * 0.095, -0.2, 0.95) - lean * 0.7 + w * 0.5; mx = j ? 0.5 : 0.06; z = c.s * 0.03 - clamp(r * 0.03, -0.35, 0.35) + Math.sin(t * 5.1 + k) * 0.05 * fl; } else {
          const front = !!c.front; z = c.s * (0.03 + fl * 0.05) + clamp(-r * 0.025, -0.25, 0.25);
          if (!j) { x = -clamp(f * 0.05, -0.3, 0.42) * (front ? 0.5 : 1) - lean * 0.45 + w * 0.4 - (front ? 0 : lo * 0.55); if (front) mn = th * 0.9 - 0.02; else mx = Math.min(th * 0.85 + 0.1, 0.3); } else { x = -st[0].x * 0.35 + w - (front ? 0 : lo * 0.75); if (front) mn = sh * 0.6 - st[0].x; else mx = Math.max(-1.1, sh * 0.55 - st[0].x + 0.12); }
        }
        const kk = tail ? 70 - j * 14 : 120, d = tail ? 9 : 15; for (let m = 0; m < n; m++) { o.vx += ((x - o.x) * kk - o.vx * d) * h; o.vz += ((z - o.z) * kk - o.vz * d) * h; o.x += o.vx * h; o.z += o.vz * h; if (o.x < mn) { o.x = mn; o.vx = Math.max(0, o.vx); } if (o.x > mx) { o.x = mx; o.vx = Math.min(0, o.vx); } }
        this.J[id].rotation.set(o.x, 0, o.z);
      });
    });
  }

  // 撃破。ひざが折れ、撃たれた向きへ倒れる。fx,fz は体から見た押される向き
  kill(fx, fz) {
    this.dead = 1e-4; const l = Math.hypot(fx, fz) || 1; this.d = { h: this.hip.clone(), qh: this.qh.clone(), qc: this.qc.clone(), f: this.f.map(F => ({ p: F.p.clone(), q: F.q.clone() })), R: this.gripR.clone(), L: this.gripL.clone(), to: eul(Q(), -fx / l * 1.5, this.legYaw * 0.3, -fz / l * 1.5), dir: V(fz / l, 0, -fx / l), head: this.J[2].quaternion.clone(), g: this.gp.clone(), gq: this.aim.clone(), gv: V(0.5, 1.2, -0.6), low: Math.min(this.hip.y, 0.17 + this.heavy * 0.05) };
  }
  die(dt) {
    const d = this.d; if (!d) return; this.dead += dt; const t = this.dead, J = this.J, S = this.suit.size, b = ss(0, 0.28, t), k = ss(0.1, 0.58, t), kk = k * k, e = clamp((t - 0.1) / 0.48, 0, 1) ** 2, bump = Math.sin(clamp((t - 0.58) / 0.16, 0, 1) * Math.PI) * 0.035;
    this.hip.copy(d.h); this.hip.y = mix(mix(d.h.y, d.h.y * 0.72, b), d.low, e) + bump; this.hip.addScaledVector(d.dir, e * 0.42); this.qh.slerpQuaternions(d.qh, d.to, e); this.qc.slerpQuaternions(d.qc, d.to, clamp(e * 1.1, 0, 1)).multiply(eul(q0, Math.sin(b * Math.PI) * -0.3, 0, 0));
    J[0].position.copy(this.hip); J[0].quaternion.copy(this.qh); J[1].quaternion.copy(this.qh).invert().multiply(this.qc); J[2].quaternion.copy(d.head).slerp(eul(q0, -0.25, 0.5, 0.15), b); const chest = this.chest; chest.set(0, 0.1, 0).applyQuaternion(this.qh).add(this.hip);
    for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, F = this.f[i]; a0.set(s * (S.hx + 0.08), i ? -0.66 : -0.76, i ? -0.18 : 0.02).applyQuaternion(this.qh).add(this.hip); a0.y = Math.max(a0.y, 0.08); F.p.copy(d.f[i].p).lerp(a0, kk); F.q.copy(d.f[i].q).slerp(q0.copy(this.qh).multiply(eul(q1, -0.7, 0, 0)), kk); this.leg(i, s, a2.set(s * 0.3, 0.2, -1).applyQuaternion(this.qh).clone()); }
    for (const [j, s, g] of [[6, 1, d.R], [3, -1, d.L]]) { a0.set(s * (S.sh + 0.3), s > 0 ? 0.5 : 0.12, -0.16).applyQuaternion(this.qc).add(chest); a0.y = Math.max(a0.y, 0.06); a0.lerp(g, 1 - b); a1.copy(a0); this.arm(j, s, a1.clone(), a2.set(s, -0.4, 0.6).applyQuaternion(this.qc).clone(), q0.copy(this.qc).multiply(eul(q2, 0.4, 0, s * 0.9)).clone(), chest); }
    const g = this.gun.group; if (d.g.y > 0.05 || d.gv.y > 0) { d.gv.y -= 13 * dt; d.g.addScaledVector(d.gv, dt); d.gq.multiply(eul(q0, -3 * dt, 1.5 * dt, 5 * dt)); } else { d.g.y = 0.05; d.gq.slerp(eul(q0, 0, 0.6, Math.PI / 2), 1 - Math.exp(-dt * 20)); } g.position.copy(d.g); g.quaternion.copy(d.gq);
    if (this.suit.float >= 0) { const o = J[this.suit.float]; o.position.y = Math.max(0.1, o.position.y - t * t * dt * 14); } this.drape(dt, 0, 0, 0, 0);
  }
  revive() { this.dead = 0; this.d = null; for (const k of ['run', 'low', 'sl', 'air', 'spr', 'rl', 'palm', 'kick', 'land', 'legYaw', 'push', 'lf']) this[k] = 0; this.was = false; }
}
Pose.prototype.push = Pose.prototype.rest = 0;
