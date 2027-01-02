// 画面の主役。選んだキャラクターや銃をステージに立たせ、画面の空いた枠に収まるようにカメラを合わせる。
import * as THREE from 'three';
import { Character } from './characters.js';
import { buildGun } from './gun.js';
import { TEAM } from './config.js';

// 立つ場所 [x,y,z]、カメラのある向き(ラジアン)、手前から当てる明かりの強さ
export const SPOTS = { station: { at: [0, 0, 25], az: 0.12, key: 16 }, sea: { at: [9, 0, 12], az: 0.1, key: 5 }, shrine: { at: [0, 0, 16.4], az: 0.1, key: 12 }, roam: { at: [3, 1.12, 33], az: 0.3, key: 6 } };
const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion:reduce)').matches;
const BODY = { d: 5.2, h: 2.16, w: 1.35, y: 0.98 }, GUN = { d: 3, h: 0.62, w: 1.3, y: 1.2 }, HEAD = { d: 2.6, h: 0.62, w: 0.5, y: 1.56 }, CARS = { d: 8.6, h: 2.5, w: 4.5, y: 0.95 };

// 高さ h、幅 w のものが枠 r に収まる視野の広さと、画面をずらす量
export function frameFor(r, W, H, h, w, d) {
  const vis = Math.min(Math.max(h * H / Math.max(r.h, 1), w * H / Math.max(r.w, 1)), 2 * d * 1.1), ok = r.w > 1 && r.h > 1;
  return { fov: 2 * Math.atan(vis / 2 / d) * 180 / Math.PI, dx: ok ? W / 2 - (r.x + r.w / 2) : 0, dy: ok ? H / 2 - (r.y + r.h / 2) : 0 };
}

export class Showcase {
  constructor(scene, light) { Object.assign(this, { scene, light, on: false, key: '', yaw: 0, v: 0, held: false, t: 0, f: null, push: 0, lc: light.color.clone() }); }
  // s = { cls, weapon, team, gun, world }。同じ内容なら何もしない
  set(s) {
    const key = [s.cls, s.weapon, s.team, s.gun, s.world, !!s.car].join(); if (key === this.key) { this.ch?.setFace(s.face); return; } const turn = this.on && !calm; this.drop(); this.key = key; this.s = s; this.on = true;
    const [x, y, z] = SPOTS[s.world].at;
    if (s.car) { this.auto = s.car.body(); this.maker = s.car; this.auto.g.position.set(x, y, z); this.base = Math.PI + 0.75; } else if (s.gun) { const r = this.rifle = buildGun(s.weapon, TEAM[s.team].color), p = this.pivot = new THREE.Group(); r.group.position.z = 0.24; r.group.traverse(o => { if (o.isMesh) o.castShadow = false; }); p.add(r.group); p.position.set(x, y + GUN.y, z); this.scene.add(p); this.base = Math.PI / 2 + 0.35; } else {
      this.a = { id: -1, cls: s.cls, weapon: s.weapon, team: s.team, x, y, z, yaw: 0, pitch: 0, vx: 0, vz: 0, air: false, low: false, slide: 0, sprinting: false, reload: 0, cloak: 0, protect: 0, sk: null, rest: true, look: 0 };
      this.ch = new Character(this.scene, this.a, true, 1); this.ch.U.uRim.value = 0.45; this.ch.setFace(s.face); this.base = Math.PI - 0.3; for (let i = 0; i < 40; i++) this.ch.pose.update(0.03, this.a);
    }
    this.yaw = turn ? 0.9 : 0; this.v = 0; this.turned = false;
  }
  drop() { this.ch?.dispose(); if (this.auto) { this.maker.free(this.auto); this.auto = null; } if (this.pivot) { this.scene.remove(this.pivot); this.pivot.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); } this.ch = this.pivot = this.rifle = null; this.key = ''; }
  close(cam) { if (!this.on) return; this.drop(); this.on = false; this.f = null; const B = this.back; this.back = null; if (B) { cam.position.copy(B.p); cam.quaternion.copy(B.q); cam.fov = B.f; } cam.clearViewOffset(); this.light.intensity = 0; this.light.color.copy(this.lc); }
  reveal() { if (!calm) this.push = 1; } // 奥から近づいて見せる
  grab(on) { this.held = on; if (on) this.v = 0; } spin(rad) { this.yaw += rad; this.v = rad * 50; this.turned = true; }
  // near=顔に寄る
  update(dt, cam, r, W, H, near = false) {
    this.back ||= { p: cam.position.clone(), q: cam.quaternion.clone(), f: cam.fov }; this.t += dt; const S = SPOTS[this.s.world], K = this.s.car ? CARS : this.s.gun ? GUN : near ? HEAD : BODY, [x, y, z] = S.at; if (!this.held) { this.yaw += this.v * dt; this.v *= Math.exp(-dt * 3.5); if (!this.turned && Math.abs(this.v) < 0.01) this.yaw *= Math.exp(-dt * 7); }
    const sway = calm ? 0 : Math.sin(this.t * 0.45) * (this.s.gun ? 0.22 : 0.05); const yaw = this.base + S.az + this.yaw + (this.turned ? 0 : sway);
    if (this.ch) { this.a.yaw = yaw; const d = Math.atan2(Math.sin(Math.PI + S.az - yaw), Math.cos(Math.PI + S.az - yaw)); this.a.look = Math.abs(d) < 1.9 ? Math.max(-0.9, Math.min(0.9, d)) : 0; this.ch.update(dt); } else if (this.auto) { this.auto.g.rotation.y = yaw; this.maker.move(this.auto, dt, { steer: Math.sin(this.t * 0.5) * 0.6 }); } else { this.pivot.rotation.set(0.1, yaw, 0, 'XYZ'); this.pivot.position.y = y + K.y + (calm ? 0 : Math.sin(this.t * 1.3) * 0.008); }
    this.push *= Math.exp(-dt * 3.2); const f = { ...frameFor(r, W, H, K.h, K.w, K.d), d: K.d, y: K.y }, F = this.f ||= { ...f }, k = calm ? 1 : 1 - Math.exp(-dt * 11); for (const q in f) F[q] += (f[q] - F[q]) * k;
    const az = S.az + (calm ? 0 : Math.sin(this.t * 0.21) * 0.035), far = F.d * (1 + this.push * 0.5); cam.position.set(x + Math.sin(az) * far, y + F.y, z + Math.cos(az) * far); cam.rotation.set(0, az, 0); cam.fov = F.fov; cam.setViewOffset(W, H, F.dx, F.dy, W, H);
    this.light.position.set(x + Math.sin(az - 0.75) * 2.3, y + 2.3, z + Math.cos(az - 0.75) * 2.3); this.light.color.set(0xffe2c4); this.light.intensity = S.key;
  }
}
