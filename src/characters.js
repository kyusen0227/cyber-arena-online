// 他の人のキャラクター。形(suit.js)、材質(suit-mat.js)、動き(pose.js)、銃を組み合わせる。
import * as THREE from 'three';
import { buildGun, buildSlimGun } from './gun.js';
import { buildSuit } from './suit.js';
import { suitMaterial, suitUniforms } from './suit-mat.js';
import { Pose, makeBones } from './pose.js';
import { softDot } from './textures.js';
import { FacePlate } from './face.js';
import { MechBody } from './mech.js';
import { TEAM, SKILL, CLASSES, MECH } from './config.js';

const tmp = new THREE.Vector3(), EU = new THREE.Euler(), QY = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), SUITS = {}, lerp = (a, b, k, dt) => a + (b - a) * Math.min(1, dt * k), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rest = () => new Promise(r => setTimeout(r));
export const suitOf = (cls, detail) => SUITS[cls + detail] ||= buildSuit(cls, detail);
export async function loadSuits(detail) { for (const c of Object.keys(CLASSES)) { suitOf(c, detail); await rest(); } }

export class Character {
  constructor(scene, a, friendly, detail = 1) {
    const g = this.g = new THREE.Group(), suit = this.suit = suitOf(a.cls, detail), color = TEAM[a.team].color; Object.assign(this, { a, scene, friendly, detail, mech: null, hold: 0, t: 0, fl: 0, hit: 0, dead: 0, dash: 0 });
    this.U = suitUniforms(color, friendly ? 1.1 : 2.8); this.J = makeBones(suit.bones, g); g.updateMatrixWorld(true);
    const m = this.mesh = new THREE.SkinnedMesh(suit.geometry, suitMaterial(this.U)); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2); m.castShadow = m.receiveShadow = true; g.add(m); m.bind(new THREE.Skeleton(this.J), new THREE.Matrix4());
    const r = this.rifle = (detail ? buildGun : buildSlimGun)(a.weapon, color, true); g.add(r.group); r.group.traverse(o => { if (o.isMesh) o.castShadow = !o.material.userData.glow && !o.material.transparent; });
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: Character.dot ||= softDot(), color: new THREE.Color(5, 3.4, 1.8), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); this.flash.position.copy(r.muzzle); r.group.add(this.flash);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: Character.dot, color: 0, transparent: true, opacity: 0.5, depthWrite: false })); this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = 0.02; g.add(this.shadow);
    // 左右の足の真下に置く濃い影。足が地面から離れると薄くなる
    this.feet = [11, 14].map(j => { const s = new THREE.Mesh(this.shadow.geometry, new THREE.MeshBasicMaterial({ map: Character.dot, color: 0, transparent: true, depthWrite: false })); s.rotation.x = -Math.PI / 2; s.scale.set(0.24, 0.38, 1); s.userData.j = j; g.add(s); return s; });
    this.pose = new Pose(a.cls, this.J, suit, r); scene.add(g); this.update(0.016);
  }
  fire() { this.fl = 1; this.pose.fire(); } toss() { this.pose.toss(); } hurt() { this.hit = 1; this.mech?.hurt(); }
  kill(from) { this.dead = 0.0001; const a = this.a, dx = a.x - from.x, dz = a.z - from.z, sn = Math.sin(a.yaw), cs = Math.cos(a.yaw); this.g.rotation.set(0, a.yaw, 0, 'YXZ'); this.pose.kill(-sn * dx - cs * dz, cs * dx - sn * dz); }
  revive() { this.dead = 0; this.U.uVis.value = 1; this.U.uGone.value = 0; this.g.visible = true; this.pose.revive(); }
  setFace(url) { this.faceUrl = url; this.mech?.face.set(url); if (!url && !this.face) return; this.face ||= new FacePlate(this.J[2], this.suit.face, this.U); this.face.set(url); }
  palmWorld(out) { return this.J[5].localToWorld(out.set(0.05, -0.08, 0)); }
  // 乗っていた機体を渡す。残骸として消えるところまでは受け取った側が動かす
  takeMech() { const m = this.mech; this.mech = null; this.hold = 0.3; this.g.visible = true; return m; }
  muzzleWorld(out) { if (this.mech) return this.mech.muzzleWorld(out); this.rifle.group.updateWorldMatrix(true, false); return this.rifle.group.localToWorld(out.copy(this.rifle.muzzle)); }
  update(dt) {
    if (this.a.away) { this.g.visible = false; this.gone = true; return; } if (this.gone) { this.gone = false; this.g.visible = !this.dead; } // オープンワールドで、まだ出ていない敵
    this.hold = Math.max(0, this.hold - dt); const on = this.a.mech > 0 && this.a.alive && this.hold <= 0;
    if (on) { this.mech ||= new MechBody(this.scene, this.a, this.friendly, this.detail, this.faceUrl); this.mech.update(dt); this.g.visible = this.a.boot > MECH.boot - 0.36; } else if (this.mech) { this.mech.dispose(); this.mech = null; this.g.visible = true; }
    const a = this.a, g = this.g, U = this.U; this.t += dt; const t = this.t; if (!g.visible) return;
    this.fl = Math.max(0, this.fl - dt * 16); this.hit = Math.max(0, this.hit - dt * 7); U.uHit.value = this.hit; U.uGuard.value = a.protect > 0 && !this.dead ? 0.6 + Math.sin(t * 12) * 0.25 : 0; this.flash.visible = this.fl > 0.1; this.flash.material.opacity = this.fl; this.flash.scale.setScalar(0.35 + this.fl * 0.35);
    if (this.dead > 0) { this.dead += dt; this.pose.die(dt); this.shadow.visible = this.feet[0].visible = this.feet[1].visible = false; U.uBase.value = a.y; U.uGone.value = clamp((this.dead - 0.8) / 0.8, 0, 1.2); this.rifle.group.visible = this.dead < 1.1; if (this.dead > 1.8) g.visible = false; return; }
    // 姿を消している間。味方には半透明、敵には近くでだけうっすら見える
    const ck = a.cloak > 0, vis = !ck ? 1 : this.friendly ? 0.45 : this.near < SKILL.cloak.near ? 0.3 : 0.05; U.uVis.value = lerp(U.uVis.value, vis, 9, dt); if (!ck && U.uVis.value > 0.98) U.uVis.value = 1; this.mesh.castShadow = !ck; this.rifle.group.visible = !ck && !(a.ride && a.seat % 3 === 0); this.shadow.visible = this.feet[0].visible = this.feet[1].visible = !ck && !a.ride;
    this.dash = lerp(this.dash, a.sk?.k === 'meteor' && a.sk.phase === 'dash' ? 1 : 0, 14, dt); g.position.set(a.x, a.y, a.z); const car = a.ride, sit = car && a.seat % 3 === 0; if (car) { const d = Math.atan2(Math.sin(a.yaw - car.yaw), Math.cos(a.yaw - car.yaw)); g.quaternion.setFromEuler(EU.set(car.pitch, car.yaw, car.roll, 'YXZ')); if (sit) a.look = clamp(d, -1.1, 1.1); else g.quaternion.multiply(QY.setFromAxisAngle(UP, d)); } else g.rotation.set(-this.dash * 1.05, a.yaw, 0, 'YXZ'); // 車の上では、車と一緒に傾く
    this.pose.update(dt, a, this.hit); this.shadow.material.opacity = a.air ? 0.15 : 0.5;
    if (!ck && !a.ride) for (const s of this.feet) { const p = g.worldToLocal(this.J[s.userData.j].getWorldPosition(tmp)); s.position.set(p.x, 0.023, p.z - 0.055); s.material.opacity = a.air ? 0 : clamp(1.05 - (p.y - 0.09) * 6, 0, 1) * 0.85; }
  }
  // 体の形は同じクラスの全員で共有しているので残し、1人ずつ作ったものだけ片付ける
  dispose() { this.mech?.dispose(); this.face?.dispose(); for (const s of this.feet) s.material.dispose(); this.scene.remove(this.g); this.flash.material.dispose(); this.rifle.group.traverse(o => { if (o.isMesh && !o.userData.keep) o.geometry.dispose(); }); this.shadow.geometry.dispose(); this.shadow.material.dispose(); this.mesh.skeleton.dispose(); this.mesh.material.dispose(); }
}
