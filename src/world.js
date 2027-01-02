// ステージの見た目。当たり判定は map-data.js の箱が正で、ここは飾りだけを足す。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as T from './textures.js';
import { bakeAO, aoTexture, useAO, withAO } from './ao.js';
import { furnish } from './props.js';
const { rnd, SIGNS } = T;

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

const ONE = [1, 1, 1];
// 同じ材質の形をまとめて1回で描くための入れ物
export class Bag {
  constructor() { this.m = new Map(); }
  // scale を渡すと、世界座標からUVを作る（どの大きさの箱でも模様の密度がそろう）
  // tint を渡すと、場所と向きから頂点の色を決める(苔、木の陰など)。[r,g,b] を返す
  // along='x' などを渡すと、模様の縦をその向きにそろえる（梁の木目）
  add(name, geo, x = 0, y = 0, z = 0, { ry = 0, rx = 0, rz = 0, uv = 0, color, edge = 0, tint, along } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone(); const N = edge && g.attributes.normal.array.slice(), own = g.attributes.color; // own = 形がもともと持っている色
    // edge = 面取りした角を明るくして、使い込んだ縁に見せる
    g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    const p = g.attributes.position, n = g.attributes.normal;
    if (uv) {
      const a = new Float32Array(p.count * 2);
      let ax = 0, ay = 0, az = 0; const F = this.face; // face=true なら、三角形ごとに投影の向きをそろえる。丸い形でも模様が引き伸ばされない
      for (let i = 0; i < p.count; i++) {
        if (!F || i % 3 === 0) { ax = Math.abs(F ? n.getX(i) + n.getX(i + 1) + n.getX(i + 2) : n.getX(i)); ay = Math.abs(F ? n.getY(i) + n.getY(i + 1) + n.getY(i + 2) : n.getY(i)); az = Math.abs(F ? n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2) : n.getZ(i)); }
        a[i * 2] = (ay > ax && ay > az ? p.getX(i) : ax > az ? p.getZ(i) : p.getX(i)) / uv;
        a[i * 2 + 1] = (ay > ax && ay > az ? p.getZ(i) : p.getY(i)) / uv;
        if (along === 'x' && ax <= Math.max(ay, az) || along === 'z' && az <= Math.max(ax, ay)) { a[i * 2] = (ay > ax && ay > az ? (along === 'x' ? p.getZ(i) : p.getX(i)) : p.getY(i)) / uv; a[i * 2 + 1] = (along === 'x' ? p.getX(i) : p.getZ(i)) / uv; }
      }
      g.setAttribute('uv', new THREE.BufferAttribute(a, 2));
    }
    const c = new THREE.Color(color ?? 0xffffff), ca = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const a = N ? Math.abs(N[i * 3]) : 0, k = a > 0.15 && a < 0.97 ? 1 + edge : 1; const q = tint ? tint(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)) : ONE; ca[i * 3] = c.r * k * q[0]; ca[i * 3 + 1] = c.g * k * q[1]; ca[i * 3 + 2] = c.b * k * q[2]; if (own) { ca[i * 3] *= own.getX(i); ca[i * 3 + 1] *= own.getY(i); ca[i * 3 + 2] *= own.getZ(i); } }
    g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
    if (!this.m.has(name)) this.m.set(name, []);
    this.m.get(name).push(g);
  }
  build(mats, group) {
    for (const [name, list] of this.m) {
      const mesh = new THREE.Mesh(mergeGeometries(list), mats[name]);
      mesh.name = name; mesh.matrixAutoUpdate = false;
      const solid = !mats[name].userData.glow;
      mesh.castShadow = solid && !mats[name].userData.noCast; mesh.receiveShadow = solid;
      group.add(mesh);
    }
  }
}

const SUN = V(-0.42, 0.62, 0.34).normalize();
const FOG = new THREE.Color(0x2a2540);

function skyMesh() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: 0 } },
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}', // いちばん奥に置く
    fragmentShader: `varying vec3 d;uniform float t;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.;a*=.5;}return s;}
      void main(){vec3 q=normalize(d);float y=max(q.y,0.);
        vec3 c=mix(vec3(.62,.25,.24),vec3(.20,.13,.30),smoothstep(0.,.22,y));c=mix(c,vec3(.035,.055,.15),smoothstep(.16,.75,y));
        float west=pow(max(dot(normalize(vec3(q.x,0.,q.z)),normalize(vec3(-.42,0.,.34))),0.),3.);c+=vec3(.75,.30,.10)*west*exp(-y*7.)*.9;
        vec2 uv=q.xz/(y+.16)*1.1;float cl=fb(uv+t*.012);cl=smoothstep(.42,.86,cl);
        vec3 lit=mix(vec3(.10,.09,.20),vec3(.85,.38,.32),exp(-y*3.2)*(.45+.55*west));c=mix(c,lit,cl*.8*smoothstep(.02,.18,y));
        float st=step(.9975,h(floor(q.xz/(y+.3)*170.)))*smoothstep(.35,.8,y)*(1.-cl);c+=st*.7;
        gl_FragColor=vec4(c,1.);}` }));
  m.frustumCulled = false; m.renderOrder = 10; return m; // 最後に描き、手前に何かある所は塗らない
}

