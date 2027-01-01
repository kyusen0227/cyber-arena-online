// キャラクター。現行版の models.js を読み込み、関節を動かして走り・構え・撃破を表現する。
import * as THREE from 'three';
import { buildGun } from './weapon.js';
import { softDot } from './textures.js';
import { TEAM, SKILL } from './config.js';

const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E1 = new THREE.Euler();
const MODELS = {}, lerp = (a, b, k, dt) => a + (b - a) * Math.min(1, dt * k), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export async function loadModels(url = '../models.js') {
  if (!window.CA_MODELS) await new Promise((ok, ng) => { const s = document.createElement('script'); s.src = url; s.onload = ok; s.onerror = () => ng(new Error('models.js を読み込めませんでした')); document.head.append(s); });
  for (const c of ['tank', 'assassin', 'support', 'esper']) MODELS[c] = await parse(window.CA_MODELS[c]);
  window.CA_MODELS = null;
}
async function parse(chunks) { // CAM1 形式（現行版の mdlParse と同じ並び）
  const u8 = Uint8Array.from(atob(chunks.join('')), c => c.charCodeAt(0));
  const buf = await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), v = new DataView(buf);
  if (String.fromCharCode(...new Uint8Array(buf, 0, 4)) !== 'CAM1') throw new Error('モデルの形式が違います');
  const flags = v.getUint8(6), jc = v.getUint8(7), pc = v.getUint8(8), gc = v.getUint8(9); let o = 12; const pal = [], joints = [], groups = [];
  const lin = x => Math.pow(x / 255, 2.2);
  for (let i = 0; i < pc; i++, o += 3) pal.push([lin(v.getUint8(o)), lin(v.getUint8(o + 1)), lin(v.getUint8(o + 2))]);
  const f = p => v.getFloat32(p, true);
  for (let i = 0; i < jc; i++, o += 28) joints.push({ parent: v.getInt8(o), pos: [f(o + 4), f(o + 8), f(o + 12)], ref: [f(o + 16), f(o + 20), f(o + 24)] });
  for (let g = 0; g < gc; g++) {
    const joint = v.getUint8(o), kind = v.getUint8(o + 1), vc = v.getUint32(o + 4, true), ic = v.getUint32(o + 8, true), mn = [f(o + 12), f(o + 16), f(o + 20)], sc = [f(o + 24), f(o + 28), f(o + 32)]; o += 36;
    const pos = new Float32Array(vc * 3), col = new Float32Array(vc * 3), nrm = new Float32Array(vc * 3);
    for (let i = 0; i < vc * 3; i++) pos[i] = mn[i % 3] + v.getInt16(o + i * 2, true) * sc[i % 3]; o += vc * 6;
    for (let i = 0; i < vc; i++) col.set(pal[v.getUint8(o + i)], i * 3); o += vc;
    if (flags & 1) { for (let i = 0; i < vc; i++) { let x = v.getInt8(o + i * 2) / 127, y = v.getInt8(o + i * 2 + 1) / 127; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]; const l = Math.hypot(x, y, z) || 1; nrm.set([x / l, y / l, z / l], i * 3); } o += vc * 2; }
    const idx = new Uint16Array(ic); let prev = 0; for (let i = 0; i < ic; i++) { let z = 0, s = 0, b; do { b = v.getUint8(o++); z |= (b & 127) << s; s += 7; } while (b & 128); prev += (z >>> 1) ^ -(z & 1); idx[i] = prev; } o = (o + 3) & ~3;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); if (flags & 1) geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); else geo.computeVertexNormals(); geo.computeBoundingSphere();
    groups.push({ joint, kind, geo });
  }
  return { joints, groups };
}

// 輪郭をチーム色で光らせ、撃破時は下から燃えるように消す
function bodyMaterial(U, glow) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: glow ? 0.4 : 0.46, metalness: glow ? 0 : 0.45, envMapIntensity: 1.1, emissive: glow ? U.uTeam.value : 0x000000, emissiveIntensity: 2.2 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvWp=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;uniform vec3 uTeam;uniform float uHit,uGone,uBase,uRim,uGuard,uVis;float hh(vec3 p){return fract(sin(dot(floor(p*26.),vec3(12.9,78.2,37.7)))*43758.5);}')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfloat dq=hh(vWp)*.6+(vWp.y-uBase)*.35-uGone*1.5+.02;if(uGone>0.&&dq<0.)discard;if(uVis<1.&&fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00584))))>uVis)discard;')
      .replace('#include <opaque_fragment>', `float rm=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.6);outgoingLight+=uTeam*rm*uRim;outgoingLight+=vec3(1.3,1.,.9)*uHit*(.25+rm);outgoingLight+=vec3(.5,.9,1.6)*uGuard*(rm*1.6+.12);
        if(uGone>0.)outgoingLight+=uTeam*4.*smoothstep(.14,0.,dq);\n#include <opaque_fragment>`);
  };
  return m;
}

