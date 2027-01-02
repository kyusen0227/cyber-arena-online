// 飛行機の見た目。翼が上下2枚で、浮きと小さな車輪を持つ小型機。作り方と材質は車と同じ。落下傘と空の輪もここで描く。正面は -Z
import * as THREE from 'three';
import { Forge } from './suit.js';
import { HALF, V, M, team, dark, mid, steel, black, seat, bar, join, lamp, stick } from './ride-kit.js';
import { PLANE } from './config.js';

const MODELS = {}, UPPER = 3.34, LOW = 1.22;
// 翼の断面。丸い棒を平たくつぶす
const wing = (F, span, chord, t, x, y, z, o) => F.put(new THREE.CylinderGeometry(0.5, 0.5, span, F.n(22, 10)).rotateZ(HALF).scale(1, t, chord).translate(x, y, z), o);
const spin = (F, pts, y, z, sx, o, x = 0) => F.put(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), F.n(24, 12)).rotateX(HALF).scale(sx, 1, 1).translate(x, y, z), o);
function build(detail) {
  // 骨: 0=機体 1=プロペラ 2=昇降舵 3=方向舵 4=左の補助翼 7=右の補助翼
  const F = new Forge(detail), bones = [[-1, 0, 0, 0], [0, 0, 1.5, -2.55], [0, 0, 1.78, 3.2], [0, 0, 1.8, 3.28], [0, -2.5, UPPER, -0.36], [0, 0, 0, 0], [0, 0, 0, 0], [0, 2.5, UPPER, -0.36]].map(([parent, ...at]) => ({ parent, at, pos: at })), box = (...a) => F.box(...a);
  // ---- 胴。前が太く、後ろへ細くなる ----
  spin(F, [[0.02, -2.3], [0.3, -2.3], [0.46, -2.18], [0.5, -1.7], [0.52, -0.9], [0.51, 0.3], [0.42, 1.4], [0.27, 2.5], [0.12, 3.4], [0.02, 3.44]], 1.5, 0, 0.92, team()); F.ring(0.5, 0.025, 0, 1.5, -1.62, steel(), 0, 0, 0); F.ring(0.43, 0.02, 0, 1.5, 1.38, dark(), 0, 0, 0);
  F.cyl(0.36, 0.36, 0.1, 0, 1.5, -2.3, black(), HALF, 0, 0, 20); for (let i = 0; i < 7; i++) { const t = i / 7 * Math.PI * 2; F.cyl(0.07, 0.07, 0.2, Math.sin(t) * 0.24, 1.5 + Math.cos(t) * 0.24, -2.34, steel(), 0, 0, -t, 10); } F.ring(0.43, 0.05, 0, 1.5, -2.24, dark(), 0, 0, 0);
  // ---- 操縦席。ふち、風よけ、背もたれ ----
  F.put(new THREE.CylinderGeometry(0.34, 0.34, 0.05, F.n(22, 12)).scale(1, 1, 1.35).translate(0, 1.995, 0.14), black()); F.put(new THREE.TorusGeometry(0.34, 0.035, detail ? 8 : 5, F.n(26, 14)).rotateX(HALF).scale(1, 1, 1.35).translate(0, 2.02, 0.14), M('cloth', 0x4a342a, 0)); box(0.4, 0.42, 0.1, 0, 2.12, 0.56, seat, 0.14, 0, 0, 0.05); box(0.56, 0.05, 0.05, 0, 2.06, -0.4, steel(), 0, 0, 0, 0.015); box(0.5, 0.24, 0.02, 0, 2.17, -0.37, M('steel', 0x9cc4d8, 0), 0.5, 0, 0, 0.008);
  // ---- 翼 ----
  wing(F, 7.9, 1.42, 0.13, 0, UPPER, -0.95, team()); wing(F, 7.1, 1.4, 0.12, 0, LOW, -0.75, team());
  F.both(() => {
    for (const x of [1.1, 3]) { bar(F, [x, LOW, -1.15], [x, UPPER, -1.35], 0.032, dark()); bar(F, [x, LOW, -0.3], [x, UPPER, -0.5], 0.032, dark()); } bar(F, [1.12, LOW + 0.05, -0.75], [2.98, UPPER - 0.05, -0.92], 0.009, steel()); bar(F, [1.12, UPPER - 0.05, -0.92], [2.98, LOW + 0.05, -0.75], 0.009, steel()); bar(F, [0.34, 1.9, -1.1], [0.5, UPPER, -1.25], 0.03, dark()); bar(F, [0.36, 1.9, -0.5], [0.5, UPPER, -0.6], 0.03, dark());
    F.ball(0.1, 3.95, UPPER, -0.95, team(), 12); box(1.9, 0.045, 0.3, 2.5, UPPER, -0.22, mid(7), 0, 0, 0, 0.015); box(0.9, 0.02, 1.02, 1.75, LOW + 0.055, -0.75, dark(), 0, 0, 0, 0.006); bar(F, [1.36, LOW + 0.05, -0.1], [1.36, LOW + 0.95, -0.14], 0.02, steel()); bar(F, [2.2, LOW + 0.05, -0.1], [2.2, LOW + 0.95, -0.14], 0.02, steel()); bar(F, [1.36, LOW + 0.95, -0.14], [2.2, LOW + 0.95, -0.14], 0.022, black()); // 仲間が立つ所と、つかまる棒
    // 浮きと、横の小さな車輪
    spin(F, [[0.02, -2.5], [0.13, -2.4], [0.24, -2], [0.29, -1.2], [0.29, 0.5], [0.2, 1.5], [0.06, 2.2], [0.02, 2.24]], 0.33, 0, 0.95, mid(), 1.15); box(0.1, 0.02, 3, 1.15, 0.62, -0.5, dark(), 0, 0, 0, 0.006); F.ring(0.28, 0.018, 1.15, 0.33, -1.3, team(), 0, 0, 0); F.cyl(0.2, 0.2, 0.11, 1.5, 0.2, -0.2, black(), 0, 0, HALF, 18); F.cyl(0.09, 0.09, 0.13, 1.5, 0.2, -0.2, steel(), 0, 0, HALF, 12);
    bar(F, [1.15, 0.58, -1.5], [0.4, 1.2, -1.2], 0.035, steel()); bar(F, [1.15, 0.58, 0.3], [0.4, 1.2, 0], 0.035, steel()); bar(F, [1.15, 0.58, -1.5], [1.15, LOW, -1.1], 0.03, steel()); bar(F, [1.15, 0.58, 0.3], [1.15, LOW, -0.3], 0.03, steel());
    F.cyl(0.035, 0.035, 0.5, 0.42, 1.22, -1.9, steel(), 1.35, 0, 0, 10); // 排気の管
  });
  bar(F, [-1.15, 0.5, -1.5], [1.15, 0.5, -1.5], 0.03, steel()); bar(F, [-1.15, 0.5, 0.3], [1.15, 0.5, 0.3], 0.03, steel());
  // ---- 尾 ----
  wing(F, 2.7, 0.7, 0.07, 0, 1.78, 2.95, team()); box(2.5, 0.04, 0.3, 0, 1.78, 3.38, mid(2), 0, 0, 0, 0.015); F.put(new THREE.CylinderGeometry(0.5, 0.5, 1.05, F.n(18, 10)).scale(0.07, 1, 0.85).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, 0.22, 0, 0)).translate(0, 2.16, 2.9), team()); box(0.045, 0.98, 0.36, 0, 2.18, 3.5, mid(3), 0, 0, 0, 0.015);
  // ---- プロペラ ----
  F.cyl(0.03, 0.13, 0.26, 0, 1.5, -2.66, steel(1), -HALF, 0, 0, 14); for (const s of [-1, 1]) { box(0.13, 0.95, 0.035, 0, 1.5 + s * 0.55, -2.58, dark(1), 0, s * 0.45, 0, 0.015); box(0.125, 0.12, 0.037, 0, 1.5 + s * 1.0, -2.58, M('armor', 0xe8b02c, 1), 0, s * 0.45, 0, 0.012); }
  const L = []; for (const s of [-1, 1]) lamp(L, new THREE.SphereGeometry(0.06, 8, 6), s * 4.02, UPPER, -1.1, s < 0 ? [1, 0, 0] : [0, 0, 1]); lamp(L, new THREE.CircleGeometry(0.1, 14).rotateY(Math.PI), 0.0, 1.06, -2.02, [0, 0, 1]); lamp(L, new THREE.SphereGeometry(0.05, 8, 6), 0, 2.72, 3.1, [1, 0, 0]);
  const art = [-1, 1].map(s => stick(new THREE.PlaneGeometry(2.7, 0.84).rotateX(-HALF).translate(s * 2.25, UPPER + 0.075, -1.02), 0, s < 0 ? 0 : 160, 512, 160));
  return { geometry: F.build(bones, 0.0625), bones, lamps: join(L), decals: join(art), disc: new THREE.CircleGeometry(1.07, 30) };
}
export const planeModel = detail => MODELS[detail] ||= build(detail);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 動く所。プロペラは速くなると、円に溶けて見える
export function movePlane(b, c, dt, mat) {
  const on = !!c.riders[0], J = b.J, e = Math.min(1, dt * 7); b.rev = (b.rev || 0) + ((on ? 0.55 + Math.min(0.45, Math.abs(c.u) / 30) : c.air ? 0.4 : 0) - (b.rev || 0)) * Math.min(1, dt * (on ? 2.2 : 0.9)); b.spin = (b.spin + b.rev * 46 * dt) % (Math.PI * 2); J[1].rotation.z = b.spin; if (on) mat.opacity = clamp(b.rev - 0.3, 0, 1) * 0.3; b.disc.visible = b.rev > 0.3;
  const r = clamp(c.steer, -1, 1), p = clamp((c.pitch - (b.p0 ?? c.pitch)) / Math.max(dt, 0.004) * 0.5, -0.4, 0.4); b.p0 = c.pitch; J[7].rotation.x += (r * 0.35 - J[7].rotation.x) * e; J[4].rotation.x = -J[7].rotation.x; J[3].rotation.y += (r * 0.4 - J[3].rotation.y) * e; J[2].rotation.x += (p - J[2].rotation.x) * e; J[0].rotation.z = c.air ? Math.sin(performance.now() * 0.0013) * 0.012 : 0;
}