// 水たまりの形を画像に焼く。下の puddle() と同じ式で、1ます=約25cm
function puddleMap(w, d) {
  const nx = 256, ny = Math.round(nx * d / w), o = new Uint8Array(nx * ny), fr = v => v - Math.floor(v);
  const h = (x, y) => { x = fr(x * 0.1031); y = fr(y * 0.103); const k = x * (y + 33.33) + y * (x + 33.33); return fr((x + k + y + k) * (x + k)); };
  const n = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, e = y - j; f = f * f * (3 - 2 * f); e = e * e * (3 - 2 * e); return (h(i, j) * (1 - f) + h(i + 1, j) * f) * (1 - e) + (h(i, j + 1) * (1 - f) + h(i + 1, j + 1) * f) * e; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = ((i + 0.5) / nx - 0.5) * w, y = ((j + 0.5) / ny - 0.5) * d; o[j * nx + i] = Math.max(0, Math.min(255, (n(x * 0.16, y * 0.16) * 0.55 + n(x * 0.42 + 9, y * 0.42 + 9) * 0.3 + n(x * 1.3 + 3, y * 1.3 + 3) * 0.15 - 0.4) * 1020)); }
  const t = new THREE.DataTexture(o, nx, ny, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
// 濡れた地面。水たまりの部分だけ、上下反転して描いた景色を映す。lite=軽い画質用。凹凸と映り込みを省き、水たまりは焼いた画像を読む
function floorMaterial(refl, lite) {
  const m = new THREE.MeshStandardMaterial({ ...(lite ? { map: lite.map, roughnessMap: lite.roughnessMap } : T.paving()), roughness: 1, metalness: 0, envMapIntensity: 0.7 });
  m.normalScale.set(0.8, 0.8); if (lite) m.defines.LITE = '';
  const U = lite ? { ...lite.userData.U, tPud: { value: puddleMap(lite.w, lite.d) }, uPud: { value: new THREE.Vector2(1 / lite.w, 1 / lite.d) } } : { tRefl: { value: refl.target.texture }, mRefl: { value: refl.matrix }, uOn: { value: 0 }, uT: { value: 0 }, uRain: { value: 0 } };
  m.userData.U = U;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 mRefl;varying vec4 vRefl;varying vec3 vW;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;vRefl=mRefl*vec4(vW,1.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tRefl;uniform float uOn,uT,uRain;varying vec4 vRefl;varying vec3 vW;
      float fh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
      float fn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(fh(i),fh(i+vec2(1,0)),f.x),mix(fh(i+vec2(0,1)),fh(i+vec2(1,1)),f.x),f.y);}
      #ifdef LITE
      uniform sampler2D tPud;uniform vec2 uPud;float puddle(vec2 p){return smoothstep(.28,.8,texture2D(tPud,p*uPud+.5).r);}
      #else
      float puddle(vec2 p){float v=fn(p*.16)*.55+fn(p*.42+9.)*.3+fn(p*1.3+3.)*.15;return smoothstep(.47,.60,v);}
      #endif
      vec2 ripple(vec2 p){vec2 r=vec2(0.);for(int k=0;k<2;k++){vec2 q=p*(1.1+float(k)*.7)+float(k)*17.;vec2 i=floor(q);float o=fh(i+float(k)*3.);float ph=fract(uT*.55+o);vec2 c=vec2(fh(i+5.),fh(i+11.))*.5+.25;vec2 v=fract(q)-c;float l=length(v);r+=v/max(l,.001)*sin((l-ph*.45)*58.)*smoothstep(.07,.0,abs(l-ph*.45))*(1.-ph);}return r;}
      float gPud;vec2 gRip;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\ngPud=puddle(vW.xz);gRip=uRain>.5?ripple(vW.xz):vec2(0.);roughnessFactor=mix(roughnessFactor*.72,.07,gPud);diffuseColor.rgb*=mix(.85,.42,gPud);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec3 flatN=normalize((viewMatrix*vec4(gRip.x*.16,1.,gRip.y*.16,0.)).xyz);normal=normalize(mix(normal,flatN,gPud));')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular=min(reflectedLight.directSpecular,vec3(.9));') // 街灯の照り返しが白く飛ばないようにする
      .replace('#include <opaque_fragment>', `
      #ifndef LITE
      if(uOn>.5){vec3 wn=inverseTransformDirection(normal,viewMatrix);vec2 uv=vRefl.xy/vRefl.w+wn.xz*mix(.045,.05,gPud);
        float b=mix(.011,.0012,gPud);vec3 r=vec3(0.);for(int i=-2;i<=2;i++)r+=texture2D(tRefl,clamp(uv+vec2(float(i)*.35,float(i))*b,.002,.998)).rgb;r/=5.;
        float f=.03+.97*pow(1.-clamp(dot(normalize(cameraPosition-vW),vec3(0,1,0)),0.,1.),4.);
        outgoingLight+=min(r,vec3(6.))*mix(.10+f*.35,.16+f*.75,gPud);}
      #endif
      #include <opaque_fragment>`);
  };
  return m;
}

// 高さ y の水平面に映る鏡像を描く
export class Reflection {
  constructor(y = 0) {
    this.y = y * 2;
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.matrix = new THREE.Matrix4(); this.cam = new THREE.PerspectiveCamera(); this.on = false;
  }
  size(w, h) { this.target.setSize(Math.max(4, w >> 1), Math.max(4, h >> 1)); }
  render(r, scene, cam, hide) {
    const c = this.cam, p = cam.getWorldPosition(V()), f = cam.getWorldDirection(V()), u = V(0, 1, 0).applyQuaternion(cam.quaternion);
    c.position.set(p.x, this.y - p.y, p.z); c.up.set(u.x, -u.y, u.z); c.lookAt(p.x + f.x, this.y - p.y - f.y, p.z + f.z);
    c.projectionMatrix.copy(cam.projectionMatrix); c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert();
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const vis = hide.map(o => o.visible), au = r.shadowMap.autoUpdate; hide.forEach(o => o.visible = false); r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.target); r.clear(); r.render(scene, c); r.setRenderTarget(null);
    r.shadowMap.autoUpdate = au; hide.forEach((o, i) => o.visible = vis[i]);
  }
}