export class Character {
  constructor(scene, a, friendly) {
    this.a = a; this.scene = scene; const g = this.g = new THREE.Group(), MD = MODELS[a.cls], col = new THREE.Color(TEAM[a.team].color);
    this.U = { uTeam: { value: col }, uHit: { value: 0 }, uGone: { value: 0 }, uBase: { value: 0 }, uRim: { value: friendly ? 0.7 : 1.5 }, uGuard: { value: 0 }, uVis: { value: 1 } }; this.friendly = friendly; this.cast = [];
    const M = this.mats = [bodyMaterial(this.U, false), bodyMaterial(this.U, true)], J = this.J = [];
    for (const j of MD.joints) { const o = new THREE.Group(); o.position.fromArray(j.pos); o.rotation.set(...j.ref); (j.parent < 0 ? g : J[j.parent]).add(o); J.push(o); }
    for (const p of MD.groups) { const o = new THREE.Mesh(p.geo, M[p.kind ? 1 : 0]); o.castShadow = !p.kind; if (!p.kind) this.cast.push(o); o.receiveShadow = true; J[p.joint].add(o); }
    const r = this.rifle = buildGun(a.weapon, TEAM[a.team].color); J[8].add(r.group); r.group.traverse(o => { if (o.isMesh) o.castShadow = !o.material.userData.glow && !o.material.transparent; });
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: Character.dot ||= softDot(), color: new THREE.Color(5, 3.4, 1.8), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); this.flash.scale.setScalar(0.5); this.flash.position.copy(r.muzzle); r.group.add(this.flash);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: Character.dot, color: 0, transparent: true, opacity: 0.5, depthWrite: false })); this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = 0.02; g.add(this.shadow);
    Object.assign(this, { ph: Math.random() * 6, run: 0, t: Math.random() * 9, fl: 0, hit: 0, dead: 0, pitch: 0, fallX: 0, fallZ: 0, hipY: 0.92, lx: a.x, legYaw: 0 }); scene.add(g);
  }
  fire() { this.fl = 1; } hurt() { this.hit = 1; }
  kill(from) { this.dead = 0.0001; const a = this.a, dx = a.x - from.x, dz = a.z - from.z, l = Math.hypot(dx, dz) || 1, sn = Math.sin(a.yaw), cs = Math.cos(a.yaw); this.fallX = (-sn * dx - cs * dz) / l; this.fallZ = (cs * dx - sn * dz) / l; }
  revive() { this.dead = 0; this.U.uVis.value = 1; this.U.uGone.value = 0; this.g.visible = true; }
  palmWorld(out) { return this.J[5].getWorldPosition(out); }
  muzzleWorld(out) { this.rifle.group.updateWorldMatrix(true, false); return this.rifle.group.localToWorld(out.copy(this.rifle.muzzle)); }
  update(dt) {
    const a = this.a, g = this.g, J = this.J, U = this.U; this.t += dt; const t = this.t;
    this.fl = Math.max(0, this.fl - dt * 16); this.hit = Math.max(0, this.hit - dt * 7); U.uHit.value = this.hit; U.uGuard.value = a.protect > 0 ? 0.6 + Math.sin(t * 12) * 0.25 : 0; this.flash.visible = this.fl > 0.1; this.flash.material.opacity = this.fl; this.flash.scale.setScalar(0.35 + this.fl * 0.35);
    if (this.dead > 0) {
      this.dead += dt; const k = Math.min(1, this.dead / 0.45), e = k * k; g.rotation.set(-this.fallX * e * 1.45, a.yaw, -this.fallZ * e * 1.45, 'YXZ'); J[9].rotation.x = lerp(J[9].rotation.x, 0.7, 8, dt); J[10].rotation.x = lerp(J[10].rotation.x, -1, 8, dt); J[3].rotation.x = lerp(J[3].rotation.x, 2.4, 7, dt); J[6].rotation.x = lerp(J[6].rotation.x, 0.3, 7, dt); this.shadow.visible = false;
      U.uBase.value = a.y; U.uGone.value = clamp((this.dead - 0.55) / 0.9, 0, 1.2); this.rifle.group.visible = this.dead < 0.9; if (this.dead > 1.7) g.visible = false; return;
    }
    // 姿を消している間。味方には半透明、敵には近くでだけうっすら見える
    const ck = a.cloak > 0, vis = !ck ? 1 : this.friendly ? 0.45 : this.near < SKILL.cloak.near ? 0.3 : 0.05; U.uVis.value = lerp(U.uVis.value, vis, 9, dt); if (!ck && U.uVis.value > 0.98) U.uVis.value = 1;
    if (this.ck !== ck) { this.ck = ck; for (const o of this.cast) o.castShadow = !ck; }
    this.rifle.group.visible = this.shadow.visible = !ck; g.position.set(a.x, a.y, a.z);
    const sn = Math.sin(a.yaw), cs = Math.cos(a.yaw), f = -sn * a.vx - cs * a.vz, r = cs * a.vx - sn * a.vz, sp = Math.hypot(f, r), sl = a.slide > 0, lo = a.low && !sl, grounded = !a.air;
    this.run = lerp(this.run, grounded && !sl ? Math.min(1.15, sp / 6.5) : 0, 10, dt); const q = this.run, back = f < -0.5 ? -1 : 1; this.ph += dt * (3 + sp * 1.25) * back; const w = Math.sin(this.ph), lag = Math.sin(this.ph - 0.6 * back), br = Math.sin(t * 2.1);
    // 横移動のときは腰から下だけ進行方向へひねる
    const want = sp > 1 ? clamp(Math.atan2(-r * back, Math.abs(f) + 0.3), -0.95, 0.95) : 0; this.legYaw = lerp(this.legYaw, want, 9, dt); g.rotation.set(0, a.yaw, 0, 'YXZ');
    const hip = J[0], tor = J[1], hd = J[2]; this.hipY = lerp(this.hipY, sl ? 0.42 : lo ? 0.66 : 0.92, 14, dt); hip.position.y = this.hipY + (Math.abs(Math.cos(this.ph)) * 0.055 - 0.025) * q + br * 0.006; hip.rotation.set(0, this.legYaw - w * 0.06 * q, w * 0.05 * q + clamp(-r * 0.012, -0.1, 0.1));
    this.pitch = lerp(this.pitch, a.pitch, 18, dt); const lean = sl ? 0.4 : lo ? 0.22 : a.air ? -0.08 : -0.15 * q * (a.sprinting ? 1.6 : 1);
    tor.rotation.set(lerp(tor.rotation.x, lean + this.pitch * 0.35, 12, dt), -this.legYaw + w * 0.07 * q, -w * 0.05 * q); hd.rotation.set(-lean * 0.7 + this.pitch * 0.4, -w * 0.05 * q, 0);
    const leg = (hj, kn, an, s) => { const ww = w * s, ll = lag * s; let h, k; if (sl) { h = s > 0 ? 1.2 : -0.4; k = s > 0 ? -0.1 : -1.4; } else if (a.air) { h = s > 0 ? 0.8 : 0.2; k = s > 0 ? -1.2 : -0.55; } else if (lo) { h = 1.0 + ww * 0.25 * q; k = -1.55; } else { h = ww * 0.85 * q; k = -Math.max(0, -ll) * 1.15 * q - 0.06; } const v = grounded && !sl && !lo ? 40 : 13; J[hj].rotation.x = lerp(J[hj].rotation.x, h, v, dt); J[kn].rotation.x = lerp(J[kn].rotation.x, k, v, dt); J[an].rotation.x = clamp(-(J[hj].rotation.x + J[kn].rotation.x) * 0.55, -0.5, 0.55); }; leg(9, 10, 11, 1); leg(12, 13, 14, -1);
    const rl = a.reload > 0 ? 1 : 0, up = this.pitch * 0.55 - lean * 0.8 + this.fl * 0.05, o2 = Math.sin(this.ph * 2) * 0.03 * q; this.rl = lerp(this.rl || 0, rl, 9, dt); const R = this.rl, sw = a.sprinting ? 1 : 0; this.sw = lerp(this.sw || 0, sw, 8, dt); const S = this.sw * 0.45;
    J[6].rotation.set(1.4 + up + o2 - S - R * 0.25, 0, -0.08); J[7].rotation.x = 0.15 + S * 0.9; J[3].rotation.set(1.2 + up + o2 - S - R * (0.5 + Math.sin(t * 9) * 0.2), 0, 0.6 - S * 0.3); J[4].rotation.x = 0.6 + S * 0.9 + R * 0.5;
    const dash = a.sk?.k === 'meteor' && a.sk.phase === 'dash' ? 1 : 0; this.dash = lerp(this.dash || 0, dash, 14, dt); g.rotation.x = -this.dash * 1.05;
    this.palm = lerp(this.palm || 0, a.sk?.k === 'beam' ? 1 : 0, 12, dt); if (this.palm > 0.01) { J[3].rotation.x += (1.5 + this.pitch - J[3].rotation.x) * this.palm; J[3].rotation.z *= 1 - this.palm; J[4].rotation.x *= 1 - this.palm; }
    // 銃口は狙っている向きに合わせる（走行中とリロード中は少し下げる）
    const G = this.rifle.group; J[8].updateWorldMatrix(true, false); J[8].getWorldQuaternion(Q1).invert(); E1.set(this.pitch - this.sw * 0.45 - R * 0.5 + this.fl * 0.05, a.yaw + this.sw * 0.5 + R * 0.35, 0, 'YXZ'); G.quaternion.copy(Q1.multiply(Q2.setFromEuler(E1)));
    this.shadow.material.opacity = a.air ? 0.15 : 0.5;
  }
  // 銃と影と材質は1人ずつ作るので片付ける。体の形は全員で共有しているので残す
  dispose() { this.scene.remove(this.g); this.g.traverse(o => { if (o.isSprite) o.material.dispose(); }); this.rifle.group.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); this.shadow.geometry.dispose(); this.shadow.material.dispose(); for (const m of this.mats) m.dispose(); }
}
