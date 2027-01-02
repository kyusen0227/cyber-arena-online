// グレネードの形と見え方。飛んでいる玉、手に持った玉、投げる前に出す軌道の線
import * as THREE from 'three';
import { Bag } from './world.js';
import { mesh, box, facet } from './gun.js';
import { softDot } from './textures.js';
import { GRENADE, TEAM } from './config.js';

// 半径 3.4cm。手に持つ大きさで作り、飛んでいる間は見失わないように大きくする
export function nadeModel(color) {
  const B = new Bag(), at = (m, r0, r1, l, y, o) => B.add(m, facet(r1, r0, l, 10), 0, y, 0, o), R = 0.034;
  at('shell', R * 0.62, R, 0.016, -0.03, { color: 0x3c4650 }); at('shell', R, R, 0.012, -0.016, { color: 0x3c4650 }); at('glow', R * 0.94, R * 0.94, 0.009, -0.0055, { color }); at('shell', R, R, 0.012, 0.005, { color: 0x3c4650 }); at('shell', R, R * 0.6, 0.016, 0.019, { color: 0x3c4650 });
  for (let i = 0; i < 5; i++) { const t = i / 5 * Math.PI * 2; B.add('poly', box(0.01, 0.034, 0.005), Math.sin(t) * R, -0.006, Math.cos(t) * R, { ry: t }); }
  at('steel', 0.011, 0.011, 0.014, 0.033); at('steel', 0.015, 0.015, 0.006, 0.042); at('glow', 0.006, 0.006, 0.004, 0.047, { color }); B.add('steel', box(0.011, 0.003, 0.03), 0, 0.044, 0.016); B.add('steel', box(0.011, 0.036, 0.003), 0, 0.026, 0.0325, { rx: -0.16 }); return mesh(B);
}
const DOTS = 30, v0 = new THREE.Vector3(), M = new THREE.Matrix4();
export class NadeView {
  constructor(scene) { // 試合中に作ると一瞬止まるので、先に全員分を用意する
    const dot = softDot(), own = [nadeModel(TEAM[0].color), nadeModel(TEAM[1].color)];
    this.q = Array.from({ length: 18 }, () => { const g = new THREE.Group(), t = own.map(m => { const c = m.clone(); g.add(c); return c; }), halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); g.visible = halo.visible = false; g.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(g, halo); return { g, t, halo, n: null, off: new THREE.Vector3(), age: 0, spin: 0 }; });
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), DOTS); this.dots.frustumCulled = false; this.ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.44, 32), new THREE.MeshBasicMaterial({ color: 0xffb454, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false })); this.ring.rotation.x = -Math.PI / 2; this.disc = new THREE.Mesh(new THREE.RingGeometry(GRENADE.radius - 0.06, GRENADE.radius, 64), this.ring.material.clone()); this.disc.material.opacity = 0.28; this.disc.rotation.x = -Math.PI / 2; this.dots.visible = this.ring.visible = this.disc.visible = false; scene.add(this.dots, this.ring, this.disc);
  }
  slot(a) { return this.q[a.id % this.q.length]; }
  // 手から離れた所を始まりにして、すぐ本当の道筋に合わせる
  start(n, from) { const s = this.slot(n.a); s.n = n; s.age = 0; s.off.set(0, 0, 0); if (from) s.off.copy(from).sub(v0.set(n.x, n.y, n.z)); }
  clear() { for (const s of this.q) { s.n = null; s.g.visible = s.halo.visible = false; } this.dots.visible = this.ring.visible = this.disc.visible = false; }
  update(dt, sim, me, chars, time, bright) {
    for (const a of sim.actors) {
      const s = this.slot(a), n = sim.nades.find(q => q.a === a), c = chars[a.id], held = !n && a.nadeH > 0 && a.alive && a !== me && c && !(a.cloak > 0), g = s.g; g.visible = !!n || !!held; s.halo.visible = !!n; if (!g.visible) continue; s.t.forEach((m, i) => { m.visible = i === a.team; });
      if (held) { c.palmWorld(v0); g.position.copy(v0); g.scale.setScalar(1.2); g.rotation.set(0.3, a.yaw, 0.2); continue; }
      if (s.n !== n) this.start(n); s.age += dt; const k = Math.max(0, 1 - s.age / 0.22), v = Math.hypot(n.vx, n.vy, n.vz); s.spin += n.still ? 0 : dt * (2 + v * 0.9); g.position.set(n.x, n.y, n.z).addScaledVector(s.off, k * k); g.scale.setScalar(1.25 + (1 - k) * 0.95); g.rotation.set(s.spin, a.id + s.spin * 0.3, n.still ? 1.4 : s.spin * 0.5);
      const foe = me && n.team !== me.team, left = Math.max(0, n.t), on = (left * (left < 0.5 ? 14 : 6)) % 1 < 0.5; s.halo.position.copy(g.position); s.halo.material.color.set(TEAM[n.team].color).multiplyScalar((on ? 2.2 : 0.5) * (foe ? 1 : 0.6)); s.halo.scale.setScalar((on ? 0.7 : 0.45) * (foe ? 1.25 : 0.8) * (1 - k * 0.7));
    }
    const on = !!me && me.alive && me.nadeH > 0.13; this.dots.visible = this.ring.visible = this.disc.visible = on; if (!on) return; this.dots.material.color.set(bright ? 0xff7a10 : 0xfff2d8); this.ring.material.color.set(bright ? 0xff7a10 : 0xffb454); this.disc.material.color.copy(this.ring.material.color); this.disc.material.opacity = bright ? 0.55 : 0.3;
    const q = sim.lob(me), N = Math.round(GRENADE.fuse * 60), gap = N / DOTS; let i = 0; for (let n = 1; n <= N; n++) { sim.fly(q); if (n >= (i + 1) * gap && i < DOTS) { const s = Math.min(1, n / 14) * (1 - i / DOTS * 0.35), d = Math.hypot(q.x - me.x, q.z - me.z) * 0.045 + 0.6; this.dots.setMatrixAt(i++, M.makeScale(s * d, s * d, s * d).setPosition(q.x, q.y, q.z)); } }
    this.dots.count = i; this.dots.instanceMatrix.needsUpdate = true; const y = sim.phys.ground(q.x, q.z, q.y + 0.1, 0.05) + 0.05; this.ring.position.set(q.x, Math.max(y, q.y - 0.06), q.z); this.disc.position.copy(this.ring.position); this.ring.scale.setScalar(1 + Math.sin(time * 7) * 0.08);
  }
}
