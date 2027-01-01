// 弾道、火花、弾痕、煙。すべて使い回しの部品で描く。
import * as THREE from 'three';
import * as T from './textures.js';

const UP = new THREE.Vector3(0, 0, 1), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), q0 = new THREE.Quaternion(), m0 = new THREE.Matrix4(), s0 = new THREE.Vector3(), c0 = new THREE.Color();
export class Fx {
  constructor(scene) {
    this.scene = scene; const add = THREE.AdditiveBlending;
    this.tr = []; const tg = new THREE.CylinderGeometry(0.011, 0.011, 1, 5, 1, true); tg.rotateX(Math.PI / 2);
    for (let i = 0; i < 90; i++) { const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ transparent: true, blending: add, depthWrite: false })); m.visible = false; m.frustumCulled = false; scene.add(m); this.tr.push({ m, t: 0, from: new THREE.Vector3(), d: new THREE.Vector3(), L: 0, p: 0 }); }
    this.N = 560; this.sp = new THREE.InstancedMesh(new THREE.BoxGeometry(0.016, 0.016, 1), new THREE.MeshBasicMaterial({ blending: add, transparent: true, depthWrite: false }), this.N); this.sp.frustumCulled = false; this.sp.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.N * 3), 3); scene.add(this.sp); this.ps = Array.from({ length: this.N }, () => ({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), t: 0, T: 1, c: new THREE.Color(), s: 1 })); this.pi = 0;
    this.dec = []; const dm = new THREE.MeshBasicMaterial({ map: T.holeTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); for (let i = 0; i < 70; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.17), dm); m.visible = false; scene.add(m); this.dec.push(m); } this.di = 0;
    const st = T.smokeTex(); this.sm = Array.from({ length: 26 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, transparent: true, opacity: 0, depthWrite: false })); s.visible = false; scene.add(s); return { s, v: new THREE.Vector3(), t: 0 }; }); this.smi = 0; this.ti = 0;
    this.light = new THREE.PointLight(0xffb060, 0, 12, 2); scene.add(this.light);
    for (let i = 0; i < this.N; i++) this.sp.setMatrixAt(i, m0.makeScale(0, 0, 0));
    this.domes = new Map(); this.beams = new Map(); this.rings = []; this.time = 0;
    this.ballG = new THREE.SphereGeometry(1, 40, 24); this.beamG = new THREE.CylinderGeometry(1, 0.16, 1, 24, 1, true); this.beamG.translate(0, 0.5, 0); this.beamG.rotateX(Math.PI / 2); this.ringG = new THREE.RingGeometry(0.9, 1, 64); this.ringG.rotateX(-Math.PI / 2);
  }
  // サンクチュアリ: 縁が光り、格子が流れる球
  dome(d, color) {
    const U = { c: { value: new THREE.Color(color) }, k: { value: 0 }, t: { value: 0 }, h: { value: 0 } };
    const m = new THREE.Mesh(this.ballG, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 p,n,v;void main(){p=position;vec4 m=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-m.xyz;gl_Position=projectionMatrix*m;}',
      fragmentShader: `varying vec3 p,n,v;uniform vec3 c;uniform float k,t,h;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(v))),2.4);vec2 g=vec2(atan(p.x,p.z)*7.,p.y*7.);g.x+=step(1.,mod(g.y,2.))*.5;vec2 q=abs(fract(g)-.5);float l=smoothstep(.43,.5,max(q.x,q.y));
        float w=.5+.5*sin(p.y*9.-t*3.);gl_FragColor=vec4(c*(f*.95+l*(.10+w*.16)+.035+h*(.25+l))*k,1.);}` }));
    m.position.set(d.x, d.y, d.z); m.renderOrder = 3; this.scene.add(m); this.domes.set(d, { m, U });
  }
  domeHit(d) { const q = this.domes.get(d); if (q) q.U.h.value = 1; }
  boom(at, r, color) { const m = new THREE.Mesh(this.ringG, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })), b = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot ||= T.softDot(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.set(at.x, at.y - 0.8, at.z); b.position.set(at.x, at.y, at.z); this.scene.add(m, b); this.rings.push({ m, b, r, t: 0, c: new THREE.Color(color) }); this.burst(at, null, 70, 0xffa040, 13, 2.2, 0.6); this.burst(at, null, 30, color, 9, 2, 0.5); for (let i = 0; i < 7; i++) { const t = i / 7 * 6.28; this.smoke(at, { x: Math.cos(t) * 3, y: 0.8, z: Math.sin(t) * 3 }, 2, 0.34); } this.flash(at, 5); }
  // サイコキャノン: 毎フレーム呼ぶ。k<0 はためている間の光の玉
  beam(id, from, to, k, color) {
    let q = this.beams.get(id); if (!q) { const mk = g => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); m.frustumCulled = false; this.scene.add(m); return m; }; q = { a: mk(this.beamG), b: mk(this.beamG), o: mk(this.ballG) }; this.beams.set(id, q); }
    q.live = true; const w = 1 + Math.sin(this.time * 70) * 0.08, L = v0.subVectors(to, from).length(); v0.divideScalar(L || 1); q.a.visible = q.b.visible = k >= 0;
    for (const m of [q.a, q.b]) { m.position.copy(from); m.quaternion.setFromUnitVectors(UP, v0); } const e = Math.max(0, k); q.a.scale.set(0.72 * e * w, 0.72 * e * w, L); q.b.scale.set(0.3 * e * w, 0.3 * e * w, L); q.a.material.color.set(color).multiplyScalar(0.3 * e); q.b.material.color.set(color).lerp(c0.set(0xffffff), 0.45).multiplyScalar(0.8 * e);
    q.o.position.copy(from); q.o.scale.setScalar((k < 0 ? -k * 0.07 : 0.06 * e) * w); q.o.material.color.set(color).lerp(c0.set(0xffffff), 0.3).multiplyScalar(1.3); if (Math.random() < 0.7) this.burst(from, null, 2, color, 2.5, 0.7, 0.2);
  }
  tracer(from, to, color) { const q = this.tr[this.ti++ % this.tr.length]; q.from.copy(from); q.d.set(to.x, to.y, to.z).sub(from); q.L = q.d.length(); if (q.L < 1.5) return; q.d.divideScalar(q.L); q.p = 0; q.t = 1; q.m.material.color.set(color).multiplyScalar(5); q.m.quaternion.setFromUnitVectors(UP, q.d); q.m.visible = true; }
  burst(at, n, count, color, speed = 6, size = 1, life = 0.35) { for (let i = 0; i < count; i++) { const p = this.ps[this.pi++ % this.N]; p.p.set(at.x, at.y, at.z); p.v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.25 + Math.random() * 0.75)); if (n) { p.v.x += n.x * speed * 0.7; p.v.y += n.y * speed * 0.7; p.v.z += n.z * speed * 0.7; } p.t = p.T = life * (0.5 + Math.random()); p.c.set(color).multiplyScalar(4); p.s = size; } }
  smoke(at, v, size, op = 0.3, color = 0xa8a4b4) { const q = this.sm[this.smi++ % this.sm.length]; q.s.position.set(at.x, at.y, at.z); q.v.set(v.x, v.y, v.z); q.t = 1; q.size = size; q.op = op; q.s.material.color.set(color); q.s.material.rotation = Math.random() * 6; q.s.visible = true; }
  impact(at, n, puff = true) { this.burst(at, n, puff ? 9 : 4, 0xffa040, 5); if (puff) this.smoke({ x: at.x + n.x * 0.08, y: at.y + n.y * 0.08, z: at.z + n.z * 0.08 }, { x: n.x * 0.6, y: n.y * 0.6 + 0.25, z: n.z * 0.6 }, 0.32, 0.34); const m = this.dec[this.di++ % this.dec.length]; m.position.set(at.x + n.x * 0.006, at.y + n.y * 0.006, at.z + n.z * 0.006); m.quaternion.setFromUnitVectors(UP, v0.set(n.x, n.y, n.z)); m.rotateZ(Math.random() * 6); m.visible = true; }
  flash(at, k = 1) { this.light.position.copy(at); this.light.intensity = 30 * k; }
  update(dt) {
    this.time += dt; this.light.intensity = Math.max(0, this.light.intensity - dt * 420);
    for (const [d, q] of this.domes) { q.age = (q.age || 0) + dt; const k = Math.min(1, q.age * 4); q.m.scale.setScalar(d.r * (1 - (1 - k) ** 3)); q.U.t.value = this.time; q.U.h.value = Math.max(0, q.U.h.value - dt * 5); q.U.k.value = Math.min(1, d.t * 1.6) * (d.t < 1.5 && Math.sin(d.t * 26) < 0 ? 0.6 : 1); if (d.t <= 0) this.drop(d); }
    for (const q of this.beams.values()) { if (!q.live) q.a.visible = q.b.visible = q.o.visible = false; else q.o.visible = true; q.live = false; }
    this.rings = this.rings.filter(q => { q.t += dt * 2.4; const k = Math.min(1, q.t), e = 1 - (1 - k) ** 3; q.m.scale.setScalar(Math.max(0.01, q.r * e)); q.m.material.color.copy(q.c).multiplyScalar((1 - k) ** 2 * 1.3); q.b.scale.setScalar(q.r * (0.5 + e)); q.b.material.color.set(0xff8a3a).multiplyScalar((1 - k) ** 2 * 3); if (k < 1) return true; this.scene.remove(q.m, q.b); q.m.material.dispose(); q.b.material.dispose(); return false; });
    for (const q of this.tr) if (q.t > 0) { q.p += dt * 260; const a = Math.min(q.L, q.p), b = Math.max(0, Math.min(q.L, q.p - 9)); if (b >= q.L - 0.01) { q.t = 0; q.m.visible = false; continue; } q.m.position.copy(q.from).addScaledVector(q.d, (a + b) / 2); q.m.scale.set(1, 1, Math.max(0.05, a - b)); }
    for (let i = 0; i < this.N; i++) { const p = this.ps[i]; if (p.t <= 0) continue; p.t -= dt; if (p.t <= 0) { this.sp.setMatrixAt(i, m0.makeScale(0, 0, 0)); continue; } p.v.y -= 11 * dt; p.v.multiplyScalar(1 - dt * 1.5); p.p.addScaledVector(p.v, dt); if (p.p.y < 0.02) { p.p.y = 0.02; p.v.y *= -0.35; } const k = p.t / p.T; q0.setFromUnitVectors(UP, v1.copy(p.v).normalize()); this.sp.setMatrixAt(i, m0.compose(p.p, q0, s0.set(k * p.s, k * p.s, Math.min(0.4, p.v.length() * 0.035) * p.s))); this.sp.setColorAt(i, c0.copy(p.c).multiplyScalar(k)); }
    this.sp.instanceMatrix.needsUpdate = this.sp.instanceColor.needsUpdate = true;
    for (const q of this.sm) if (q.t > 0) { q.t -= dt * 1.5; if (q.t <= 0) { q.s.visible = false; continue; } q.s.position.addScaledVector(q.v, dt); q.s.scale.setScalar(q.size * (1.8 - q.t)); q.s.material.opacity = q.t * q.op; }
  }
  drop(d) { const q = this.domes.get(d); if (q) { this.scene.remove(q.m); q.m.material.dispose(); this.domes.delete(d); } }
  clear() { for (const d of [...this.domes.keys()]) this.drop(d); for (const q of this.beams.values()) q.a.visible = q.b.visible = q.o.visible = false; for (const m of this.dec) m.visible = false; }
}
