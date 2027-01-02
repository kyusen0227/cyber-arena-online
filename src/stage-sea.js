// ステージ「真昼の海上基地」の見た目
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as T from './textures.js';
import { World, box, V } from './world.js';
import { prop, furnish } from './props.js';
const { rnd } = T;

const SUN = V(-0.45, 0.78, 0.43).normalize(), HAZE = new THREE.Color(0xa9d3e6), SEA_Y = -5;
const TEAMS = [0x1e9fd6, 0xe8553a], WHITE = new THREE.Color(1.5, 1.5, 1.46); // 板の模様が灰色なので、掛けたあとで白になる値
const cyl = (a, b, h, n = 16, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);

// 空と海で同じ色を使うので、式を共有する
const SKY = `float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.;a*=.5;}return s;}
  vec3 air(vec3 q){float y=max(q.y,0.);return mix(mix(vec3(.50,.72,.84),vec3(.16,.42,.78),smoothstep(0.,.32,y)),vec3(.04,.18,.52),smoothstep(.25,1.,y));}`;
function skyMesh() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: 0 }, sun: { value: SUN } },
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}', // いちばん奥に置く
    fragmentShader: `varying vec3 d;uniform float t;uniform vec3 sun;${SKY}
      void main(){vec3 q=normalize(d),c=air(q);float s=max(dot(q,sun),0.);c+=vec3(1.,.86,.62)*(pow(s,9.)*.16+pow(s,90.)*.5);
        vec2 uv=q.xz/(max(q.y,0.)+.13)*.85+vec2(t*.006,0.);float a=fb(uv),b=fb(uv+sun.xz*.16);float k=smoothstep(.50,.74,a)*smoothstep(.015,.14,q.y);
        vec3 cl=mix(vec3(.60,.70,.80),vec3(1.12,1.1,1.05),clamp(.62+(a-b)*3.4,0.,1.));c=mix(c,cl,k*.93);
        c+=vec3(14.,12.,9.)*smoothstep(.99935,.9997,s)*(1.-k*.9);gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  m.frustumCulled = false; m.renderOrder = 10; return m; // 最後に描き、手前に何かある所は塗らない
}
function seaMesh() {
  const g = new THREE.PlaneGeometry(1400, 1400); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, sun: { value: SUN }, edge: { value: new THREE.Vector2(30, 35) } },
    vertexShader: 'varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
    fragmentShader: `varying vec3 w;uniform float t;uniform vec3 sun;uniform vec2 edge;${SKY}
      float wave(vec2 p){return n(p*.11+vec2(t*.22,t*.10))*1.5+n(p*.31-vec2(t*.34,-t*.2))*.62+n(p*.9+vec2(t*.6,t*.5))*.22;}
      void main(){vec3 v=w-cameraPosition;float L=length(v);v/=L;float e=.12+L*.006,a=wave(w.xz),k=1./(1.+L*.014);
        vec3 N=normalize(vec3(-(wave(w.xz+vec2(e,0.))-a)/e*.42*k,1.,-(wave(w.xz+vec2(0.,e))-a)/e*.42*k));
        vec3 R=reflect(v,N);R.y=abs(R.y);float f=.03+.97*pow(clamp(1.-dot(-v,N),0.,1.),5.);
        vec3 deep=mix(vec3(.004,.10,.17),vec3(.02,.30,.34),smoothstep(.9,2.,a)),c=mix(deep,air(R)*.92,f*.85);
        float s=max(dot(R,sun),0.);c+=vec3(1.,.92,.75)*(pow(s,420.)*5.+pow(s,40.)*.16);
        vec2 b=max(abs(w.xz)-edge,0.);float d=length(b),foam=smoothstep(3.2,0.,d+(n(w.xz*.7+t*.5)-.5)*3.5)*smoothstep(.35,.7,n(w.xz*1.7-t*.4)+.15);
        foam+=smoothstep(1.72,1.95,a)*smoothstep(.45,.8,n(w.xz*1.3+t*.2))*.5*smoothstep(160.,40.,L);c=mix(c,vec3(.86,.94,.95),clamp(foam,0.,1.)*.8);
        c=mix(c,vec3(.50,.72,.84),1.-exp(-pow(L*.0042,2.)));gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  m.position.y = SEA_Y; m.frustumCulled = false; m.renderOrder = 9; return m; // 甲板に隠れる所は塗らないよう、空の前に描く
}

