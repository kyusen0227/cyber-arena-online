// エリア制圧の範囲を床と低い光の壁で示す。守っているチームの色になり、白い床のステージでは、だれもいない間を紺で示す。取り合いの間は点滅する
import * as THREE from 'three';
import { TEAM, ZONE } from './config.js';
const IDLE = new THREE.Color(0xb9b4d8), DARK = new THREE.Color(0x1f3f6e), BOTH = new THREE.Color(0xffb454), HIGH = 2.3;
export class ZoneView {
  constructor(scene) {
    const g = this.g = new THREE.Group(), mat = k => { const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false }); m.userData.k = k; return m; };
    const c = new THREE.CylinderGeometry(1, 1, 1, 72, 6, true); c.translate(0, 0.5, 0); const n = c.attributes.position, f = new Float32Array(n.count * 4); for (let i = 0; i < n.count; i++) f.set([1, 1, 1, (1 - n.getY(i)) ** 1.6], i * 4); c.setAttribute('color', new THREE.BufferAttribute(f, 4));
    this.wall = new THREE.Mesh(c, mat(0.6)); this.wall.material.vertexColors = true; this.ring = new THREE.Mesh(new THREE.RingGeometry(0.955, 1, 96), mat(1.5)); this.fill = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.965, 96), mat(0.4)); this.wave = new THREE.Mesh(new THREE.RingGeometry(0.98, 1, 72), mat(1.2)); for (const m of [this.ring, this.fill, this.wave]) m.rotation.x = -Math.PI / 2;
    this.parts = [this.wall, this.ring, this.fill, this.wave]; g.add(...this.parts); g.visible = false; scene.add(g); this.c = IDLE.clone(); this.k = 0;
  }
  update(dt, t, sim, live, bright) {
    const Z = sim.zone, g = this.g; g.visible = !!Z && live; if (!g.visible) { this.k = 0; this.at = null; return; } const q = sim.map.zones[Z.i]; if (this.at !== q) { this.at = q; this.k = 0; g.position.set(q.x, q.y + 0.035, q.z); } this.k += (1 - this.k) * Math.min(1, dt * 4);
    if (this.bright !== bright) { this.bright = bright; for (const m of this.parts) m.material.blending = bright ? THREE.NormalBlending : THREE.AdditiveBlending; }
    const own = Z.own; this.c.lerp(Z.both ? BOTH : own < 0 ? bright ? DARK : IDLE : this.tmp(own), Math.min(1, dt * 8)); for (const m of this.parts) m.material.color.copy(this.c).multiplyScalar(bright ? 1 : m.material.userData.k);
    const r = q.r, wait = Z.open ? 1 : 0.45, leave = Z.open && Z.t < ZONE.warn ? 0.6 + 0.4 * Math.sin(t * 7) : 1, a = this.k * wait * leave * (Z.both ? 0.7 + 0.3 * Math.sin(t * 14) : 1);
    this.wall.scale.set(r, HIGH * this.k, r); this.ring.scale.setScalar(r); this.fill.scale.setScalar(r); this.wall.material.opacity = a * (bright ? 0.72 : own < 0 && !Z.both ? 0.26 : 0.5); this.ring.material.opacity = a * (bright ? 1 : 0.9); this.fill.material.opacity = a * (bright ? 0.5 : 0.42);
    const w = (t * 0.5) % 1; this.wave.visible = own >= 0; this.wave.scale.setScalar(r * (1 - w)); this.wave.material.opacity = a * w * 0.6; // 守れている間、輪が内側へ集まる
  }
  tmp(t) { return (this.cs ||= TEAM.map(q => new THREE.Color(q.color)))[t]; }
}