const SURFACE = ['concrete', 'panel', 'corr', 'floor', 'f0', 'f1', 'f2', 'stone', 'ishi', 'ishidatami', 'wood', 'gravel'], METAL = new Set(['core', 'rail', 'crate', 'crateS', 'car', 'vending', 'container', 'containerZ', 'tower', 'cover', 'hwall', 'sill', 'roof', 'lowwall', 'desk', 'ac', 'bridge', 'tank', 'solar', 'boat', 'pad']);
// 軽い画質で、計算の軽い材質に替えるもの。つやの強い金属や塗装は元のまま
const MATTE = ['concrete', 'panel', 'corr', 'dark', 'plant', 'cloth', 'f0', 'f1', 'f2', 'stone', 'ishi', 'ishidatami', 'wood', 'gravel', 'tile', 'lac', 'leaf', 'prop'], bumpOf = k => k === 'corr' || k === 'panel' ? 0.2 : k === 'wood' ? 0.5 : 1;
function matte(k, m) {
  const l = new THREE.MeshLambertMaterial({ color: m.color.clone().multiplyScalar(1 - m.metalness * 0.3), map: m.map, normalMap: k === 'corr' || k === 'tile' ? m.normalMap : null, alphaTest: m.alphaTest, emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity, vertexColors: true, side: m.side });
  l.onBeforeCompile = s => { m.userData.hook?.(s); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse+=irradiance*.028;'); }; // 省いたつやの分を、まわりの明るさから少し足す
  withAO(l, SURFACE.includes(k), bumpOf(k)); const hook = m.userData.hook, key = l.customProgramCacheKey; if (hook) l.customProgramCacheKey = () => key() + hook.toString(); return l;
}
export class World {
  // look = 画面の仕上げ（露出、光のにじみ、にじみ始める明るさ、手元の銃に当てる光）
  constructor(renderer, scene, map) {
    this.scene = scene; this.group = new THREE.Group(); this.bounds = map.bounds; this.anim = []; this.bag = new Bag(); this.boxes = 0; this.list = map.solids; this.ao = aoTexture(bakeAO(map.solids, map.bounds));
    this.build(renderer, map.solids); for (const k in this.mats) { const m = this.mats[k]; if (m.isMeshStandardMaterial && !m.transparent) withAO(m, SURFACE.includes(k), bumpOf(k)); }
  }
  // 表示を切り替える。明かりも空も group に入れてあるので、外せば元のステージに影響しない
  enter() { const s = this.scene; useAO(this.ao, this.look.grime); s.add(this.group); s.fog = this.fog; s.environment = this.envMap; s.environmentIntensity = this.look.env; }
  // 弾の当たった所の材質。火花か粉じんかを決める
  kindAt(p) { const b = this.list.find(b => !b.air && p.x > b.x0 - 0.04 && p.x < b.x1 + 0.04 && p.y > b.y0 - 0.04 && p.y < b.y1 + 0.04 && p.z > b.z0 - 0.04 && p.z < b.z1 + 0.04); return b && METAL.has(b.k) || !b && this.look.steel ? 'metal' : 'stone'; }
  leave() { this.scene.remove(this.group); }
  drop() { this.leave(); const mats = new Set([...Object.values(this.mats), ...Object.values(this.low || {})]); this.group.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material) mats.add(o.material); }); for (const m of mats) { for (const k in m) if (m[k]?.isTexture) m[k].dispose(); m.userData.U?.tPud?.value.dispose(); m.dispose(); } this.ao.t.dispose(); this.envRT.dispose(); this.sun.dispose(); this.refl.target?.dispose(); }
  // 軽い画質の間だけ、材質を軽いものに替える
  simple(on) {
    if (!!this.lite === on) return; this.lite = on; const M = this.mats, L = this.low ||= Object.fromEntries(MATTE.filter(k => M[k]).map(k => [k, matte(k, M[k])])), swap = new Map(); if (on && M.floor?.userData.U && !L.floor) L.floor = this.liteFloor();
    for (const k in L) swap.set(on ? M[k] : L[k], on ? L[k] : M[k]); this.group.traverse(o => { if (o.isMesh && swap.has(o.material)) o.material = swap.get(o.material); });
  }
  liteFloor() { const m = this.mats.floor, w = this.bounds.x * 2 + 8, d = this.bounds.z * 2 + 8; return withAO(floorMaterial(this.refl, { map: m.map, roughnessMap: m.roughnessMap, userData: m.userData, w, d }), true, 1); }
  setEnv(renderer, s) { const pm = new THREE.PMREMGenerator(renderer); this.envRT = pm.fromScene(s, 0.02, 0.1, 300); this.envMap = this.envRT.texture; pm.dispose(); s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); }
  build(renderer, solids) {
    const BOUNDS = this.bounds, bag = this.bag; this.look = { env: 1.25, exposure: 1.05, bloom: 0.42, threshold: 1, vig: 0.62, sun: 0xffc09a, sunK: 2.2, sky: 0xa8b4ff, ground: 0x5a4a58, skyK: 1.3, menu: [13, 11.6, 22], grime: 0x6a5648, air: [0.62, 0.55, 0.7] };
    this.fog = new THREE.FogExp2(FOG, 0.0085); this.sky = skyMesh(); this.group.add(this.sky); this.refl = new Reflection();
    this.materials(); this.env(renderer); this.lights();
    this.solids(solids); this.street(); this.city(); this.props();
    bag.build(this.mats, this.group);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(BOUNDS.x * 2 + 8, BOUNDS.z * 2 + 8), this.mats.floor);
    this.floor.rotation.x = -Math.PI / 2; this.floor.receiveShadow = true;
    const uv = this.floor.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (BOUNDS.x * 2 + 8) / 4, uv.getY(i) * (BOUNDS.z * 2 + 8) / 4);
    this.group.add(this.floor);
    this.rain(); this.setRain(false); this.hologram(); this.steam();
  }
  materials() {
    const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
    const glow = (c, k) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), vertexColors: true }); m.userData.glow = true; return m; };
    const sign = new THREE.MeshBasicMaterial({ map: T.signAtlas(), color: new THREE.Color(1.5, 1.5, 1.5), vertexColors: true }); sign.userData.glow = true;
    const fac = i => std({ ...T.facade(i), emissive: 0xffffff, emissiveIntensity: 1.25, envMapIntensity: 0.6 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x9fc8e0, roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.2, vertexColors: true, envMapIntensity: 1.6, depthWrite: false }); glass.userData.noCast = true;
    this.mats = {
      concrete: std({ ...T.concrete(), envMapIntensity: 0.7 }), panel: std({ ...T.panel(), metalness: 0.35, envMapIntensity: 0.9 }),
      corr: std({ ...T.corrugated(), metalness: 0.3, envMapIntensity: 0.8 }), metal: std({ color: 0x5b616e, roughness: 0.38, metalness: 0.85 }),
      dark: std({ color: 0x14161d, roughness: 0.55, metalness: 0.3 }), paint: std({ roughness: 0.22, metalness: 0.45, envMapIntensity: 1.3 }),
      prop: std({ roughness: 0.55, metalness: 0.05 }), plant: std({ roughness: 0.8, side: THREE.DoubleSide }), cloth: std({ roughness: 0.9, side: THREE.DoubleSide }),
      f0: fac(0), f1: fac(1), f2: fac(2), glass, sign, neon: glow(0xffffff, 2.6), lamp: glow(0xffffff, 1.5), floor: floorMaterial(this.refl),
    };
  }
  env(renderer) { // 反射に使う、ネオン街の簡易な全周景色
    const s = new THREE.Scene(); s.add(skyMesh());
    const p = (c, k, w, h, x, y, z) => { const m = new THREE.Mesh(box(w, h, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) })); m.position.set(x, y, z); m.lookAt(0, y, 0); s.add(m); };
    for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283; p(0x0d0f1a, 1, 20, rnd(12, 34), Math.sin(a) * 62, 4, Math.cos(a) * 62); }
    for (const [c, a, y, w, h] of [[0x49dcff, 0.4, 9, 10, 4], [0xff4f7a, 1.5, 12, 4, 13], [0xffb35a, 2.4, 5, 15, 3], [0x8a5cff, 3.3, 14, 9, 7], [0x4affc0, 4.2, 7, 4, 9], [0xff7a4a, 5.1, 9, 13, 4], [0x59a8ff, 5.9, 16, 5, 10]]) p(c, 7, w, h, Math.sin(a) * 55, y, Math.cos(a) * 55);
    const g = new THREE.Mesh(new THREE.CircleGeometry(80, 24), new THREE.MeshBasicMaterial({ color: 0x0c0d16 })); g.rotation.x = -Math.PI / 2; g.position.y = -4; s.add(g);
    this.setEnv(renderer, s);
  }
  lights() {
    const sun = this.sun = new THREE.DirectionalLight(0xffb48c, 2.1); sun.position.copy(SUN).multiplyScalar(70);
    Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 5, far: 140 });
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.intensity = 0.85;
    this.group.add(sun, sun.target, new THREE.HemisphereLight(0xa9b0ff, 0x6a4f62, 2.3));
    for (const [c, k, d, x, y, z] of [[0x4fdcff, 46, 20, 0, 4.9, 0], [0xff6a4a, 20, 20, -21.5, 2.3, 9], [0x4fd0ff, 20, 20, 21.5, 2.3, -9], [0xff5ab0, 34, 24, 19, 5.5, 26], [0xffb05a, 34, 24, -19, 5.5, -26]]) {
      const l = new THREE.PointLight(c, k, d, 1.8); l.position.set(x, y, z); this.group.add(l);
    }
  }
  sign(id, h, x, y, z, ry, { back = true, frame = 0x20232c } = {}) {
    const s = SIGNS[id], w = h * s.a, g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? s.u1 : s.u0, uv.getY(i) ? s.v1 : s.v0);
    const o = 0.09, sx = Math.sin(ry), cz = Math.cos(ry);
    this.bag.add('sign', g, x + sx * o, y, z + cz * o, { ry }); if (back) this.bag.add('sign', g, x - sx * o, y, z - cz * o, { ry: ry + Math.PI });
    this.bag.add('dark', box(w + 0.14, h + 0.14, 0.16), x, y, z, { ry, color: frame });
  }
  strip(w, h, d, x, y, z, c, ry = 0) { this.bag.add('neon', box(w, h, d), x, y, z, { color: c, ry }); }

  solids(solids) {
    const B = this.bag, CY = 0x2fd0ff, OR = 0xff5a34, colors = [0x2f6f8f, 0xa8452c, 0xb98a2e, 0x3e5a4a];
    for (const b of solids) {
      const { k, w, h, d, x, y, z } = b, side = z > 0 ? CY : OR;
      if (k === 'bound') continue;
      if (k === 'plinth' || k === 'stair') {
        B.add('concrete', box(w, h, d), x, y, z, { uv: 4, color: k === 'stair' ? 0xd4d6de : 0xc4c8d4 });
        if (k === 'stair') B.add('lamp', box(w - 0.1, 0.035, 0.03), x, b.y1 - 0.06, z + Math.sign(z) * (d / 2 + 0.012), { color: side });
      } else if (k === 'slab') {
        B.add('concrete', box(w, h, d), x, y, z, { uv: 4, color: 0xd8dae2 });
        const t = 0.07; // 床の縁に金属の見切りと細い光
        for (const s of [-1, 1]) { B.add('metal', box(w + 0.1, 0.16, t), x, b.y1 - 0.06, z + s * (d / 2 + 0.02)); B.add('metal', box(t, 0.16, d + 0.1), x + s * (w / 2 + 0.02), b.y1 - 0.06, z); }
        const c = Math.abs(x) < 1 ? 0xbfe9ff : x < 0 ? 0xff8a4a : 0x4ad8ff;
        if (d > w) this.strip(0.05, 0.05, d - 0.4, x - Math.sign(x) * (w / 2 + 0.05), b.y0 + 0.07, z, c); else for (const s of [-1, 1]) this.strip(w - 0.4, 0.05, 0.05, x, b.y0 + 0.07, z + s * (d / 2 + 0.05), c);
      } else if (k === 'post') {
        B.add('concrete', box(w, h, d), x, y, z, { uv: 4, color: 0xa4a8b4 }); B.add('metal', box(w + 0.12, 0.35, d + 0.12), x, 0.175, z); B.add('dark', box(w + 0.1, 0.18, d + 0.1), x, 2.4, z);
      } else if (k === 'rail') {
        const L = Math.max(w, d), ry = d > w ? Math.PI / 2 : 0, n = Math.round(L / 1.6);
        B.add('glass', box(L, 0.78, 0.03), x, y + 0.02, z, { ry }); B.add('metal', new THREE.CylinderGeometry(0.045, 0.045, L, 10), x, b.y1 - 0.04, z, ry ? { rx: Math.PI / 2 } : { rz: Math.PI / 2 });
        for (let i = 0; i <= n; i++) { const o = (i / n - 0.5) * (L - 0.08); B.add('metal', box(0.06, 0.98, 0.1), x + (ry ? 0 : o), b.y0 + 0.49, z + (ry ? o : 0), { ry }); }
      } else if (k === 'core') {
        B.add('panel', new RoundedBoxGeometry(w, h, d, 2, 0.12), x, y, z, { uv: 2, color: 0x4a5160 }); B.add('metal', box(w + 0.1, 0.12, d + 0.1), x, b.y0 + 0.06, z); B.add('metal', new THREE.CylinderGeometry(0.72, 0.8, 0.1, 32), x, b.y1 + 0.04, z);
        B.add('neon', new THREE.TorusGeometry(0.66, 0.025, 8, 48), x, b.y1 + 0.1, z, { rx: Math.PI / 2, color: 0x4fdcff });
      } else if (k === 'crate' || k === 'crateS') {
        const c = k === 'crate' ? 0x59636f : 0x7d6a48; B.add('panel', new RoundedBoxGeometry(w - 0.06, h - 0.02, d - 0.06, 2, 0.06), x, y, z, { uv: k === 'crate' ? 2.2 : 1.2, color: c });
        for (const a of [-1, 1]) for (const e of [-1, 1]) B.add('metal', box(0.12, h, 0.12), x + a * (w / 2 - 0.05), y, z + e * (d / 2 - 0.05)); for (const a of [-1, 1]) for (const e of [b.y0 + 0.07, b.y1 - 0.07]) { B.add('metal', box(w, 0.12, 0.1), x, e, z + a * (d / 2 - 0.045)); B.add('metal', box(0.1, 0.12, d), x + a * (w / 2 - 0.045), e, z); }
        if (k === 'crate') for (const a of [-1, 1]) this.strip(0.5, 0.06, 0.02, x, y + 0.3, z + a * (d / 2 + 0.005), 0xffc24a);
      } else if (k === 'container' || k === 'containerZ') {
        const L = Math.max(w, d), D = Math.min(w, d), ry = d > w ? Math.PI / 2 : 0, c = colors[this.boxes++ % 4], at = (a, yy, q, geo, m, o = {}) => B.add(m, geo, x + (ry ? q : a), yy, z + (ry ? a : q), { ry, ...o });
        B.add('corr', box(w - 0.12, h - 0.16, d - 0.12), x, y, z, { uv: 2, color: c });
        for (const s of [-1, 1]) for (const e of [-1, 1]) at(s * (L / 2 - 0.07), y, e * (D / 2 - 0.07), box(0.15, h, 0.15), 'paint', { color: c });
        for (const e of [-1, 1]) for (const yy of [b.y0 + 0.08, b.y1 - 0.08]) { at(0, yy, e * (D / 2 - 0.05), box(L, 0.16, 0.11), 'paint', { color: c }); at(e * (L / 2 - 0.05), yy, 0, box(0.11, 0.16, D), 'paint', { color: c }); }
        for (const q of [-0.7, -0.3, 0.3, 0.7]) at(L / 2 + 0.02, y, q, new THREE.CylinderGeometry(0.025, 0.025, h - 0.3, 6), 'metal');
      } else if (k === 'barrier') {
        const s = new THREE.Shape(); s.moveTo(-0.3, 0); s.lineTo(0.3, 0); s.lineTo(0.3, 0.25); s.lineTo(0.14, 0.5); s.lineTo(0.1, 1.1); s.lineTo(-0.1, 1.1); s.lineTo(-0.14, 0.5); s.lineTo(-0.3, 0.25); s.closePath();
        for (const o of [-1, 1]) B.add('concrete', new THREE.ExtrudeGeometry(s, { depth: w / 2 - 0.04, bevelEnabled: false }), x + (o < 0 ? -w / 2 : 0.04), b.y0, z, { ry: Math.PI / 2, uv: 4, color: 0xe2e2e6 });
        for (let i = 0; i < 6; i++) B.add('lamp', box(0.34, 0.07, 0.23), x - w / 2 + 0.45 + i * (w - 0.9) / 5, b.y0 + 1, z, { color: i % 2 ? 0x5a5a5a : 0xff7a2a });
      } else if (k === 'vending') this.vending(b); else if (k === 'car') this.car(b); else if (k === 'planter') this.planter(b); else if (k === 'kiosk') this.kiosk(b);
      else if (k === 'wall') {
        B.add('panel', box(w, h, d), x, y, z, { uv: 2, color: 0x6a7386 }); B.add('metal', box(w + 0.12, 0.14, d + 0.12), x, b.y1 - 0.02, z); B.add('dark', box(w + 0.1, 0.25, d + 0.1), x, 0.125, z);
        if (w > d) { for (const s of [-1, 1]) this.strip(w - 0.5, 0.06, 0.03, x, 2.45, z + s * (d / 2 + 0.01), side); this.sign(z > 0 ? 'h0' : 'h8', 1.15, x, 1.45, z - Math.sign(z) * (d / 2 + 0.06), z > 0 ? Math.PI : 0, { back: false }); } else for (const s of [-1, 1]) this.strip(0.03, 0.06, d - 0.5, x + s * (w / 2 + 0.01), 2.45, z, side);
      }
    }
  }
  vending({ x, z, w, h, d }) {
    const B = this.bag, f = Math.sign(z); // 中央から見える面と裏の両方に売り場を向ける
    for (const [i, c] of [[-1, 0xd23a3a], [1, 0xe8eaf0]]) {
      const px = x + i * w / 4; B.add('paint', new RoundedBoxGeometry(w / 2 - 0.04, h, d, 2, 0.05), px, h / 2, z, { color: c });
      for (const s of [f, -f]) {
        const q = z + s * (d / 2 + 0.005); B.add('lamp', box(1.02, 1.05, 0.02), px, 1.35, q, { color: 0xd9ecff });
        for (let r = 0; r < 3; r++) for (let n = 0; n < 6; n++) B.add('paint', new THREE.CylinderGeometry(0.055, 0.055, 0.2, 10), px - 0.4 + n * 0.16, 1.02 + r * 0.33, q + s * 0.05, { color: [0xff5340, 0x2a8cff, 0x2fb56a, 0xffc53a, 0xf2f2f2, 0x7a3b22][(n + r * 2 + (i > 0 ? 3 : 0)) % 6] });
        B.add('dark', box(0.9, 0.3, 0.03), px, 0.38, q); B.add('glass', box(1.04, 1.07, 0.02), px, 1.35, q + s * 0.14); B.add('neon', box(1.02, 0.04, 0.03), px, 1.96, q, { color: i < 0 ? 0xffb0a0 : 0x8fdcff });
      }
    }
  }
  car({ x, z }) {
    const B = this.bag, c = z > 0 ? 0x1f6f9a : 0xb0402a, s = new THREE.Shape();
    [[-2.25, 0.32], [-2.28, 0.72], [-2.0, 0.86], [-1.1, 0.92], [-0.45, 1.32], [0.75, 1.35], [1.5, 0.98], [2.15, 0.9], [2.28, 0.62], [2.24, 0.32]].forEach(([a, b], i) => i ? s.lineTo(a, b) : s.moveTo(a, b));
    B.add('paint', new THREE.ExtrudeGeometry(s, { depth: 1.72, bevelSize: 0.08, bevelThickness: 0.1, bevelSegments: 3 }), x, 0, z - 0.86, { color: c });
    const g = new THREE.Shape(); [[-1.0, 0.95], [-0.42, 1.27], [0.72, 1.3], [1.32, 1.0]].forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b));
    B.add('dark', new THREE.ExtrudeGeometry(g, { depth: 1.95, bevelEnabled: false }), x, 0, z - 0.975, { color: 0x0a0d14 });
    for (const a of [-1.42, 1.42]) for (const e of [-1, 1]) { B.add('dark', new THREE.CylinderGeometry(0.37, 0.37, 0.24, 24), x + a, 0.37, z + e * 0.86, { rx: Math.PI / 2 }); B.add('metal', new THREE.CylinderGeometry(0.22, 0.22, 0.26, 10), x + a, 0.37, z + e * 0.86, { rx: Math.PI / 2 }); B.add('neon', new THREE.TorusGeometry(0.25, 0.012, 6, 28), x + a, 0.37, z + e * 0.995, { color: 0xffffff }); }
    this.strip(0.03, 0.05, 1.5, x - 2.34, 0.7, z, 0xdff4ff); this.strip(0.03, 0.06, 1.6, x + 2.35, 0.74, z, 0xff2a2a); for (const e of [-1, 1]) this.strip(2.0, 0.03, 0.03, x, 0.24, z + e * 0.9, 0x8a6aff);
  }
  planter({ x, z, w, h, d }) {
    const B = this.bag; for (const s of [-1, 1]) { B.add('concrete', box(w, h, 0.25), x, h / 2, z + s * (d / 2 - 0.125), { uv: 4, color: 0xb8bcc8 }); B.add('concrete', box(0.25, h, d - 0.5), x + s * (w / 2 - 0.125), h / 2, z, { uv: 4, color: 0xb8bcc8 }); }
    B.add('dark', box(w - 0.5, 0.1, d - 0.5), x, h - 0.15, z, { color: 0x3a2c22 }); this.strip(w + 0.02, 0.05, d + 0.02, x, 0.12, z, 0x4affc0);
    B.add('dark', new THREE.CylinderGeometry(0.07, 0.13, 3.4, 8), x, h + 1.5, z, { color: 0x4a3a34, rz: 0.05 });
    const leaf = new THREE.PlaneGeometry(0.34, 0.2);
    for (let i = 0; i < 420; i++) { const u = rnd(-1, 1), a = rnd(0, 6.283), r = Math.cbrt(rnd(0.25, 1)), q = Math.sqrt(1 - u * u); B.add('plant', leaf, x + q * Math.cos(a) * r * 1.5, h + 3.3 + u * r * 1.05, z + q * Math.sin(a) * r * 1.5, { ry: rnd(0, 6.3), rx: rnd(-1, 1), rz: rnd(-1, 1), color: [0xe8719f, 0xf5a3c0, 0xc94f82][i % 3] }); }
    for (let i = 0; i < 60; i++) B.add('plant', new THREE.PlaneGeometry(0.06, rnd(0.25, 0.5)), x + rnd(-1.2, 1.2), h + 0.08, z + rnd(-1.2, 1.2), { ry: rnd(0, 6), rz: rnd(-0.3, 0.3), color: 0x3f7a3a });
  }
  kiosk({ x, z, w, h, d }) {
    const B = this.bag, f = -Math.sign(z); B.add('panel', box(w, h, d), x, h / 2, z, { uv: 2, color: 0x7a4a3a }); B.add('metal', box(w + 0.5, 0.14, d + 0.9), x, h + 0.05, z + f * 0.2);
    const q = z + f * d / 2; B.add('lamp', box(w - 0.5, 1.15, 0.03), x, 1.65, q, { color: 0xffc98a }); B.add('dark', box(w - 0.3, 0.08, 0.35), x, 1.05, q + f * 0.1); this.sign(z > 0 ? 'h1' : 'h5', 0.62, x, 2.55, q + f * 0.5, f > 0 ? 0 : Math.PI, { back: false });
    for (let i = 0; i < 5; i++) { B.add('cloth', box(0.5, 0.42, 0.02), x - 1.1 + i * 0.55, 2.02, q + f * 0.28, { color: i % 2 ? 0xf2e6d0 : 0xc23a28 }); B.add('dark', box(0.1, 0.16, 0.1), x - 1 + i * 0.45, 1.17, q + f * 0.1, { color: 0x6a4a34 }); }
    for (const s of [-1, 1]) this.lantern(x + s * (w / 2 + 0.05), 2.25, q + f * 0.35);
  }
  lantern(x, y, z, c = 0xff6a3a) { const g = new THREE.SphereGeometry(0.19, 14, 10); g.scale(1, 1.25, 1); this.bag.add('lamp', g, x, y, z, { color: c }); this.bag.add('dark', new THREE.CylinderGeometry(0.1, 0.1, 0.06, 10), x, y + 0.24, z); this.bag.add('dark', new THREE.CylinderGeometry(0.1, 0.1, 0.06, 10), x, y - 0.24, z); }
  cable(a, b, sag, r = 0.025) { const m = a.clone().add(b).multiplyScalar(0.5); m.y -= sag; const c = new THREE.QuadraticBezierCurve3(a, m, b); this.bag.add('dark', new THREE.TubeGeometry(c, 18, r, 5)); return c; }

  // 道路の白線、排水溝、点字ブロック
  street() {
    const B = this.bag, paint = (w, d, x, z, c) => B.add('paintline', box(w, 0.012, d), x, 0.007, z, { color: c });
    this.mats.paintline = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, transparent: true, opacity: 0.72, polygonOffset: true, polygonOffsetFactor: -1 }); this.mats.paintline.userData.noCast = true;
    for (const s of [-1, 1]) { for (let i = 0; i < 8; i++) paint(0.55, 4, s * 9 + (i - 3.5) * 1.1, s * 13.5 * 1, 0xdcdfe6); paint(0.3, 64, s * 17.4, 0, 0xe0b23a);
      for (let i = -15; i <= 15; i++) B.add('dark', box(0.34, 0.015, 1.7), s * 18.4, 0.008, i * 2); }
  }
  city() {
    const BOUNDS = this.bounds, B = this.bag, hue = [0xffffff, 0xd8dcf0, 0xe8d0c8, 0xc8d8e0];
    const tower = (x, z, w, d, h, k) => { B.add('f' + k, box(w, h, d), x, h / 2 + 3.6, z, { uv: 12, color: hue[Math.floor(rnd(0, 4))] }); B.add('concrete', box(w + 0.3, 0.5, d + 0.3), x, h + 3.8, z, { uv: 4, color: 0x8a8e9c }); };
    // 1階は店、上はビル。面の向き n はステージの内側
    const front = (x, z, L, nx, nz, i) => {
      const ry = Math.atan2(nx, nz), at = (a, y, o) => [x + nx * o + (nz ? a : 0), y, z + nz * o + (nx ? a : 0)], hh = rnd(9, 24), dep = 9, k = i % 3;
      tower(x - nx * dep / 2, z - nz * dep / 2, nx ? dep : L - 0.1, nx ? L - 0.1 : dep, hh, k);
      B.add('panel', box(L, 0.5, 0.5), ...at(0, 3.55, 0.05), { ry, uv: 2, color: 0x596074 }); B.add('dark', box(L, 3.4, 0.2), ...at(0, 1.7, -0.35), { ry, color: 0x1a1c26 });
      const shop = i % 4, g = [0xffc98f, 0x9fdcff, 0xffa0c8, 0xffdfae][shop];
      if (i % 5 === 4) { B.add('corr', box(L - 1, 3, 0.1), ...at(0, 1.5, -0.1), { ry, uv: 2, color: 0x6c7484 }); } // シャッター
      else {
        B.add('lamp', box(L - 1, 2.5, 0.05), ...at(0, 1.6, -0.24), { ry, color: new THREE.Color(g).multiplyScalar(0.3) });
        for (let s = 0; s < Math.floor(L * 1.6); s++) { const a = -L / 2 + 0.8 + s / 1.6; for (const yy of [0.75, 1.45, 2.15]) if (rnd() < 0.75) B.add('paint', box(rnd(0.16, 0.45), rnd(0.18, 0.45), 0.12), ...at(a, yy, -0.14), { ry, color: new THREE.Color().setHSL(rnd(), 0.5, rnd(0.25, 0.6)) }); }
        for (const yy of [0.5, 1.2, 1.9]) B.add('dark', box(L - 1, 0.05, 0.16), ...at(0, yy, -0.14), { ry });
        B.add('glass', box(L - 1, 2.6, 0.03), ...at(0, 1.6, 0), { ry }); for (let a = -L / 2 + 0.5; a <= L / 2 - 0.4; a += (L - 1) / 4) B.add('metal', box(0.07, 2.8, 0.1), ...at(a, 1.6, 0), { ry });
      }
      B.add('concrete', box(L, 0.35, 0.18), ...at(0, 0.17, 0), { ry, uv: 4 });
      const under = nx && Math.abs(z) < 16; if (!under) this.sign('h' + (1 + i % 8), 1.25, ...at(0, 4.5, 0.25), ry, { back: false });
      this.strip(L - 0.6, 0.06, 0.06, ...at(0, 3.28, 0.3), [0xff6a4a, 0x4ad8ff, 0xff5ab8, 0xffc04a][i % 4], ry);
      for (let s = 0; s < 3; s++) { const a = rnd(-L / 2 + 1, L / 2 - 1), y = rnd(7.5, hh + 1); B.add('panel', box(0.9, 0.7, 0.5), ...at(a, y, 0.25), { ry, uv: 2, color: 0xb4b8c4 }); B.add('dark', new THREE.CylinderGeometry(0.26, 0.26, 0.03, 16), ...at(a, y, 0.51), { rx: Math.PI / 2, ry: 0, rz: nx ? Math.PI / 2 : 0 }); }
      const pa = L / 2 - 0.35; B.add('metal', new THREE.CylinderGeometry(0.07, 0.07, hh, 8), ...at(pa, hh / 2 + 3.6, 0.12));
      // 縦看板は壁から直角に突き出す
      const a = (i % 2 ? 1 : -1) * L * 0.28, vh = rnd(3.6, 5.2); this.sign('v' + (i * 3 % 10), vh, ...at(a, 6.4 + vh / 2, 1.0), ry + Math.PI / 2); B.add('metal', box(0.07, 0.07, 1), ...at(a, 6.6, 0.5), { ry }); B.add('metal', box(0.07, 0.07, 1), ...at(a, 6.1 + vh, 0.5), { ry });
    };
    let i = 0;
    for (const s of [-1, 1]) { for (let z = -33.25; z < 38; z += 9.5) front(s * BOUNDS.x, z, 9.5, -s, 0, i++); for (let x = -20; x <= 20; x += 10) front(x, s * BOUNDS.z, 10, 0, -s, i++); }
    this.sign('b0', 9, -BOUNDS.x + 0.5, 14, -6, Math.PI / 2, { back: false }); this.sign('b2', 7, BOUNDS.x - 0.5, 13, 8, -Math.PI / 2, { back: false }); this.sign('b1', 6.5, 0, 14, -BOUNDS.z + 0.5, 0, { back: false }); this.sign('b0', 7, 6, 14, BOUNDS.z - 0.5, Math.PI, { back: false });
    for (let n = 0; n < 46; n++) { const a = n / 46 * 6.283 + rnd(-0.05, 0.05), r = rnd(58, 105); tower(Math.sin(a) * r, Math.cos(a) * r * 1.15, rnd(9, 17), rnd(9, 17), rnd(22, 64), n % 3); }
    for (const [x, z, y] of [[-34, -30, 30], [36, 20, 34], [20, -52, 40]]) { B.add('metal', box(0.5, 16, 0.5), x, y + 8, z); this.strip(0.4, 0.4, 0.4, x, y + 16, z, 0xff3030); }
  }
  props() {
    const BOUNDS = this.bounds, B = this.bag;
    for (const z of [-27, -18.5, 18.5, 27]) { // 道をまたぐ電線と提灯
      const c = this.cable(V(-BOUNDS.x, 9.5, z), V(BOUNDS.x, 9, z + rnd(-2, 2)), 2.6); this.cable(V(-BOUNDS.x, 9.9, z + 0.3), V(BOUNDS.x, 9.3, z + 0.6), 2.2, 0.018);
      for (let i = 1; i < 16; i++) { const p = c.getPoint(i / 16); this.lantern(p.x, p.y - 0.3, p.z, i % 2 ? 0xff7a3a : 0xffb35a); }
    }
    for (const s of [-1, 1]) {
      for (let n = 0; n < 3; n++) this.cable(V(s * 24.9, 12 + n, -30 + n * 20), V(-s * 10, 11, s * 37.9), 3, 0.03);
      for (const z of [-12, -4, 4, 12]) { this.strip(2.6, 0.05, 0.14, s * 22, 2.55, z, s > 0 ? 0xbfe8ff : 0xffd0a8); B.add('metal', box(2.8, 0.05, 0.3), s * 22, 2.59, z); }
      for (const z of [-26, 26]) { // 街灯
        B.add('metal', new THREE.CylinderGeometry(0.07, 0.12, 5.6, 10), s * 19, 2.8, z); B.add('metal', box(1.5, 0.08, 0.14), s * 18.4, 5.6, z); this.strip(0.9, 0.05, 0.16, s * 17.9, 5.53, z, 0xffe2b8); this.sign('h6', 0.5, s * 18.9, 3.4, z + 0.1, 0);
      }
      this.strip(2, 0.05, 0.12, s * 3, 2.57, 0, 0xffe2b8);
    }
    furnish(B, 'station');
  }
  hologram() { // 中央に浮かぶ猫の立体映像
    const g = new THREE.Group(); g.position.set(0, 5.6, 0);
    const shape = new THREE.Shape(); shape.moveTo(-1, -0.1); shape.lineTo(-0.86, 1.05); shape.lineTo(-0.38, 0.66); shape.quadraticCurveTo(0, 0.78, 0.38, 0.66); shape.lineTo(0.86, 1.05); shape.lineTo(1, -0.1); shape.bezierCurveTo(1.1, -0.95, -1.1, -0.95, -1, -0.1);
    for (const k of [-1, 1]) { const e = new THREE.Path(); e.absellipse(k * 0.42, 0, 0.11, 0.18, 0, 6.283); shape.holes.push(e); }
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
      vertexShader: 'varying vec3 w,n,v;uniform float t;void main(){vec3 p=position;float j=step(.985,fract(sin(floor(t*9.)+floor(p.y*7.))*91.7));p.x+=j*.16;vec4 q=modelMatrix*vec4(p,1.);w=q.xyz;n=normalize(mat3(modelMatrix)*normal);v=normalize(cameraPosition-q.xyz);gl_Position=projectionMatrix*viewMatrix*q;}',
      fragmentShader: 'varying vec3 w,n,v;uniform float t;void main(){float s=.55+.45*sin(w.y*70.-t*6.);float f=pow(max(1.-abs(dot(n,v)),0.),1.6);float fl=.9+.1*sin(t*31.);gl_FragColor=vec4(vec3(.18,.85,1.3)*(s*.34+f*1.1)*fl,1.);}' });
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.34, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 20 }), mat); m.geometry.translate(0, 0, -0.17); g.add(m);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.02, 6, 80), mat); ring.rotation.x = Math.PI / 2; ring.position.y = -0.1; g.add(ring);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.6, 1.5, 40, 1, true), new THREE.MeshBasicMaterial({ color: 0x1a6a90, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false })); beam.position.y = -0.95; g.add(beam);
    this.group.add(g); this.anim.push((t) => { mat.uniforms.t.value = t; m.rotation.y = t * 0.5; m.position.y = Math.sin(t * 1.1) * 0.09; });
  }
  rain() {
    const N = 1500, p = new Float32Array(N * 6), e = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const x = Math.random() * 30, y = Math.random() * 16, z = Math.random() * 30; for (let k = 0; k < 2; k++) { p.set([x, y, z], i * 6 + k * 3); e[i * 2 + k] = k; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, c: { value: V() } },
      vertexShader: 'attribute float e;uniform float t;uniform vec3 c;varying float a;void main(){vec3 p=position;p.y=mod(p.y-t*(13.+fract(p.x*7.)*4.),16.);p.xz=mod(p.xz-c.xz,30.)-15.+c.xz;p.y+=e*.42;p.x+=e*.03;float d=distance(p.xz,cameraPosition.xz);a=smoothstep(1.,3.,d)*smoothstep(15.,8.,d);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
      fragmentShader: 'varying float a;void main(){gl_FragColor=vec4(vec3(.42,.47,.62)*.28*a,1.);}' });
    this.rainMesh = new THREE.LineSegments(g, m); this.rainMesh.frustumCulled = false; this.group.add(this.rainMesh); this.anim.push((t, cam) => { m.uniforms.t.value = t; m.uniforms.c.value.copy(cam.position); });
  }
  steam() {
    const tx = T.smokeTex(); this.steams = [];
    for (const [x, z] of [[18.4, 8], [-18.4, -8], [-8, 31], [8, -31]]) for (let i = 0; i < 5; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, color: 0x6a5f80, transparent: true, opacity: 0, depthWrite: false })); this.group.add(s); this.steams.push(s); const o = i / 5; this.anim.push(t => { const k = (t * 0.16 + o) % 1; s.position.set(x + Math.sin(t * 0.3 + i) * 0.3 * k, 0.2 + k * 3.4, z); s.scale.setScalar(0.7 + k * 2.6); s.material.opacity = Math.sin(k * Math.PI) * 0.15; }); }
  }
  update(t, cam) { this.sky.position.copy(cam.position); this.sky.material.uniforms.t.value = t; this.mats.floor.userData.U.uT.value = t; for (const f of this.anim) f(t, cam); }
  reflect(renderer, cam, extra = []) { this.refl.render(renderer, this.scene, cam, [this.floor, this.rainMesh, ...this.steams, ...extra]); }
  setRain(on) { this.rainMesh.visible = on; this.mats.floor.userData.U.uRain.value = on ? 1 : 0; }
  quality(q) {
    this.simple(q.simple); this.steams.forEach((s, i) => { s.visible = !q.simple || i % 5 % 2 === 0; }); this.sun.castShadow = q.shadows; this.refl.on = q.reflect; this.mats.floor.userData.U.uOn.value = q.reflect ? 1 : 0;
    if (!q.reflect) this.refl.size(8, 8);
  }
}