export class SeaWorld extends World {
  build(renderer, solids) {
    this.look = { bright: true, env: 0.75, exposure: 0.95, bloom: 0.14, threshold: 1.6, vig: 0.22, sun: 0xfff0d6, sunK: 2.9, sky: 0xbfe2ff, ground: 0x9a9a90, skyK: 0.9, menu: [24, 13, 27], grime: 0x8a5a3c, steel: true, air: [1.25, 1.25, 1.22] };
    this.fog = new THREE.FogExp2(HAZE, 0.0032); this.sky = skyMesh(); this.refl = { on: false }; this.sea = seaMesh(); this.group.add(this.sky, this.sea);
    this.anim.push(t => { this.sea.material.uniforms.t.value = t; });
    this.materials(); this.env(renderer); this.lights();
    for (const b of solids) this.solid(b);
    this.platform(); this.outside(); furnish(this.bag, 'sea'); this.bag.build(this.mats, this.group); this.gulls(); this.buoys();
  }
  materials() {
    const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), off = m => { m.userData.noCast = true; return m; };
    const fl = T.deck();
    this.mats = {
      concrete: std({ ...T.concrete() }), panel: std({ ...T.panel(), metalness: 0.02 }), corr: std({ ...T.corrugated(), metalness: 0.15 }),
      metal: std({ color: 0x8a949c, roughness: 0.4, metalness: 0.7 }), dark: std({ color: 0x2a3038, roughness: 0.6, metalness: 0.2 }), paint: std({ roughness: 0.34, metalness: 0.08 }),
      prop: std({ roughness: 0.55, metalness: 0.05 }), plant: std({ roughness: 0.8, side: THREE.DoubleSide }), glass: off(std({ color: 0xbfe8f4, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false })),
      pv: std({ roughness: 0.18, metalness: 0.55 }), sign: off(std({ map: T.seaSigns(), roughness: 0.5, transparent: true, alphaTest: 0.3, polygonOffset: true, polygonOffsetFactor: -2 })),
      neon: std({ roughness: 0.4 }), lamp: std({ roughness: 0.5 }), floor: std({ ...fl, metalness: 0.1 }), paintline: off(std({ roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1 })),
    };
  }
  env(renderer) {
    const s = new THREE.Scene(); s.add(skyMesh()); const g = new THREE.Mesh(new THREE.CircleGeometry(90, 24), new THREE.MeshBasicMaterial({ color: 0x6f8f98 })); g.rotation.x = -Math.PI / 2; g.position.y = -4; s.add(g); this.setEnv(renderer, s);
  }
  lights() {
    const sun = this.sun = new THREE.DirectionalLight(0xfff0d6, 3.5); sun.position.copy(SUN).multiplyScalar(70);
    Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 44, bottom: -44, near: 5, far: 140 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
    this.group.add(sun, sun.target, new THREE.HemisphereLight(0xbfe2ff, 0xb0aa98, 1.15));
  }
  setRain() {} reflect() {}
  quality(q) { this.simple(q.simple); this.sun.castShadow = q.shadows; }
  update(t, cam) { this.sky.position.copy(cam.position); this.sky.material.uniforms.t.value = t; for (const f of this.anim) f(t, cam); }

  solid(b) {
    const B = this.bag, { k, w, h, d, x, y, z } = b, top = b.y1, bot = b.y0, s0 = Math.sign(z) || 1, team = TEAMS[z > 0 ? 0 : 1];
    const P = (W, H, D, X, Y, Z, color, uv = 2) => B.add('panel', box(W, H, D), X, Y, Z, { color, uv }), C = (W, H, D, X, Y, Z, color) => B.add('paint', box(W, H, D), X, Y, Z, { color });
    if (b.air) return;
    if (k === 'pad') {
      B.add('floor', box(w, h, d), x, y, z, { uv: 8, color: 0xdfe6e8 }); this.decal('pad', 15, x, top + 0.008, z);
      for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const o = (i - 4) * 1.9; C(0.5, 0.05, 0.12, o, top - 0.02, s * (d / 2 - 0.03), 0xffc62e); C(0.12, 0.05, 0.5, s * (w / 2 - 0.03), top - 0.02, o, 0xffc62e); }
    } else if (k === 'step') { B.add('concrete', box(w, h, d), x, y, z, { uv: 4, color: new THREE.Color(1.5, 1.5, 1.45) }); C(w + 0.01, 0.06, d + 0.01, x, top - 0.02, z, 0xf2b92a); }
    else if (k === 'stair' || k === 'pstair') { B.add('concrete', box(w, h, d), x, y, z, { uv: 4, color: new THREE.Color(1.5, 1.5, 1.45) }); C(w + 0.01, 0.05, 0.08, x, top - 0.018, z + (k === 'stair' ? s0 : -s0) * (d / 2 - 0.035), 0xf2b92a); }
    else if (k === 'tower') {
      P(w, h, d, x, y, z, WHITE); C(w + 0.12, 0.3, d + 0.12, x, bot + 0.15, z, 0x2d3a44); C(w + 0.16, 0.22, d + 0.16, x, top - 0.1, z, 0x2d3a44);
      for (const [dx, dz, ry] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]]) this.sign(dz ? 'p0' : 'p5', 0.72, dx * (w / 2 + 0.06), bot + 2.35, dz * (d / 2 + 0.06), ry, { back: false });
      // 判定のない高さに、レーダーと風向計のマストを立てる
      B.add('metal', cyl(0.16, 0.3, 7, 12), x, top + 3.5, z); for (let i = 0; i < 3; i++) B.add('metal', cyl(0.9 - i * 0.2, 0.9 - i * 0.2, 0.08, 20), x, top + 2.4 + i * 1.7, z);
      const g = new THREE.Group(), m = this.mats; g.position.set(x, top + 1.4, z); const part = (geo, mat, c, px, py, pz) => { const q = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: mat })); q.position.set(px, py, pz); q.castShadow = true; g.add(q); return q; };
      part(box(4.2, 0.62, 0.16), 0.1, 0xf4f6f4, 0, 0, 0.42); part(box(3.8, 0.1, 0.5), 0.6, 0x39444c, 0, 0, 0.18); part(box(4.2, 0.1, 0.18), 0.1, 0xe8553a, 0, 0.36, 0.42); this.group.add(g); this.anim.push(t => { g.rotation.y = t * 0.7; });
    } else if (k === 'cover') { P(w, h, d, x, y, z, WHITE); C(w + 0.06, 0.1, d + 0.06, x, top - 0.03, z, team); C(w + 0.06, 0.16, d + 0.06, x, bot + 0.08, z, 0x2d3a44); for (const s of [-1, 1]) this.hazard(w - 0.4, x, bot + 0.5, z + s * (d / 2 + 0.006), false); }
    else if (k === 'hwall') {
      P(w, h, d, x, y, z, WHITE, 3); const L = w > d, o = 0.02; C(w + (L ? 0 : o), 0.34, d + (L ? o : 0), x, 0.17, z, 0x3c4a54); C(w + (L ? 0 : o), 0.16, d + (L ? o : 0), x, 2.72, z, team);
      if (L && w > 6) for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) { const px = x + (i - 1) * 2; C(1.5, 0.9, 0.03, px, 1.75, z + s * (d / 2 + 0.005), 0x23313a); B.add('glass', box(1.4, 0.8, 0.02), px, 1.75, z + s * (d / 2 + 0.03)); } }
      if (!L && Math.abs(x) < 17) { const s = -Math.sign(x); this.sign(z > 0 === (Math.abs(z) < 8) ? 'p1' : 'p6', 0.62, x + s * 0.24, 1.9, z, s * Math.PI / 2, { back: false }); }
    } else if (k === 'sill') { P(w, h, d, x, y, z, WHITE); const s = Math.sign(x); B.add('glass', box(0.04, 2, d), x, 2, z); for (let i = 0; i < 5; i++) C(0.16, 2, 0.14, x, 2, z + (i - 2) * (d - 0.14) / 4, 0xdfe6e6); C(0.5, 0.06, d, x - s * 0.06, 1.02, z, 0x3c4a54); }
    else if (k === 'roof') {
      B.add('floor', box(w, h, d), x, y, z, { uv: 8, color: new THREE.Color(1.15, 1.13, 1.06) }); C(w + 0.14, 0.2, 0.1, x, y, z + d / 2 + 0.03, team); C(w + 0.14, 0.2, 0.1, x, y, z - d / 2 - 0.03, team); C(0.1, 0.2, d + 0.14, x - Math.sign(x) * (w / 2 + 0.03), y, z, team);
      for (const e of [-3, 3]) { C(3, 0.04, 0.3, x + e, bot - 0.03, z, 0xffffff); C(0.06, 0.06, d - 1, x + e * 1.6, bot - 0.06, z, 0x8a969c); } this.antenna(x + Math.sign(x) * 4.6, top, z - s0 * 4.4);
    } else if (k === 'lowwall') { P(w, h, d, x, y, z, WHITE); C(w + 0.08, 0.08, d + 0.08, x, top, z, 0x3c4a54); }
    else if (k === 'desk') {
      P(w, h - 0.08, d, x, y - 0.04, z, 0xcfd8da); C(w + 0.1, 0.08, d + 0.1, x, top - 0.04, z, 0x2f3b44);
      for (const e of [-0.75, 0, 0.75]) { C(0.66, 0.4, 0.04, x + e, top + 0.27, z, 0x1a242c); for (const s of [-1, 1]) C(0.6, 0.34, 0.01, x + e, top + 0.27, z + s * 0.026, [0x2fc9a8, 0x2a8fd0, 0xf0a93a][Math.round(e / 0.75) + 1]); C(0.06, 0.1, 0.06, x + e, top + 0.04, z, 0x1a242c); }
    } else if (k === 'ac') { P(w, h, d, x, y, z, 0xe3e8e8); for (const e of [-0.62, 0.62]) { B.add('dark', cyl(0.5, 0.5, 0.05, 24), x + e, top + 0.01, z); for (let i = 0; i < 4; i++) C(0.9, 0.02, 0.07, x + e, top + 0.045, z, 0x8a969c); } for (const s of [-1, 1]) for (let i = 0; i < 7; i++) C(w - 0.4, 0.05, 0.03, x, bot + 0.3 + i * 0.13, z + s * (d / 2 + 0.008), 0x6b777e); }
    else if (k === 'bridge') { B.add('floor', box(w, h, d), x, y, z, { uv: 8, color: 0xf2f2ec }); for (const s of [-1, 1]) C(w + 0.04, 0.22, 0.08, x, y, z + s * (d / 2 + 0.02), team); }
    else if (k === 'post') { C(w, h, d, x, y, z, 0xe9ecea); C(w + 0.16, 0.4, d + 0.16, x, 0.2, z, 0x3c4a54); }
    else if (k === 'rail') this.fence(x, bot, z, w, h, team);
    else if (k === 'container' || k === 'containerZ') {
      const c = [0xd9532f, 0x1f7fa8, 0xe9b22f, 0x2f9a78, 0xe8ebe6][this.boxes++ % 5], L = Math.max(w, d), D = Math.min(w, d), ry = d > w ? Math.PI / 2 : 0, at = (a, yy, q, geo, m, o = {}) => B.add(m, geo, x + (ry ? q : a), yy, z + (ry ? a : q), { ry, ...o });
      B.add('corr', box(w - 0.12, h - 0.16, d - 0.12), x, y, z, { uv: 2, color: c });
      for (const s of [-1, 1]) for (const e of [-1, 1]) at(s * (L / 2 - 0.07), y, e * (D / 2 - 0.07), box(0.15, h, 0.15), 'paint', { color: c });
      for (const e of [-1, 1]) for (const yy of [bot + 0.08, top - 0.08]) { at(0, yy, e * (D / 2 - 0.05), box(L, 0.16, 0.11), 'paint', { color: c }); at(e * (L / 2 - 0.05), yy, 0, box(0.11, 0.16, D), 'paint', { color: c }); }
      for (const e of [-1, 1]) for (const q of [-0.7, -0.3, 0.3, 0.7]) at(e * (L / 2 + 0.02), y, q, cyl(0.025, 0.025, h - 0.3, 6), 'metal');
      if (!ry) for (const s of [-1, 1]) this.sign('p7', 0.7, x + 1.9, y + 0.55, z + s * (d / 2 - 0.02), s > 0 ? 0 : Math.PI, { back: false });
    } else if (k === 'crate' || k === 'crateS') {
      const c = k === 'crate' ? 0x7f9098 : 0xd99a3c; B.add('panel', new RoundedBoxGeometry(w - 0.06, h - 0.02, d - 0.06, 2, 0.06), x, y, z, { uv: w, color: c });
      for (const a of [-1, 1]) for (const e of [-1, 1]) { C(0.12, h, 0.12, x + a * (w / 2 - 0.05), y, z + e * (d / 2 - 0.05), 0x3c4a54); C(w, 0.12, 0.1, x, e > 0 ? top - 0.07 : bot + 0.07, z + a * (d / 2 - 0.045), 0x3c4a54); C(0.1, 0.12, d, x + a * (w / 2 - 0.045), e > 0 ? top - 0.07 : bot + 0.07, z, 0x3c4a54); }
    } else if (k === 'tank') {
      B.add('paint', new RoundedBoxGeometry(w, h - 0.3, d, 4, 0.45), x, y + 0.15, z, { color: 0xf4f6f4 }); for (const a of [-1, 1]) for (const e of [-1, 1]) C(0.3, 0.5, 0.3, x + a * 1.25, 0.25, z + e * 1.25, 0x3c4a54); for (const yy of [0.75, 2]) B.add('paint', new RoundedBoxGeometry(w + 0.05, 0.12, d + 0.05, 3, 0.06), x, yy, z, { color: team });
      for (const [dz, ry] of [[1, 0], [-1, Math.PI]]) this.sign('p4', 0.6, x, 1.4, z + dz * (d / 2 + 0.01), ry, { back: false }); B.add('metal', cyl(0.3, 0.3, 0.2, 16), x, top + 0.05, z); B.add('metal', cyl(0.07, 0.07, 1, 10), x + 1, top - 0.1, z, { rz: Math.PI / 2 });
    } else if (k === 'barrier') {
      const s = new THREE.Shape(); [[-0.3, 0], [0.3, 0], [0.3, 0.25], [0.14, 0.5], [0.1, 1.1], [-0.1, 1.1], [-0.14, 0.5], [-0.3, 0.25]].forEach(([a, e], i) => i ? s.lineTo(a, e) : s.moveTo(a, e)); s.closePath();
      for (const o of [0, 1]) for (let i = 0; i < 2; i++) B.add('paint', new THREE.ExtrudeGeometry(s, { depth: w / 4 - 0.03, bevelEnabled: false }), x - w / 2 + (o * 2 + i) * w / 4, bot, z, { ry: Math.PI / 2, color: i ? 0xf4f6f4 : 0xee6a2c });
    } else if (k === 'solar') {
      // 南向きの傾いた太陽光パネル。箱の上面に合わせて低く寝かせる
      C(w, 0.1, d, x, 0.05, z, 0x59666e); for (const e of [-1, 0, 1]) { C(0.12, 0.9, 0.12, x + e * (w / 2 - 0.2), 0.5, z, 0x8a969c); }
      const a = 0.42, L = d / Math.cos(a) * 0.96; for (let i = 0; i < 3; i++) { const px = x + (i - 1) * w / 3, geo = box(w / 3 - 0.06, 0.05, L); B.add('dark', geo, px, 0.9, z, { rx: a * s0 }); for (let u = 0; u < 4; u++) for (let v = 0; v < 4; v++) { const q = V((u - 1.5) * 0.39, 0.035, (v - 1.5) * L / 4.15).applyEuler(new THREE.Euler(a * s0, 0, 0)); B.add('pv', box(0.36, 0.01, L / 4.5), px + q.x, 0.9 + q.y, z + q.z, { rx: a * s0, color: 0x12356e }); } }
      P(w - 0.3, 0.55, d - 0.5, x, 0.37, z, 0xd5dcdc);
    } else if (k === 'boat') this.boat(b, s0); else if (k === 'planter') this.shrub(b);
    else if (k === 'wall') {
      P(w, h, d, x, y, z, WHITE); C(w + 0.1, 0.16, d + 0.1, x, top - 0.02, z, team); C(w + 0.08, 0.3, d + 0.08, x, 0.15, z, 0x3c4a54);
      if (w > d) { this.sign('p0', 1.1, x, 1.5, z - s0 * (d / 2 + 0.05), z > 0 ? Math.PI : 0, { back: false }); this.sign('p3', 0.9, x, 1.5, z + s0 * (d / 2 + 0.05), z > 0 ? 0 : Math.PI, { back: false }); }
    }
  }
  sign(id, h, x, y, z, ry, o) { super.sign(id, h, x, y, z, ry, { frame: 0xffffff, ...o }); }
  decal(id, size, x, y, z) { const s = T.SIGNS[id], g = new THREE.PlaneGeometry(size, size), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? s.u1 : s.u0, uv.getY(i) ? s.v1 : s.v0); this.bag.add('sign', g, x, y, z, { rx: -Math.PI / 2 }); }
  hazard(L, x, y, z, ry) { const n = Math.floor(L / 0.4); for (let i = 0; i < n; i++) this.bag.add('paint', box(0.2, 0.24, 0.012), x + (ry ? 0 : (i - (n - 1) / 2) * 0.4), y, z + (ry ? (i - (n - 1) / 2) * 0.4 : 0), { ry: ry ? Math.PI / 2 : 0, color: 0xf2b92a }); }
  fence(x, y, z, L, h, c, ry = 0) { // 手すり。隙間があるように見えても、ステージの内側では弾を止める
    const B = this.bag, sn = Math.sin(ry), cs = Math.cos(ry), n = Math.max(1, Math.round(L / 1.9)), lie = ry ? { rx: Math.PI / 2 } : { rz: Math.PI / 2 }; B.add('paint', cyl(0.045, 0.045, L, 8), x, y + h - 0.04, z, { ...lie, color: c }); B.add('paint', cyl(0.025, 0.025, L, 6), x, y + h * 0.16, z, { ...lie, color: 0xf3f5f3 }); B.add('glass', box(L, h * 0.72, 0.025), x, y + h * 0.54, z, { ry });
    for (let i = 0; i <= n; i++) { const o = (i / n - 0.5) * (L - 0.08); B.add('paint', box(0.07, h, 0.07), x + cs * o, y + h / 2, z - sn * o, { color: 0xf3f5f3 }); }
  }
  antenna(x, y, z) { const B = this.bag; B.add('metal', cyl(0.05, 0.08, 4.4, 8), x, y + 2.2, z); for (const e of [1.6, 2.5, 3.4]) B.add('metal', box(1.5 - e * 0.25, 0.04, 0.04), x, y + e, z); const g = new THREE.SphereGeometry(0.85, 20, 10, 0, 6.283, 0, 1.1); B.add('paint', g, x, y + 1.7, z, { rx: 2.2, color: 0xffffff }); B.add('paint', new THREE.SphereGeometry(0.1, 8, 6), x, y + 4.45, z, { color: 0xe8553a }); }
  // 架台に載せた救命艇。断面を前後につないで、舟の底と屋根を作る
  boat({ x, z, w, h, d }, s) {
    const B = this.bag, L = w / 2, base = 0.3, deck = 0.92, sec = t => Math.max(0.05, Math.pow(1 - Math.pow(Math.abs(t), t * s > 0 ? 2.2 : 4.5), 0.62)), OR = 0xf0642c;
    const loft = (ring, n = 26) => { const P = [], I = []; let m = 0; for (let i = 0; i <= n; i++) { const t = -1 + 2 * i / n, r = ring(t); m = r.length; for (const [zz, yy] of r) P.push(x + t * L, yy, z + zz); } for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; I.push(a, b, a + 1, b, b + 1, a + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); g.computeVertexNormals(); return g; };
    const rise = t => t * s > 0 ? 0.34 * t * t * Math.abs(t) : 0.08 * t * t, half = d / 2 - 0.05;
    B.add('paint', loft(t => { const k = sec(t) * half, y0 = base + rise(t); return [[-k, deck + rise(t) * 0.3], [-k * 0.97, y0 + 0.3], [-k * 0.66, y0 + 0.08], [0, y0], [k * 0.66, y0 + 0.08], [k * 0.97, y0 + 0.3], [k, deck + rise(t) * 0.3]]; }), 0, 0, 0, { color: OR });
    B.add('paint', loft(t => { const k = sec(t) * half, y = deck + rise(t) * 0.3, H = Math.max(0.02, (h - deck - 0.04) * Math.pow(1 - Math.pow(Math.abs(t), 3.2), 0.7)); return [[k * 0.93, y], [k * 0.84, y + H * 0.55], [k * 0.55, y + H * 0.92], [0, y + H], [-k * 0.55, y + H * 0.92], [-k * 0.84, y + H * 0.55], [-k * 0.93, y]]; }), 0, 0, 0, { color: 0xff7a3c });
    for (const q of [-1, 1]) { const g = loft(t => { const k = sec(t) * half + 0.035, y = deck + rise(t) * 0.3; return q > 0 ? [[k - 0.05, y - 0.06], [k, y - 0.045], [k, y + 0.045], [k - 0.05, y + 0.06]] : [[-k + 0.05, y + 0.06], [-k, y + 0.045], [-k, y - 0.045], [-k + 0.05, y - 0.06]]; }); B.add('paint', g, 0, 0, 0, { color: 0xffffff }); } // ふちの防舷材
    for (const q of [-1, 1]) { for (let i = 0; i < 4; i++) { const t = -0.5 + i * 0.3, k = sec(t) * half; B.add('dark', new RoundedBoxGeometry(0.42, 0.17, 0.05, 2, 0.02), x + t * L, deck + 0.245, z + q * (k * 0.865), { rx: q * -0.3 }); } for (let i = 0; i < 7; i++) { const t = -0.75 + i * 0.25, k = sec(t) * half; B.add('paint', new THREE.TorusGeometry(0.16, 0.014, 5, 12, Math.PI), x + t * L, deck - 0.05 + rise(t) * 0.3, z + q * (k + 0.05), { rx: Math.PI, color: 0xe9e4d6 }); } }
    B.add('paint', new RoundedBoxGeometry(1.0, 0.3, 0.8, 3, 0.09), x - s * L * 0.42, h - 0.16, z, { color: 0xffffff }); for (const q of [-1, 1]) B.add('dark', box(0.72, 0.13, 0.02), x - s * L * 0.42, h - 0.13, z + q * 0.4); B.add('dark', box(0.02, 0.13, 0.5), x - s * L * 0.42 + s * 0.5, h - 0.13, z); B.add('metal', cyl(0.018, 0.018, 0.5, 6), x - s * L * 0.55, h + 0.16, z + 0.2); B.add('lamp', new THREE.SphereGeometry(0.045, 8, 6), x - s * L * 0.55, h + 0.42, z + 0.2, { color: 0xffb454 });
    B.add('metal', cyl(0.04, 0.04, 0.4, 8), x - s * (L + 0.02), base + 0.16, z, { rz: Math.PI / 2 }); for (let i = 0; i < 3; i++) B.add('metal', box(0.03, 0.34, 0.11), x - s * (L + 0.16), base + 0.16 + Math.cos(i * 2.094) * 0.14, z + Math.sin(i * 2.094) * 0.14, { rx: i * 2.094 }); B.add('paint', box(0.3, 0.55, 0.05), x - s * (L - 0.02), base + 0.3, z, { color: 0xffffff }); // 推進器と舵
    for (const e of [-1.5, 1.5]) { B.add('paint', box(0.28, 0.14, d + 0.04), x + e, 0.07, z, { color: 0x3c4a54 }); for (const q of [-1, 1]) { B.add('paint', box(0.16, 0.66, 0.12), x + e, 0.38, z + q * (half * 0.86), { rx: q * 0.24, color: 0x3c4a54 }); B.add('dark', box(0.2, 0.1, 0.16), x + e, 0.66, z + q * (half * 0.95), { rx: q * 0.24 }); } }
    this.sign('p2', 0.24, x + s * 0.55, 0.66, z + half - 0.02, 0, { back: false }); this.sign('p2', 0.24, x + s * 0.55, 0.66, z - half + 0.02, Math.PI, { back: false });
  }
  shrub({ x, z, w, h, d }) {
    const B = this.bag; for (const s of [-1, 1]) { B.add('concrete', box(w, h, 0.2), x, h / 2, z + s * (d / 2 - 0.1), { uv: 4, color: 0xffffff }); B.add('concrete', box(0.2, h, d - 0.4), x + s * (w / 2 - 0.1), h / 2, z, { uv: 4, color: 0xffffff }); } B.add('dark', box(w - 0.4, 0.1, d - 0.4), x, h - 0.12, z, { color: 0x8a6a4a });
    const leaf = new THREE.PlaneGeometry(0.16, 0.95); leaf.translate(0, 0.42, 0);
    for (const p of [-0.85, 0, 0.85]) for (let i = 0; i < 34; i++) B.add('plant', leaf, x + p + rnd(-0.25, 0.25), h - 0.1, z + rnd(-0.3, 0.3), { ry: rnd(0, 6.3), rx: rnd(-0.9, 0.9), rz: rnd(-0.5, 0.5), color: [0x3f9a4a, 0x62b84e, 0x2c7d4c][i % 3] });
    for (let i = 0; i < 26; i++) B.add('plant', new THREE.CircleGeometry(0.09, 6), x + rnd(-1.2, 1.2), h + rnd(0.3, 0.75), z + rnd(-0.5, 0.5), { ry: rnd(0, 6), rx: rnd(-1.4, 0), color: [0xff6f61, 0xffd34d, 0xffffff][i % 3] });
  }

  platform() { // 甲板、白線、外周の手すり、海に立つ脚
    const B = this.bag, { x: X, z: Z } = this.bounds, line = (w, d, x, z, c) => B.add('paintline', box(w, 0.012, d), x, 0.007, z, { color: c });
    B.add('floor', box(X * 2 + 1.6, 0.8, Z * 2 + 1.6), 0, -0.4, 0, { uv: 8 }); B.add('paint', box(X * 2 + 1.9, 0.5, Z * 2 + 1.9), 0, -0.62, 0, { color: 0xf0642c }); B.add('paint', box(X * 2 + 0.6, 1.6, Z * 2 + 0.6), 0, -1.6, 0, { color: 0x5d6b73 });
    for (const sx of [-1, 1]) { this.fence(sx * (X + 0.45), 0, 0, Z * 2 + 0.9, 1.1, 0xf0642c, Math.PI / 2); for (const pz of [-Z + 5, -11, 11, Z - 5]) { B.add('paint', cyl(1.5, 1.5, 9, 20), sx * (X - 4), SEA_Y - 0.9, pz, { color: 0xf0c02e }); } }
    for (const sz of [-1, 1]) { this.fence(0, 0, sz * (Z + 0.45), X * 2 + 0.9, 1.1, 0xf0642c); const c = TEAMS[sz > 0 ? 0 : 1];
      line(24, 0.3, 0, sz * 27.6, c); line(24, 0.12, 0, sz * 28.1, c); for (let i = 0; i < 6; i++) line(1.1, 1.1, [-9, -5.5, -2, 2, 5.5, 9][i], sz * 30.5, c);
      for (const sx of [-1, 1]) { line(0.18, 15, sx * 11, sz * 17.5, 0xffffff); for (let i = 0; i < 7; i++) line(0.18, 1.2, sx * 9.6, sz * (1 + i * 1.3), 0xf2b92a); }
      line(11, 0.14, sz * 22, sz * 2, 0xffffff); for (let i = 0; i < 5; i++) { line(0.14, 4.2, sz * (17 + i * 2.5), sz * 21.5, 0xffffff); } line(10.1, 0.14, sz * 22, sz * 23.6, 0xffffff); }
  }
  outside() { // 海の向こうの景色。判定はない
    const B = this.bag, { x: X, z: Z } = this.bounds;
    // 2基の門形クレーン。腕は甲板の上まで伸びるが、判定のない高さに置く
    for (const s of [-1, 1]) {
      const cx = s * (X + 7), cz = s * 12; B.add('paint', box(9, 0.9, 15), cx, -1.2, cz, { color: 0x5d6b73 }); for (const a of [-1, 1]) for (const e of [-1, 1]) { B.add('paint', cyl(0.8, 0.8, 5, 14), cx + a * 3, SEA_Y + 2, cz + e * 6, { color: 0xf0c02e }); B.add('paint', box(0.7, 17, 0.7), cx + a * 2.6, 7.7, cz + e * 4.6, { color: 0xf0642c }); }
      for (const a of [-1, 1]) { B.add('paint', box(0.6, 0.7, 10), cx + a * 2.6, 9, cz, { color: 0xf0642c }); B.add('paint', box(0.35, 0.35, 12.3), cx + a * 2.6, 4.9, cz, { rx: 0.72 * a, color: 0xf0642c }); }
      for (const e of [-1, 1]) B.add('paint', box(30, 1, 0.7), cx - s * 6, 16.4, cz + e * 1.6, { color: 0xf0642c }); for (let i = 0; i < 9; i++) B.add('paint', box(0.3, 0.3, 3.2), cx - s * (i * 3.3 - 7), 16.4, cz, { color: 0xffffff });
      B.add('paint', box(2.6, 2.2, 3.4), cx - s * 11, 15, cz, { color: 0xffffff }); B.add('dark', box(2.64, 1, 3.44), cx - s * 11, 15.1, cz); for (const e of [-1, 1]) B.add('dark', cyl(0.04, 0.04, 5, 5), cx - s * 14, 13.5, cz + e, {}); B.add('paint', box(1.2, 0.5, 2.6), cx - s * 14, 11, cz, { color: 0xf0c02e });
      B.add('metal', box(0.25, 9, 0.25), cx + s * 1, 20.6, cz); this.cable(V(cx + s * 1, 25, cz), V(cx - s * 19, 16.9, cz), 0.3, 0.05); this.cable(V(cx + s * 1, 25, cz), V(cx + s * 8, 16.9, cz), 0.3, 0.05);
      // 太陽光パネルを並べた浮き桟橋
      const px = s * (X + 9), pz = -s * 14; B.add('paint', box(14, 0.5, 26), px, SEA_Y + 1, pz, { color: 0xdfe5e4 }); for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { B.add('dark', box(5.9, 0.08, 3), px + (j - 0.5) * 6.6, SEA_Y + 2.3, pz + (i - 2.5) * 4.1, { rx: 0.42 }); for (let u = 0; u < 6; u++) B.add('pv', box(0.9, 0.02, 2.8), px + (j - 0.5) * 6.6 + (u - 2.5) * 0.97, SEA_Y + 2.36, pz + (i - 2.5) * 4.1 + 0.02, { rx: 0.42, color: 0x12356e }); }
      this.light(s * 13.5, s * 29.5); this.light(-s * 26, s * 24.2);
    }
    // 洋上風車
    const blade = new THREE.Shape(); blade.moveTo(-0.5, 0); blade.quadraticCurveTo(-1.5, 6, -0.25, 25); blade.lineTo(0.1, 25); blade.quadraticCurveTo(0.9, 6, 0.5, 0); const bg = new THREE.ExtrudeGeometry(blade, { depth: 0.25, bevelEnabled: false }), bm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
    [[-95, -60], [-120, 5], [-88, 75], [105, 62], [128, -12], [92, -78], [-20, -140], [45, 150], [-60, 142]].forEach(([x, z], i) => {
      B.add('paint', cyl(0.9, 1.7, 46, 14), x, SEA_Y + 23, z, { color: 0xffffff }); B.add('paint', cyl(2.3, 2.3, 5, 14), x, SEA_Y + 1.5, z, { color: 0xf0c02e }); const a = Math.atan2(-x, -z) * 0.25 + 0.5; B.add('paint', box(2, 2, 5), x, SEA_Y + 46.6, z, { ry: a, color: 0xffffff });
      const g = new THREE.Group(); g.position.set(x + Math.sin(a) * 2.9, SEA_Y + 46.6, z + Math.cos(a) * 2.9); g.rotation.y = a; const r = new THREE.Group(); g.add(r); for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(bg, bm); m.rotation.z = k * 2.0944; r.add(m); } this.group.add(g); this.anim.push(t => { r.rotation.z = t * 0.55 + i * 1.3; });
    });
    // 島影と貨物船
    for (const [x, z, r, h] of [[-250, -190, 70, 34], [-190, -235, 46, 20], [240, 210, 80, 40], [300, 120, 50, 22], [30, -330, 90, 30]]) { const g = new THREE.ConeGeometry(r, h, 24, 5), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + Math.sin(p.getX(i) * 0.13 + z) * 0.12 + Math.cos(p.getZ(i) * 0.17 + x) * 0.12; p.setXYZ(i, p.getX(i) * k, p.getY(i) * (0.8 + k * 0.2), p.getZ(i) * k); } g.computeVertexNormals(); B.add('plant', g, x, SEA_Y + h / 2 - 1, z, { color: 0x4f8a5c }); B.add('plant', cyl(r * 1.12, r * 1.2, 2, 24), x, SEA_Y + 0.3, z, { color: 0xe6d9b0 }); }
    const ship = new THREE.Group(), sb = new (this.bag.constructor)(); sb.add('paint', box(62, 7, 11), 0, 2, 0, { color: 0x1c4f74 }); sb.add('paint', box(62.2, 1.4, 11.2), 0, -1, 0, { color: 0xc23f2c }); sb.add('paint', cyl(5.5, 5.5, 7, 4), 31, 2, 0, { ry: 0, color: 0x1c4f74 }); sb.add('paint', box(7, 13, 10), -24, 11, 0, { color: 0xffffff }); for (let i = 0; i < 4; i++) sb.add('dark', box(7.1, 0.9, 9), -24, 8 + i * 2.6, 0);
    for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 2 + ((i * 3 + j) % 3); k++) sb.add('paint', box(5.9, 2.5, 2.4), -15 + i * 6.2, 6.8 + k * 2.6, (j - 1.5) * 2.5, { color: [0xd9532f, 0x2d86ad, 0xe9b22f, 0x3aa583, 0xe8ebe6, 0x8c5a9c][(i * 5 + j * 3 + k) % 6] });
    sb.build(this.mats, ship); ship.position.set(-40, SEA_Y, -165); this.group.add(ship); this.anim.push(t => { ship.position.x = ((t * 1.1 + 130) % 340) - 170; });
  }
  light(x, z) { const B = this.bag; B.add('paint', cyl(0.08, 0.13, 6.4, 10), x, 3.2, z, { color: 0xf3f5f3 }); B.add('paint', box(0.34, 0.14, 1.5), x, 6.4, z, { color: 0x3c4a54 }); const f = new THREE.PlaneGeometry(1.5, 0.9); f.translate(0.75, 0, 0); const m = new THREE.Mesh(f, new THREE.MeshStandardMaterial({ color: TEAMS[z > 0 ? 0 : 1], side: THREE.DoubleSide, roughness: 0.9 })); m.position.set(x + 0.1, 5.5, z); m.castShadow = true; this.group.add(m); this.anim.push(t => { m.rotation.y = 0.5 + Math.sin(t * 2.3 + x) * 0.22; m.scale.x = 0.94 + Math.sin(t * 5 + z) * 0.05; }); }
  buoys() { // 沖で揺れる浮標
    for (const [x, z, o] of [[46, 2, 0], [-46, -2, 2], [-17, 50, 4], [17, -50, 1]]) { const m = new THREE.Mesh(prop('buoy'), this.mats.prop); m.scale.setScalar(1.35); this.group.add(m); this.anim.push(t => { m.position.set(x, SEA_Y - 1.5 + Math.sin(t * 0.9 + o) * 0.35, z); m.rotation.set(Math.sin(t * 0.7 + o) * 0.09, o, Math.cos(t * 0.8 + o) * 0.09); }); }
  }
  gulls() {
    const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.16, 0, 0, 0.16, 0.62, 0.12, 0, 0.62, 0.12, 0, 0, 0, 0.16, 1.2, 0, 0.14], 3)); s.computeVertexNormals(); const mat = new THREE.MeshBasicMaterial({ color: 0xf4f7f8, side: THREE.DoubleSide });
    for (let i = 0; i < 9; i++) { const g = new THREE.Group(), L = new THREE.Mesh(s, mat), R = new THREE.Mesh(s, mat); R.scale.x = -1; g.add(L, R); this.group.add(g); const r = 24 + i * 5, y = 13 + (i * 7) % 11, v = (i % 2 ? 1 : -1) * (0.13 + (i % 3) * 0.02); this.anim.push(t => { const a = t * v + i * 2.1, f = Math.sin(t * 6 + i * 1.7) * (Math.sin(t * 0.5 + i) > 0 ? 0.5 : 0.08); g.position.set(Math.sin(a) * r, y + Math.sin(t * 0.4 + i) * 1.5, Math.cos(a) * r * 0.8); g.rotation.y = a + (v > 0 ? Math.PI / 2 : -Math.PI / 2); L.rotation.z = f; R.rotation.z = -f; }); }
  }
}
