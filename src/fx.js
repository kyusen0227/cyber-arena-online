// 弾道、火花、弾痕、煙。すべて使い回しの部品で描く。
import * as THREE from 'three';
import * as T from './textures.js';
import { Puffs } from './puffs.js';

const UP = new THREE.Vector3(0, 0, 1), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), q0 = new THREE.Quaternion(), m0 = new THREE.Matrix4(), s0 = new THREE.Vector3(), c0 = new THREE.Color();
export class Fx {
  constructor(scene) {
    const star = T.starTex(); this.glints = Array.from({ length: 18 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: star, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); s.visible = false; scene.add(s); return s; }); // 試合中に作ると一瞬止まるので、先に用意する
    this.scene = scene; const add = THREE.AdditiveBlending;
    this.tr = []; const tg = new THREE.CylinderGeometry(0.011, 0.011, 1, 5, 1, true); tg.rotateX(Math.PI / 2);
    for (let i = 0; i < 90; i++) { const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ transparent: true, blending: add, depthWrite: false })); m.visible = false; m.frustumCulled = false; scene.add(m); this.tr.push({ m, t: 0, from: new THREE.Vector3(), d: new THREE.Vector3(), L: 0, p: 0 }); }
    this.N = 560; this.sp = new THREE.InstancedMesh(new THREE.BoxGeometry(0.016, 0.016, 1), new THREE.MeshBasicMaterial({ blending: add, transparent: true, depthWrite: false }), this.N); this.sp.frustumCulled = false; this.sp.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.N * 3), 3); scene.add(this.sp); this.ps = Array.from({ length: this.N }, () => ({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), t: 0, T: 1, c: new THREE.Color(), s: 1 })); this.pi = 0;
    this.dec = []; const dm = new THREE.MeshBasicMaterial({ map: T.holeTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); const pg = new THREE.PlaneGeometry(0.2, 0.2); this.holes = [T.holeTex(), T.dentTex()].map(map => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); for (let i = 0; i < 70; i++) { const m = new THREE.Mesh(pg, this.holes[0]); m.visible = false; scene.add(m); this.dec.push(m); } this.di = 0;
    this.dot = T.softDot(); this.hot = Array.from({ length: 16 }, () => { const m = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: this.dot, transparent: true, depthWrite: false, blending: add, polygonOffset: true, polygonOffsetFactor: -3 })); m.visible = false; scene.add(m); return { m, t: 0 }; }); this.hi = 0;
    const sc = T.scorchTex(), sg = new THREE.PlaneGeometry(1, 1); this.burn = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: sc, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.visible = false; scene.add(m); return { m, t: 0 }; }); this.bi = 0;
    this.ND = 110; const dg = new THREE.DodecahedronGeometry(0.5, 0); this.chip = new THREE.InstancedMesh(dg, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), this.ND); this.chip.frustumCulled = false; this.chip.castShadow = false; this.chip.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.ND * 3).fill(1), 3); this.chip.count = 0; scene.add(this.chip); this.chips = [];
    this.fade = 420;
    this.puffs = new Puffs(scene, T.noiseTex()); this.ti = 0;
    this.light = new THREE.PointLight(0xffb060, 0, 12, 2); scene.add(this.light);
    for (let i = 0; i < this.N; i++) this.sp.setMatrixAt(i, m0.makeScale(0, 0, 0));
    this.domes = new Map(); this.beams = new Map(); this.rings = []; this.time = 0;
    this.ballG = new THREE.SphereGeometry(1, 40, 24); this.beamG = new THREE.CylinderGeometry(1, 0.16, 1, 24, 1, true); this.beamG.translate(0, 0.5, 0); this.beamG.rotateX(Math.PI / 2); this.ringG = new THREE.RingGeometry(0.9, 1, 64); this.ringG.rotateX(-Math.PI / 2);
  }
  // 破片。c=色 s=大きさ。床で跳ねて止まり、縮んで消える
  debris(at, n, count, color, speed, size, floor = 0) { for (let i = 0; i < count; i++) { if (this.chips.length >= this.ND) this.chips.shift(); const a = Math.random() * 6.283, u = Math.random() * 1.6 - 0.5, h = speed * (0.35 + Math.random() * 0.75); this.chips.push({ p: new THREE.Vector3(at.x, at.y, at.z), v: new THREE.Vector3(Math.cos(a) * h + n.x * speed, u * h + n.y * speed + speed * 0.35, Math.sin(a) * h + n.z * speed), q: new THREE.Quaternion().random(), w: new THREE.Vector3().random().subScalar(0.5).multiplyScalar(26), s: size * (0.4 + Math.random()), t: 0.7 + Math.random() * 0.8, f: floor, c: new THREE.Color(color).multiplyScalar(0.7 + Math.random() * 0.5) }); } }
  // サンクチュアリ: 縁が光り、格子が流れる球
  dome(d, color) {
    const U = { c: { value: new THREE.Color(color) }, k: { value: 0 }, t: { value: 0 }, h: { value: 0 } };
    const m = new THREE.Mesh(this.ballG, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 p,n,v;void main(){p=position;vec4 m=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-m.xyz;gl_Position=projectionMatrix*m;}',
      fragmentShader: `varying vec3 p,n,v;uniform vec3 c;uniform float k,t,h;void main(){float f=pow(max(1.-abs(dot(normalize(n),normalize(v))),0.),2.4);vec2 g=vec2(atan(p.x,p.z)*7.,p.y*7.);g.x+=step(1.,mod(g.y,2.))*.5;vec2 q=abs(fract(g)-.5);float l=smoothstep(.43,.5,max(q.x,q.y));
        float w=.5+.5*sin(p.y*9.-t*3.);gl_FragColor=vec4(c*(f*.95+l*(.10+w*.16)+.035+h*(.25+l))*k,1.);}` }));
    m.position.set(d.x, d.y, d.z); m.renderOrder = 3; this.scene.add(m); this.domes.set(d, { m, U });
  }
  domeHit(d) { const q = this.domes.get(d); if (q) q.U.h.value = 1; }
  // 爆発: 閃光 → 火の玉 → 地面をはう煙 → 破片と焼け跡。ground=真下の床の高さ
  boom(at, r, color, ground = at.y - 0.8) {
    const m = new THREE.Mesh(this.ringG, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending })), b = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot ||= T.softDot(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), F = this.puffs, R = (a, c) => a + Math.random() * (c - a);
    m.position.set(at.x, ground + 0.06, at.z); b.position.set(at.x, at.y, at.z); this.scene.add(m, b); this.rings.push({ m, b, r, t: 0, c: new THREE.Color(color) });
    for (let i = 0; i < 15; i++) { const a = R(0, 6.283), u = R(-0.1, 1), h = R(1.5, 6) * r / 5; F.add({ x: at.x, y: Math.max(ground + 0.4, at.y), z: at.z }, { x: Math.cos(a) * h, y: u * h * 1.2 + 1.2, z: Math.sin(a) * h }, { size: R(1, 1.9) * r / 5, grow: 2.5, life: R(0.55, 1.15), op: 0.75, heat: R(0.9, 1.35), color: 0x4a444a, drag: 3.2, rise: 1.5 }); }
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283 + R(-0.2, 0.2), h = R(8, 11) * r / 5; F.add({ x: at.x, y: ground + 0.35, z: at.z }, { x: Math.cos(a) * h, y: R(0.1, 0.7), z: Math.sin(a) * h }, { size: 0.8, grow: 3.2, life: R(0.8, 1.5), op: 0.42, color: 0xb0a698, drag: 3, rise: 0.3 }); }
    for (let i = 0; i < 6; i++) F.add({ x: at.x + R(-1, 1), y: at.y + R(0, 0.6), z: at.z + R(-1, 1) }, { x: R(-0.4, 0.4), y: R(1, 2.2), z: R(-0.4, 0.4) }, { size: R(1.2, 1.8), grow: 2.4, life: R(1.6, 2.6), op: 0.4, heat: 0.45, color: 0x55505a, drag: 0.9, rise: 0.4 });
    this.burst(at, null, 60, 0xffa040, 15, 2.2, 0.7); this.burst(at, null, 26, color, 10, 2, 0.5); this.debris({ x: at.x, y: ground + 0.3, z: at.z }, { x: 0, y: 0.5, z: 0 }, 34, 0x6a6664, 8, 0.16, ground);
    const q = this.burn[this.bi++ % this.burn.length]; q.t = 14; q.m.position.set(at.x, ground + 0.012, at.z); q.m.rotation.set(-Math.PI / 2, 0, Math.random() * 6); q.m.scale.setScalar(r * 1.15); q.m.visible = true; this.flash(at, 3.2); this.fade = 460;
  }
  // サイコキャノン: 毎フレーム呼ぶ。k<0 はためている間の光の玉
  beam(id, from, to, k, color) {
    let q = this.beams.get(id); if (!q) { const mk = g => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending })); m.frustumCulled = false; this.scene.add(m); return m; }; q = { a: mk(this.beamG), b: mk(this.beamG), o: mk(this.ballG) }; this.beams.set(id, q); }
    q.live = true; const w = 1 + Math.sin(this.time * 70) * 0.08, L = v0.subVectors(to, from).length(); v0.divideScalar(L || 1); q.a.visible = q.b.visible = k >= 0;
    for (const m of [q.a, q.b]) { m.position.copy(from); m.quaternion.setFromUnitVectors(UP, v0); } const e = Math.max(0, k); q.a.scale.set(0.72 * e * w, 0.72 * e * w, L); q.b.scale.set(0.3 * e * w, 0.3 * e * w, L); q.a.material.color.set(color).multiplyScalar(0.3 * e); q.b.material.color.set(color).lerp(c0.set(0xffffff), 0.45).multiplyScalar(0.8 * e);
    q.o.position.copy(from); q.o.scale.setScalar((k < 0 ? -k * 0.07 : 0.06 * e) * w); q.o.material.color.set(color).lerp(c0.set(0xffffff), 0.3).multiplyScalar(1.3); if (Math.random() < 0.7) this.burst(from, null, 2, color, 2.5, 0.7, 0.2);
  }
  // こちらを狙うスコープの光
  glint(id, at, k) { const q = this.glints[id % this.glints.length]; q.visible = k > 0.02; if (!q.visible) return; q.position.copy(at); q.material.color.setRGB(2.6, 2.5, 2.2).multiplyScalar(k); }
  tracer(from, to, color, w = 1) { const q = this.tr[this.ti++ % this.tr.length]; q.from.copy(from); q.d.set(to.x, to.y, to.z).sub(from); q.L = q.d.length(); if (q.L < 1.5) return; q.d.divideScalar(q.L); q.p = 0; q.t = 1; q.w = w; q.m.material.color.set(color).multiplyScalar(5); q.m.quaternion.setFromUnitVectors(UP, q.d); q.m.visible = true; }
  burst(at, n, count, color, speed = 6, size = 1, life = 0.35) { for (let i = 0; i < count; i++) { const p = this.ps[this.pi++ % this.N]; p.p.set(at.x, at.y, at.z); p.v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.25 + Math.random() * 0.75)); if (n) { p.v.x += n.x * speed * 0.7; p.v.y += n.y * speed * 0.7; p.v.z += n.z * speed * 0.7; } p.t = p.T = life * (0.5 + Math.random()); p.c.set(color).multiplyScalar(4); p.s = size; } }
  smoke(at, v, size, op = 0.3, color = 0xa8a4b4) { this.puffs.add(at, v, { size, op: Math.min(0.8, op * 1.7), color, life: 0.75 }); }
  // kind: 'metal'=火花と赤く焼けた跡  'stone'=粉じんとかけら
  impact(at, n, puff = true, kind = 'stone') {
    if (kind === 'water') { this.burst(at, n, puff ? 14 : 6, 0x8fa9ba, 5, 0.8, 0.42); for (let i = 0; i < 3; i++) this.puffs.add(at, { x: 0, y: 1.2 + i * 1.5, z: 0 }, { size: 0.13 - i * 0.025, grow: 1.9, life: 0.5, op: 0.6, color: 0xe6eef4, drag: 3.2 }); return; } // 水しぶき
    const metal = kind === 'metal', o = { x: at.x + n.x * 0.05, y: at.y + n.y * 0.05, z: at.z + n.z * 0.05 }; this.burst(at, n, puff ? metal ? 13 : 4 : metal ? 5 : 2, metal ? 0xffc070 : 0xffa040, metal ? 7.5 : 4.5, metal ? 0.6 : 0.7, metal ? 0.42 : 0.25);
    if (puff && !metal) { for (const k of [1, 0.45]) this.puffs.add(o, { x: n.x * 2.4 * k, y: n.y * 2.4 * k + 0.25, z: n.z * 2.4 * k }, { size: 0.16, grow: 3.4, life: 0.75, op: 0.6, color: 0xb9b2a8, drag: 4 }); this.debris(o, n, 4, 0x8d8a88, 2.2, 0.035, Math.max(0, at.y - 3)); }
    else if (puff) this.puffs.add(o, { x: n.x * 0.5, y: n.y * 0.5 + 0.4, z: n.z * 0.5 }, { size: 0.12, grow: 2.6, life: 0.5, op: 0.3, color: 0x8f8f98 });
    const m = this.dec[this.di++ % this.dec.length]; m.material = this.holes[metal ? 1 : 0]; m.position.set(at.x + n.x * 0.006, at.y + n.y * 0.006, at.z + n.z * 0.006); m.quaternion.setFromUnitVectors(UP, v0.set(n.x, n.y, n.z)); m.rotateZ(Math.random() * 6); m.scale.setScalar(0.8 + Math.random() * 0.5); m.visible = true;
    if (metal) { const h = this.hot[this.hi++ % this.hot.length]; h.t = 1; h.m.position.copy(m.position).addScaledVector(v0.set(n.x, n.y, n.z), 0.002); h.m.quaternion.copy(m.quaternion); h.m.visible = true; }
  }
  flash(at, k = 1) { this.light.position.copy(at); this.light.intensity = 30 * k; this.fade = 420; }
  update(dt, cam) {
    this.time += dt; this.light.intensity = Math.max(0, this.light.intensity - dt * this.fade); this.puffs.update(dt, cam);
    for (const q of this.hot) if (q.t > 0) { q.t -= dt * 2.2; q.m.visible = q.t > 0; q.m.material.color.setRGB(3.2, 0.9, 0.2).multiplyScalar(Math.max(0, q.t) ** 2); q.m.scale.setScalar(0.35 + q.t * 0.25); }
    for (const q of this.burn) if (q.t > 0) { q.t -= dt; q.m.visible = q.t > 0; q.m.material.opacity = Math.min(1, q.t / 4) * 0.85; }
    if (this.chips.length || this.chip.count) { this.chips = this.chips.filter(c => (c.t -= dt) > 0); this.chips.forEach((c, i) => { c.v.y -= 16 * dt; c.p.addScaledVector(c.v, dt); if (c.p.y < c.f + 0.03 && c.v.y < 0) { c.p.y = c.f + 0.03; c.v.multiplyScalar(0.5); c.v.y *= -0.7; c.w.multiplyScalar(0.5); } c.q.multiply(q0.set(c.w.x * dt / 2, c.w.y * dt / 2, c.w.z * dt / 2, 1).normalize()); this.chip.setMatrixAt(i, m0.compose(c.p, c.q, s0.set(1, 0.6, 0.8).multiplyScalar(c.s * Math.min(1, c.t * 4)))); this.chip.setColorAt(i, c.c); }); this.chip.count = this.chips.length; this.chip.instanceMatrix.needsUpdate = this.chip.instanceColor.needsUpdate = true; }
    for (const [d, q] of this.domes) { q.age = (q.age || 0) + dt; const k = Math.min(1, q.age * 4); q.m.scale.setScalar(d.r * (1 - (1 - k) ** 3)); q.U.t.value = this.time; q.U.h.value = Math.max(0, q.U.h.value - dt * 5); q.U.k.value = Math.min(1, d.t * 1.6) * (d.t < 1.5 && Math.sin(d.t * 26) < 0 ? 0.6 : 1); if (d.t <= 0) this.drop(d); }
    for (const q of this.beams.values()) { if (!q.live) q.a.visible = q.b.visible = q.o.visible = false; else q.o.visible = true; q.live = false; }
    this.rings = this.rings.filter(q => { q.t += dt * 2.4; const k = Math.min(1, q.t), e = 1 - (1 - k) ** 3; q.m.scale.setScalar(Math.max(0.01, q.r * e)); q.m.material.color.copy(q.c).multiplyScalar((1 - k) ** 2 * 1.3); q.b.scale.setScalar(q.r * (0.35 + e * 0.5)); q.b.material.color.set(0xff8a3a).multiplyScalar(Math.max(0, 1 - q.t * 4) ** 2 * 1.6); if (k < 1) return true; this.scene.remove(q.m, q.b); q.m.material.dispose(); q.b.material.dispose(); return false; });
    for (const q of this.tr) if (q.t > 0) { q.p += dt * 260; const a = Math.min(q.L, q.p), b = Math.max(0, Math.min(q.L, q.p - 9 * q.w)); if (b >= q.L - 0.01) { q.t = 0; q.m.visible = false; continue; } q.m.position.copy(q.from).addScaledVector(q.d, (a + b) / 2); q.m.scale.set(q.w, q.w, Math.max(0.05, a - b)); }
    for (let i = 0; i < this.N; i++) { const p = this.ps[i]; if (p.t <= 0) continue; p.t -= dt; if (p.t <= 0) { this.sp.setMatrixAt(i, m0.makeScale(0, 0, 0)); continue; } p.v.y -= 11 * dt; p.v.multiplyScalar(1 - dt * 1.5); p.p.addScaledVector(p.v, dt); if (p.p.y < 0.02) { p.p.y = 0.02; p.v.y *= -0.35; } const k = p.t / p.T; q0.setFromUnitVectors(UP, v1.copy(p.v).normalize()); this.sp.setMatrixAt(i, m0.compose(p.p, q0, s0.set(k * p.s, k * p.s, Math.min(0.4, p.v.length() * 0.035) * p.s))); this.sp.setColorAt(i, c0.copy(p.c).multiplyScalar(k)); }
    this.sp.instanceMatrix.needsUpdate = this.sp.instanceColor.needsUpdate = true;
  }
  drop(d) { const q = this.domes.get(d); if (q) { this.scene.remove(q.m); q.m.material.dispose(); this.domes.delete(d); } }
  clear() { for (const s of this.glints) s.visible = false; for (const d of [...this.domes.keys()]) this.drop(d); for (const q of this.beams.values()) q.a.visible = q.b.visible = q.o.visible = false; for (const m of this.dec) m.visible = false; for (const q of [...this.hot, ...this.burn]) { q.t = 0; q.m.visible = false; } this.puffs.clear(); this.chips = []; }
}
