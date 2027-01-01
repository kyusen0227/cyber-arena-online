// 弾道、火花、弾痕、煙。すべて使い回しの部品で描く。
import * as THREE from 'three';
import * as T from './textures.js';

const UP = new THREE.Vector3(0, 0, 1), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), q0 = new THREE.Quaternion(), m0 = new THREE.Matrix4(), s0 = new THREE.Vector3(), c0 = new THREE.Color();
export class Fx {
  constructor(scene) {
    this.scene = scene; const add = THREE.AdditiveBlending;
    this.tr = []; const tg = new THREE.CylinderGeometry(0.011, 0.011, 1, 5, 1, true); tg.rotateX(Math.PI / 2);
    for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ transparent: true, blending: add, depthWrite: false })); m.visible = false; m.frustumCulled = false; scene.add(m); this.tr.push({ m, t: 0, from: new THREE.Vector3(), d: new THREE.Vector3(), L: 0, p: 0 }); }
    this.N = 420; this.sp = new THREE.InstancedMesh(new THREE.BoxGeometry(0.016, 0.016, 1), new THREE.MeshBasicMaterial({ blending: add, transparent: true, depthWrite: false }), this.N); this.sp.frustumCulled = false; this.sp.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.N * 3), 3); scene.add(this.sp); this.ps = Array.from({ length: this.N }, () => ({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), t: 0, T: 1, c: new THREE.Color(), s: 1 })); this.pi = 0;
    this.dec = []; const dm = new THREE.MeshBasicMaterial({ map: T.holeTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); for (let i = 0; i < 70; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.17), dm); m.visible = false; scene.add(m); this.dec.push(m); } this.di = 0;
    const st = T.smokeTex(); this.sm = Array.from({ length: 26 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, transparent: true, opacity: 0, depthWrite: false })); s.visible = false; scene.add(s); return { s, v: new THREE.Vector3(), t: 0 }; }); this.smi = 0; this.ti = 0;
    this.light = new THREE.PointLight(0xffb060, 0, 12, 2); scene.add(this.light);
    for (let i = 0; i < this.N; i++) this.sp.setMatrixAt(i, m0.makeScale(0, 0, 0));
  }
  tracer(from, to, color) { const q = this.tr[this.ti++ % this.tr.length]; q.from.copy(from); q.d.set(to.x, to.y, to.z).sub(from); q.L = q.d.length(); if (q.L < 1.5) return; q.d.divideScalar(q.L); q.p = 0; q.t = 1; q.m.material.color.set(color).multiplyScalar(5); q.m.quaternion.setFromUnitVectors(UP, q.d); q.m.visible = true; }
  burst(at, n, count, color, speed = 6, size = 1, life = 0.35) { for (let i = 0; i < count; i++) { const p = this.ps[this.pi++ % this.N]; p.p.set(at.x, at.y, at.z); p.v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.25 + Math.random() * 0.75)); if (n) { p.v.x += n.x * speed * 0.7; p.v.y += n.y * speed * 0.7; p.v.z += n.z * speed * 0.7; } p.t = p.T = life * (0.5 + Math.random()); p.c.set(color).multiplyScalar(4); p.s = size; } }
  smoke(at, v, size, op = 0.3, color = 0xa8a4b4) { const q = this.sm[this.smi++ % this.sm.length]; q.s.position.set(at.x, at.y, at.z); q.v.set(v.x, v.y, v.z); q.t = 1; q.size = size; q.op = op; q.s.material.color.set(color); q.s.material.rotation = Math.random() * 6; q.s.visible = true; }
  impact(at, n) { this.burst(at, n, 9, 0xffa040, 5); this.smoke({ x: at.x + n.x * 0.08, y: at.y + n.y * 0.08, z: at.z + n.z * 0.08 }, { x: n.x * 0.6, y: n.y * 0.6 + 0.25, z: n.z * 0.6 }, 0.32, 0.34); const m = this.dec[this.di++ % this.dec.length]; m.position.set(at.x + n.x * 0.006, at.y + n.y * 0.006, at.z + n.z * 0.006); m.quaternion.setFromUnitVectors(UP, v0.set(n.x, n.y, n.z)); m.rotateZ(Math.random() * 6); m.visible = true; }
  flash(at, k = 1) { this.light.position.copy(at); this.light.intensity = 30 * k; }
  update(dt) {
    this.light.intensity = Math.max(0, this.light.intensity - dt * 420);
    for (const q of this.tr) if (q.t > 0) { q.p += dt * 260; const a = Math.min(q.L, q.p), b = Math.max(0, Math.min(q.L, q.p - 9)); if (b >= q.L - 0.01) { q.t = 0; q.m.visible = false; continue; } q.m.position.copy(q.from).addScaledVector(q.d, (a + b) / 2); q.m.scale.set(1, 1, Math.max(0.05, a - b)); }
    for (let i = 0; i < this.N; i++) { const p = this.ps[i]; if (p.t <= 0) continue; p.t -= dt; if (p.t <= 0) { this.sp.setMatrixAt(i, m0.makeScale(0, 0, 0)); continue; } p.v.y -= 11 * dt; p.v.multiplyScalar(1 - dt * 1.5); p.p.addScaledVector(p.v, dt); if (p.p.y < 0.02) { p.p.y = 0.02; p.v.y *= -0.35; } const k = p.t / p.T; q0.setFromUnitVectors(UP, v1.copy(p.v).normalize()); this.sp.setMatrixAt(i, m0.compose(p.p, q0, s0.set(k * p.s, k * p.s, Math.min(0.4, p.v.length() * 0.035) * p.s))); this.sp.setColorAt(i, c0.copy(p.c).multiplyScalar(k)); }
    this.sp.instanceMatrix.needsUpdate = this.sp.instanceColor.needsUpdate = true;
    for (const q of this.sm) if (q.t > 0) { q.t -= dt * 1.5; if (q.t <= 0) { q.s.visible = false; continue; } q.s.position.addScaledVector(q.v, dt); q.s.scale.setScalar(q.size * (1.8 - q.t)); q.s.material.opacity = q.t * q.op; }
  }
  clear() { for (const m of this.dec) m.visible = false; }
}