// 落下傘と空の輪
const C = new THREE.Color(), Q = new THREE.Quaternion(), S = V(1, 1, 1), P = V(), MX = new THREE.Matrix4(), Z = V(0, 0, 1), AMBER = new THREE.Color(2.3, 1.5, 0.5), MINT = new THREE.Color(0.35, 0.95, 0.75);
function canopy() { // 8枚の布をつないだ傘と、つりひも
  const P = [], K = [], I = [], N = 8, R = 2.5, at = (i, v) => { const t = i / N / 4 * Math.PI * 2, e = Math.abs(Math.sin(t * N / 2)) * 0.14 * v, r = R * Math.sin(v * 1.25) * (1 + e * 0.3); return [Math.sin(t) * r, 4.1 + R * 0.72 * (Math.cos(v * 1.25) - e * 0.5), Math.cos(t) * r]; }, quad = (a, b, c, d, k) => { const n = P.length / 3; for (const p of [a, b, c, d]) { P.push(...p); K.push(k, k, k); } I.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  for (let i = 0; i < N * 4; i++) for (let j = 0; j < 5; j++) quad(at(i, 0.06 + j / 5 * 0.94), at(i, 0.06 + (j + 1) / 5 * 0.94), at(i + 1, 0.06 + (j + 1) / 5 * 0.94), at(i + 1, 0.06 + j / 5 * 0.94), (i >> 2) % 2 ? 1 : -1);
  for (let i = 0; i < N; i++) { const a = at(i * 4, 1), s = a[0] > 0 ? 0.2 : -0.2, w = 0.01; quad(a, [a[0] + w, a[1], a[2] + w], [s * 2.2 + w, 2, w], [s * 2.2, 2, 0], 0); } for (const s of [-1, 1]) { const w = 0.012; quad([s * 0.44, 2, 0], [s * 0.44, 2, w * 2], [s * 0.2, 1.3, w * 2], [s * 0.2, 1.3, 0], 0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
export class SkyView {
  constructor(scene) {
    this.scene = scene; this.g = new THREE.Group(); scene.add(this.g); this.list = []; this.tint = { value: new THREE.Color(1, 1, 1) }; this.cloth = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x241f1a }); const T = this.tint; this.cloth.onBeforeCompile = s => { s.uniforms.uTint = T; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint;').replace('#include <color_fragment>', 'diffuseColor.rgb=vColor.r>.5?uTint*.72:vColor.r<-.5?vec3(.66,.63,.57):vec3(.12);'); };
    this.ringM = new THREE.MeshBasicMaterial({ transparent: true, fog: false }); this.rings = new THREE.InstancedMesh(new THREE.TorusGeometry(PLANE.ring, 0.26, 8, 44), this.ringM, 3); this.rings.setColorAt(0, AMBER); this.rings.frustumCulled = false; this.rings.count = 0; this.rings.visible = false; this.g.add(this.rings);
  }
  clear() { for (const m of this.list) m.visible = false; this.rings.visible = false; }
  update(dt, time, sim, me, paint) {
    let n = 0; this.tint.value.set(paint); for (const a of sim.actors) { const h = a.chute; if (!h?.on || !a.alive) continue; const m = this.list[n] ||= this.add(), k = clamp((h.t - PLANE.chute.wait) * 3, 0.05, 1); m.visible = true; m.position.set(a.x, a.y, a.z); m.scale.set(k, 0.6 + 0.4 * k, k); m.rotation.set(Math.sin(time * 1.3 + n) * 0.06 - a.vz * 0.02, n, Math.cos(time * 1.1 + n) * 0.06 + a.vx * 0.02); n++; } for (; n < this.list.length; n++) this.list[n].visible = false;
    // 次の輪は大きく光り、その先の2つは薄く見える。乗っていないときは、1つ目だけ
    const L = sim.map.rings, A = sim.lap, R = this.rings; R.visible = !!L && !!me?.alive; if (!R.visible) return; const K = A.on ? Math.min(3, L.length - A.n) : 1; for (let i = 0; i < K; i++) { const p = L[A.n + i], a = L[A.n + i - 1] || p, b = L[A.n + i + 1] || p, k = i || !A.on ? 1 : 1 + 0.04 * Math.sin(time * 5); Q.setFromUnitVectors(Z, P.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize()); R.setMatrixAt(i, MX.compose(P.set(p.x, p.y, p.z), Q, S.setScalar(k))); R.setColorAt(i, C.copy(i || !A.on ? MINT : AMBER).multiplyScalar(i ? 0.9 - i * 0.28 : 1)); } R.count = K; R.instanceMatrix.needsUpdate = R.instanceColor.needsUpdate = true;
  }
  add() { const m = new THREE.Mesh(SkyView.geo ||= canopy(), this.cloth); m.castShadow = true; m.rotation.order = 'YXZ'; this.g.add(m); return m; }
  dispose() { this.g.removeFromParent(); this.cloth.dispose(); this.ringM.dispose(); this.rings.geometry.dispose(); }
}
