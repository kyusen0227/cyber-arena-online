// ステージ「夕暮れの神社」の見た目。当たり判定は map-data.js の shrine()
import * as THREE from 'three';
import * as T from './textures.js';
import * as N from './shrine-tex.js';
import { sheet, roof, beam, ring, sag, cat, boulder, girth, lantern, wrap, Leaves } from './shrine-parts.js';
import { World, Reflection, box, V } from './world.js';
const { rnd, reseed, SIGNS } = T;

// 光は西からの低い日差し。空に見える太陽は、景色のためにもう少し低く描く
const SUN = V(-0.86, 0.43, 0.2).normalize(), DISC = V(-0.955, 0.15, 0.25).normalize(), HAZE = new THREE.Color(0xb98478);
const RED = 0xd2401c, INK = 0x1d1816, GOLD = 0xe3a93f, OAK = 0xd9a878, PINE = 0x94684a, MOSS = [0.5, 0.62, 0.26], PAPER = 0xfff6e6, STRAW = new THREE.Color(1.15, 1.08, 0.98), LIT = 0xffa552, PLASTER = 0xe9dfcb, STONE = new THREE.Color(1.12, 1.1, 1.06);
const TEAMS = [0x39b6ee, 0xff6a44], POND = { x: 12, z: 11, y: 0.045 }, PI = Math.PI;
// 丸い物の角の数。画質「軽い」では少し減らす
let fine = 1; const cut = n => Math.max(Math.min(n, 5), Math.round(n * fine));
const cyl = (a, b, h, n = 10, open = false) => new THREE.CylinderGeometry(a, b, h, cut(n), 1, open), ball = (r, n = 10) => new THREE.SphereGeometry(r, cut(n), Math.round(cut(n) * 0.7));
// 向き ry の部品を並べるときの位置。a=横 b=手前
const place = (x, z, ry) => { const c = Math.cos(ry), s = Math.sin(ry); return (a, b = 0) => [x + a * c + b * s, z - a * s + b * c]; };
// 文字の画像の中の白い点を指させる。光や布は、白を頂点の色で染める
const dot = g => { const s = SIGNS.j_white, uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (s.u0 + s.u1) / 2, (s.v0 + s.v1) / 2); return g; };
const fr = v => v - Math.floor(v), hash = (i, j) => fr(Math.sin(i * 127.1 + j * 311.7) * 43758.5), noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, e = y - j, a = f * f * (3 - 2 * f), b = e * e * (3 - 2 * e); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), sat = v => Math.max(0, Math.min(1, v));
const fm = new THREE.Matrix4(), fv = new THREE.Matrix4(), fu = new THREE.Frustum(), pool = new THREE.Box3(V(-POND.x, 0, -POND.z), V(POND.x, POND.y, POND.z));
const mossy = (k = 1) => (x, y, z, nx, ny) => { const m = sat((0.35 + 0.65 * ny) * k * sat(noise(x * 0.9 + 3, z * 0.9 + y * 0.7) * 2.2 - 0.7)); return mix([1, 1, 1], MOSS, m); }; // 上を向いた面に苔を付ける

const wash = (x, y, z) => { const q = 0.86 + 0.14 * noise(x * 1.3 + z * 1.1, y * 1.4) - 0.1 * sat(noise(x * 3 + z * 3, y * 0.5) * 2 - 1.1); return [q, q * 0.985, q * 0.95]; }; // しっくいの汚れ

// 空、雲海、水面で同じ色を使うので、式を共有する
const SKY = `float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.;a*=.5;}return s;}
  float west(vec2 q){return pow(max(.5+.5*dot(normalize(q+1e-4),normalize(vec2(${DISC.x.toFixed(4)},${DISC.z.toFixed(4)}))),0.),1.7);}
  vec3 air(vec3 q){float y=abs(q.y),w=west(q.xz);vec3 a=mix(vec3(.47,.31,.42),vec3(1.28,.55,.19),w),b=mix(vec3(.27,.22,.44),vec3(.88,.33,.27),w),c=mix(vec3(.045,.07,.24),vec3(.09,.09,.30),w);return mix(mix(a,b,smoothstep(0.,.17,y)),c,smoothstep(.12,.74,y));}`;
function skyMesh() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: 0 }, sun: { value: DISC } },
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}', // いちばん奥に置く
    fragmentShader: `varying vec3 d;uniform float t;uniform vec3 sun;${SKY}
      void main(){vec3 q=normalize(d);q.y=abs(q.y);vec3 c=air(q);float s=max(dot(q,sun),0.),w=west(q.xz); // 下半分は、池に映る空
        c+=vec3(1.,.46,.14)*(pow(s,10.)*.34+pow(s,70.)*.5);
        vec2 uv=q.xz/(q.y+.14);uv=vec2(dot(uv,vec2(.25,.97)),dot(uv,vec2(-.97,.25)))*vec2(.55,1.25)+vec2(t*.005,0.);float a=fb(uv),b=fb(uv+vec2(.02,.20)),k=smoothstep(.44,.78,a)*smoothstep(.01,.12,q.y);
        vec3 cl=mix(vec3(.30,.21,.38),mix(vec3(.78,.42,.46),vec3(1.9,.78,.34),w),clamp(.42+(a-b)*3.2,0.,1.));c=mix(c,cl,k*(.9-.45*smoothstep(.35,.9,q.y)));
        float st=step(.9978,h(floor(q.xz/(q.y+.3)*150.)))*smoothstep(.4,.85,q.y)*(1.-k);c+=st*.55;
        vec3 mo=normalize(vec3(.80,.36,-.34));float md=dot(q,mo);c=mix(c,vec3(.86,.78,.72)*(.72+.34*fb(q.zy*46.)),smoothstep(.99885,.99905,md)*.86);c+=vec3(.34,.30,.40)*pow(max(md,0.),260.)*.5;
        c+=vec3(16.,8.2,3.)*smoothstep(.99915,.9996,s);gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  m.frustumCulled = false; m.renderOrder = 10; return m; // 最後に描き、手前に何かある所は塗らない
}
// 崖の下に広がる雲海
function cloudSea() {
  const g = new THREE.PlaneGeometry(1400, 1400); g.rotateX(-PI / 2);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { t: { value: 0 } }, vertexShader: 'varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
    fragmentShader: `varying vec3 w;uniform float t;${SKY}
      void main(){vec3 v=w-cameraPosition;float L=length(v);v/=L;vec2 p=w.xz*.016+vec2(t*.008,t*.003);float a=fb(p),b=fb(p+vec2(${(DISC.x * 0.16).toFixed(3)},${(DISC.z * 0.16).toFixed(3)}));float e=west(v.xz);
        vec3 c=mix(vec3(.34,.24,.40),mix(vec3(.86,.56,.58),vec3(1.5,.80,.46),e),clamp(.5+(a-b)*3.6,0.,1.))*(.72+.5*a);
        c=mix(c,air(vec3(v.x,0.,v.z)),1.-exp(-pow(L*.0042,2.)));gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  m.position.y = -9; m.frustumCulled = false; m.renderOrder = 9; return m;
}
// 池の水面。高い画質では実際の景色を、ほかでは水面の下に置いた「逆さの景色」を透かして見せる
function waterMesh(refl) {
  const g = new THREE.PlaneGeometry(POND.x * 2, POND.z * 2); g.rotateX(-PI / 2);
  const U = { t: { value: 0 }, uOn: { value: 0 }, sun: { value: DISC }, tRefl: { value: refl.target.texture }, mRefl: { value: refl.matrix }, tBed: { value: null }, rip: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -99, 0)) } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, premultipliedAlpha: true, depthWrite: true, uniforms: U,
    vertexShader: 'varying vec3 w;varying vec4 r;uniform mat4 mRefl;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;r=mRefl*q;gl_Position=projectionMatrix*viewMatrix*q;}',
    fragmentShader: `varying vec3 w;varying vec4 r;uniform float t,uOn;uniform vec3 sun;uniform sampler2D tRefl,tBed;uniform vec4 rip[6];
      vec2 wv(vec2 p,vec2 d,float f,float s){return d*cos(dot(p,d)*f+t*s);}
      void main(){vec3 v=cameraPosition-w;float L=length(v);v/=L;vec2 p=w.xz;
        vec2 g=(wv(p,vec2(.8,.6),1.9,1.1)+wv(p,vec2(-.5,.87),2.7,-1.3))*.012+(wv(p,vec2(.2,.98),6.1,2.1)+wv(p,vec2(.95,-.3),7.3,-1.7)+wv(p,vec2(-.7,-.7),9.7,2.6))*.010/(1.+L*.05);
        for(int i=0;i<6;i++){vec2 q=p-rip[i].xy;float a=t-rip[i].z;if(a<2.4){float d=length(q),e=d-a*1.35;g+=q/max(d,.02)*sin(e*24.)*exp(-a*1.9)*smoothstep(.34,.0,abs(e))*rip[i].w;}} // 足もとの波紋
        vec3 k=normalize(vec3(-g.x,1.,-g.y));float f=.16+.84*pow(1.-clamp(dot(v,k),0.,1.),3.);
        vec3 bed=texture2D(tBed,(p-v.xz/max(v.y,.2)*.2)/2.5+g*.12).rgb*vec3(.30,.34,.30)*(.75+.25*cos(p.x*.7)*cos(p.y*.6));
        vec3 c;float a;if(uOn>.5){vec2 uv=r.xy/r.w+g*.75/(1.+L*.06);c=mix(bed,texture2D(tRefl,clamp(uv,.002,.998)).rgb,f);a=1.;}else{a=1.-f;c=bed*a;}
        vec3 o=reflect(-v,normalize(vec3(-g.x*2.2,1.,-g.y*2.2)));float s=max(dot(o,sun),0.);c+=vec3(1.,.52,.2)*(pow(s,420.)*6.+pow(s,40.)*.22);
        gl_FragColor=vec4(c,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  m.position.y = POND.y; m.renderOrder = -1; m.userData.U = U; return m;
}

export class ShrineWorld extends World {
  build(renderer, solids) {
    this.look = { dusk: true, env: 0.85, exposure: 1.02, bloom: 0.3, threshold: 1.05, vig: 0.42, sun: 0xffb070, sunK: 2.9, sky: 0xb4a8ec, ground: 0x8a6450, skyK: 1.15, menu: [17, 9.5, 21], pond: [POND.x, POND.z], edge: [1, 0.68, 0.36], grime: 0x5c6234, air: [0.98, 0.76, 0.68] };
    this.fog = new THREE.FogExp2(HAZE, 0.0058); this.sky = skyMesh(); this.clouds = cloudSea(); this.refl = new Reflection(POND.y); this.water = waterMesh(this.refl); this.group.add(this.sky, this.clouds, this.water); this.U = { t: { value: 0 } }; this.leaf = new Leaves(); this.ri = 0;
    fine = T.brush.px(100) < 100 ? 0.7 : 1; this.bag.face = true; this.materials(); reseed(20270); this.water.userData.U.tBed.value = this.mats.gravel.map; this.env(renderer); this.lights();
    for (const b of solids) if (!b.air) this.solid(b);
    for (const s of [1, -1]) { this.torii(0, s * 19, 0, 10.4, 7.2, 0.4, s > 0 ? PI : 0, 1); this.torii(-9.8 * s, 4.6 * s, 0, 4.8, 7, 0.35, s > 0 ? -PI / 2 : PI / 2, 1); [6, 7.5, 9, 10.5, 13.5, 15, 16.5, 18].forEach((z, i) => this.torii(20 * s, z * s, 0, 3.6, 3.5, 0.13, s > 0 ? PI : 0, 0, i)); this.stilts(s); this.garden(s); this.honden(s); }
    this.ground(); this.outside(); this.edges();
    this.shishi(); const L = this.leaf.geo(); this.bag.m.set('leaf', [L]); this.mirror(); this.bag.build(this.mats, this.group); this.koi(); this.falling();
  }
  materials() {
    const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), off = m => { m.userData.noCast = true; return m; }, glow = m => { m.userData.glow = true; return m; }, atlas = N.shrineSigns();
    const leaf = std({ map: N.leaves(), roughness: 0.75, side: THREE.DoubleSide, alphaTest: 0.42, envMapIntensity: 0.5 }), U = this.U;
    // 葉。風でゆれ、逆光で透ける。遠くでも葉が痩せないよう、縮小した絵ほど濃くする
    leaf.onBeforeCompile = leaf.userData.hook = s => {
      s.uniforms.uT = U.t; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat sw=smoothstep(2.5,7.,position.y);transformed.x+=sin(uT*1.4+position.x*.6+position.z*.9)*.07*sw;transformed.z+=cos(uT*1.1+position.x*.8-position.y*.7)*.06*sw;');
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb/=max(sampledDiffuseColor.a,.3);{vec2 g=fwidth(vMapUv)*vec2(768.,512.);diffuseColor.a*=1.+max(0.,log2(g.x*g.y)*.5)*.28;}')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#if NUM_DIR_LIGHTS>0\ntotalEmissiveRadiance+=diffuseColor.rgb*directionalLights[0].color*(.05+.26*pow(max(dot(-normalize(vViewPosition),directionalLights[0].direction),0.),3.));\n#endif');
    };
    this.mats = {
      stone: std({ ...N.granite() }), ishi: std({ ...N.ishigaki() }), wood: std({ ...N.planks() }), tile: std({ ...N.copper(), metalness: 0.15 }), gravel: std({ ...N.gravel() }), lac: std({ roughness: 0.44 }), gold: std({ roughness: 0.3, metalness: 0.9 }), ishidatami: std({ ...N.ishidatami() }), leaf,
      sign: off(std({ map: atlas, roughness: 0.7, side: THREE.DoubleSide, alphaTest: 0.4, polygonOffset: true, polygonOffsetFactor: -1 })), glow: glow(new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true })),
      holo: glow(new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true })),
      far: glow(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })),
    };
  }
  env(renderer) { const s = new THREE.Scene(); s.add(skyMesh()); const g = new THREE.Mesh(new THREE.CircleGeometry(90, 24), new THREE.MeshBasicMaterial({ color: 0x5a4438 })); g.rotation.x = -PI / 2; g.position.y = -4; s.add(g); this.setEnv(renderer, s); }
  lights() {
    const sun = this.sun = new THREE.DirectionalLight(0xffa05a, 4.2); sun.position.copy(SUN).multiplyScalar(70);
    Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 44, bottom: -44, near: 5, far: 150 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05; sun.shadow.intensity = 0.92;
    this.group.add(sun, sun.target, new THREE.HemisphereLight(0xb7b2dc, 0xa67c5c, 1.7));
    this.lamps = [[0xffa858, 26, 15, -23, 5.2, 12], [0xffa858, 26, 15, 23, 5.2, -12]].map(([c, k, d, x, y, z]) => { const l = new THREE.PointLight(c, k, d, 1.7); l.position.set(x, y, z); this.group.add(l); return l; }); // 拝殿の中の明かり
  }

  // 部品を置く短い書き方。L=塗り、S=石、W=木、G=光、K=文字や布
  L(w, h, d, x, y, z, color, o) { this.bag.add('lac', box(w, h, d), x, y, z, { color, ...o }); }
  S(w, h, d, x, y, z, color = STONE, o) { this.bag.add('stone', box(w, h, d), x, y, z, { uv: 2, color, ...o }); }
  W(w, h, d, x, y, z, color = OAK, o) { this.bag.add('wood', box(w, h, d), x, y, z, { uv: 2, color, along: w > h && w > d * 1.5 ? 'x' : d > h && d > w * 1.5 ? 'z' : undefined, ...o }); }
  P(w, h, d, x, y, z, o) { this.bag.add('lac', box(w, h, d, 2, 3, 2), x, y, z, { color: PLASTER, tint: wash, ...o }); } // しっくいの壁
  G(geo, x, y, z, c, k = 1.6, o) { this.bag.add('glow', dot(geo), x, y, z, { color: new THREE.Color(c).multiplyScalar(k), ...o }); }
  K(id, h, x, y, z, ry, o = {}) { const s = SIGNS[id], g = new THREE.PlaneGeometry(o.w || h * s.a, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? s.u1 : s.u0, uv.getY(i) ? s.v1 : s.v0); this.bag.add(o.mat || 'sign', g, x, y, z, { ry, rx: o.rx, rz: o.rz, color: o.color }); }
  cloth(geo, x, y, z, color = PAPER, o) { this.bag.add('sign', dot(geo), x, y, z, { color, ...o }); }
  pool(x, y, z, r, c = LIT, k = 0.5) { this.K('j_glow', r * 2, x, y, z, 0, { rx: -PI / 2, mat: 'holo', color: new THREE.Color(c).multiplyScalar(k) }); } // 明かりの下の床を照らす光
  halo(x, y, z, r, c = LIT, k = 0.35) { for (const ry of [0, PI / 2]) this.K('j_glow', r * 2, x, y, z, ry, { mat: 'holo', color: new THREE.Color(c).multiplyScalar(k) }); }
  shide(x, y, z, ry, k = 1) { const g = new THREE.BufferGeometry(), P = [], w = 0.11 * k, h = 0.15 * k; for (let i = 0; i < 4; i++) { const a = (i % 2 ? 0.045 : -0.045) * k, t = -i * h; P.push(a - w / 2, t, 0, a + w / 2, t, 0, a + w / 2, t - h, 0, a - w / 2, t, 0, a + w / 2, t - h, 0, a - w / 2, t - h, 0); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.computeVertexNormals(); this.cloth(g, x, y, z, 0xffffff, { ry }); }
  chochin(x, y, z, i, r = 0.2, ry = 0, k = 1.45) { for (const g of lantern(r, r * 1.3, SIGNS['j_ton' + i], r > 0.3 ? 7 : 4, r > 0.3 ? 6 : 4)) this.bag.add('glow', g, x, y, z, { ry, color: new THREE.Color(k, k * 0.92, k * 0.86) }); for (const s of [-1, 1]) this.bag.add('lac', cyl(r * 0.5, r * 0.5, r * 0.24, 6), x, y + s * r * 1.34, z, { color: INK }); }
  cord(a, b, drop, r = 0.018, n = 10) { const at = []; for (let i = 0; i <= n; i++) { const u = i / n; at.push(a.clone().lerp(b, u).setY(a.y + (b.y - a.y) * u - drop * 4 * u * (1 - u))); } this.bag.add('lac', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at), n, r, 4), 0, 0, 0, { color: INK }); return at; }
  hat(r, x, y, z, ry, { color, trim = RED, eave = PINE } = {}) { const B = this.bag; for (const g of r.top) B.add('tile', g, x, y, z, { ry, color }); for (const g of r.under) B.add('wood', g, x, y, z, { ry, color: eave }); for (const g of r.band) B.add('lac', g, x, y, z, { ry, color: trim }); for (const g of r.gable) B.add('lac', g, x, y, z, { ry, color: 0xefe2cc }); }
  ridge(L, x, y, z, ry, k = 1) { // 棟の飾り。千木と鰹木
    const B = this.bag, at = place(x, z, ry), P = (a, b) => at(a, b); B.add('lac', box(L, 0.34 * k, 0.42 * k), x, y + 0.1 * k, z, { ry, color: 0x3a4a44 }); B.add('gold', box(L + 0.06, 0.07 * k, 0.5 * k), x, y + 0.29 * k, z, { ry, color: GOLD });
    for (const e of [-1, 1]) { const [px, pz] = P(e * (L / 2 - 0.1 * k)); for (const q of [-1, 1]) B.add('lac', box(0.13 * k, 1.9 * k, 0.17 * k), px, y + 0.75 * k, pz, { ry, rx: q * 0.62, color: RED }); B.add('gold', box(0.16 * k, 0.5 * k, 0.56 * k), px, y + 0.12 * k, pz, { ry, color: GOLD }); }
    for (let i = 0, n = Math.max(3, Math.round(L / 1.5 / k) | 1); i < n; i++) { const [px, pz] = P((i - (n - 1) / 2) * (L - 1.1 * k) / n); B.add('lac', cyl(0.14 * k, 0.14 * k, 1.15 * k, 8), px, y + 0.44 * k, pz, { ry: ry + PI / 2, rz: PI / 2, color: RED }); }
  }

  torii(x, z, y, span, H, r, ry, big, i = 0) {
    const B = this.bag, at = place(x, z, ry), n = big ? 16 : 8, L = span + r * 2 + H * (big ? 0.42 : 0.3), X = span / 2;
    for (const s of [-1, 1]) { const [px, pz] = at(s * X); B.add('lac', cyl(r * 0.9, r, H, n, true), px, y + H / 2, pz, { color: RED }); B.add('lac', cyl(r * 1.16, r * 1.2, H * 0.085, n, !big), px, y + H * 0.0425, pz, { color: INK }); if (big) { B.add('stone', cyl(r * 1.5, r * 1.7, 0.16, n), px, y + 0.08, pz, { uv: 2, color: STONE }); B.add('gold', cyl(r * 1.03, r * 1.03, 0.07, n), px, y + H * 0.1, pz, { color: GOLD }); } }
    const nu = H * (big ? 0.755 : 0.84), kh = H * (big ? 0.058 : 0.05), [cx, cz] = at(0);
    B.add('lac', box(span + r * 2 + H * 0.17, r * 1.05, r * 0.72), cx, y + nu, cz, { ry, color: RED }); // 貫
    B.add('lac', beam(L * 0.95, kh * 1.1, r * 1.7, H * 0.045, big ? 12 : 4), cx, y + H - kh * 0.35, cz, { ry, color: RED }); B.add('lac', beam(L, kh, r * 2.3, H * 0.05, big ? 12 : 4), cx, y + H + kh * 0.7, cz, { ry, color: INK }); // 島木と笠木
    if (!big) { for (const s of [-1, 1]) { const [px, pz] = at(s * X), g = wrap(r * 1.02, 2.1, SIGNS['j_hashira' + (i * 2 + (s > 0)) % 3], 1.9); for (const q of [0, PI]) B.add('sign', g, px, y + 1.62, pz, { ry: ry + q }); } return; }
    for (const s of [-1, 1]) for (const e of [-1, 1]) { const [px, pz] = at(s * X + e * r * 1.35); B.add('lac', box(r * 0.5, r * 0.42, r * 0.95), px, y + nu + r * 0.62, pz, { ry, color: INK }); } // 楔
    B.add('lac', box(r * 1.5, H - nu - kh, r * 0.6), cx, y + (H + nu) / 2 - kh * 0.5, cz, { ry, color: RED }); const gh = H * 0.17; for (const s of [1, -1]) { const [px, pz] = at(0, s * (r * 0.75)); B.add('gold', box(gh * 0.78, gh * 1.06, 0.08), px, y + (H + nu) / 2, pz, { ry, color: GOLD }); const [qx, qz] = at(0, s * (r * 0.75 + 0.05)); this.K('j_gaku', gh, qx, y + (H + nu) / 2, qz, ry + (s > 0 ? 0 : PI)); }
    if (span > 8) { B.add('sign', sag(span - r * 2, 0.26, 0.5, SIGNS.j_nawa), cx, y + nu - 0.5, cz, { ry, color: STRAW }); for (const a of [-3.6, -1.8, 0, 1.8, 3.6]) { const [px, pz] = at(a, -0.28), w = a / (span / 2); this.shide(px, y + nu - 0.62 - 0.5 * (1 - w * w), pz, ry, 1.7); } }
  }
  solid(b) {
    const B = this.bag, { k, w, h, d, x, y, z } = b, top = b.y1, bot = b.y0, s = z > 0 ? 1 : -1, L = (...a) => this.L(...a), S = (...a) => this.S(...a), W = (...a) => this.W(...a), long = w > d;
    if (k === 'stage') {
      W(w, 0.16, d, x, top - 0.08, z, 0xe6b98a); L(w - 0.6, 0.9, d - 0.6, x, 0.45, z, INK); for (const q of [-1, 1]) { L(w + 0.1, 0.2, 0.16, x, top - 0.13, q * (d / 2 - 0.02), RED); L(0.16, 0.2, d + 0.1, q * (w / 2 - 0.02), top - 0.13, z, RED); this.G(box(w - 0.5, 0.035, 0.03), x, top - 0.27, q * (d / 2 + 0.02), LIT, 2.2); this.G(box(0.03, 0.035, d - 0.5), q * (w / 2 + 0.02), top - 0.27, z, LIT, 2.2); for (const e of [-1, 1]) B.add('gold', box(0.3, 0.24, 0.3), q * (w / 2 - 0.06), top - 0.13, e * (d / 2 - 0.06), { color: GOLD }); }
    } else if (k === 'sstep') { W(w, h, d, x, y, z, 0xc89262); const q = long ? Math.sign(z) : Math.sign(x); if (long) L(w + 0.02, 0.07, 0.07, x, top - 0.03, z + q * (d / 2 - 0.02), RED); else L(0.07, 0.07, d + 0.02, x + q * (w / 2 - 0.02), top - 0.03, z, RED); }
    else if (k === 'rock') this.kaname(b);
    else if (k === 'koran' || k === 'rail') this.railing(b);
    else if (k === 'terrace') { const f = -s; B.add('ishi', sheet(26, 1, (u, v) => [(u - 0.5) * w, bot + (1 - v) * (h - 0.2), 0]), x, 0, z + f * d / 2, { uv: 4, ry: f > 0 ? 0 : PI, color: new THREE.Color(1.5, 1.44, 1.34), tint: (X, Y, Z) => mix([1, 1, 1], MOSS, sat(1 - Y * 1.3) * 0.5 + sat(noise(X * 0.5, Y * 2) * 2 - 1.1) * 0.5) }); S(w, 0.24, 0.6, x, top - 0.11, z + f * (d / 2 - 0.27), STONE, { tint: mossy(0.5) }); }
    else if (k === 'step') { S(w, 0.5, d, x, top - 0.25, z, STONE, { tint: mossy(0.35) }); if (h > 0.6) S(w, h - 0.5, d - 0.02, x, (h - 0.5) / 2, z, STONE); B.add('stone', box(w + 0.02, 0.09, 0.1), x, top - 0.04, z - s * (d / 2 - 0.03), { uv: 2, color: new THREE.Color(1.4, 1.37, 1.3) }); }
    else if (k === 'tama') { // 玉垣。石の柱を並べ、後ろを板石でふさぐ
      const n = Math.round(w / 0.44); S(w, 0.24, d, x, bot + 0.12, z, STONE, { tint: mossy(0.8) }); S(w, 0.6, 0.12, x, bot + 0.5, z, new THREE.Color(0.8, 0.78, 0.74)); S(w, 0.13, d * 0.62, x, bot + 0.82, z); for (let i = 0; i < n; i++) { const px = x - w / 2 + (i + 0.5) * w / n; S(0.2, h - 0.04, 0.24, px, bot + h / 2 - 0.02, z, STONE, { tint: mossy(0.4) }); }
    } else if (k === 'koma') {
      const f = s > 0 ? PI : 0, C = new THREE.Color(1.3, 1.27, 1.2); S(w, 0.24, d, x, 0.12, z, STONE, { tint: mossy(1) }); S(w - 0.24, 0.6, d - 0.3, x, 0.54, z, STONE, { tint: mossy(0.5) }); S(w - 0.1, 0.14, d - 0.14, x, 0.91, z, STONE);
      const at = place(x, z, f); for (const [g, a, e, c, r] of cat(0.93)) { const [px, pz] = at(a, c); B.add('stone', g, px, 0.98 + e, pz, { ry: f + (r.ry || 0), rx: r.rx, rz: r.rz, uv: 2, color: C, tint: mossy(0.25) }); }
      const [bx, bz] = at(0, 0.235); B.add('lac', ball(0.19, 10), bx, 1.58, bz, { ry: f, rx: -0.3, color: RED }); const [gx, gz] = at(0, 0.42); B.add('gold', ball(0.055, 8), gx, 1.68, gz, { color: GOLD }); for (const q of [-1, 1]) { const [ex, ez] = at(q * 0.12, 0.345); this.G(ball(0.035, 6), ex, 1.98, ez, TEAMS[s > 0 ? 0 : 1], 3); } // 前掛け、鈴、光る目
    } else if (k === 'wall') {
      S(w, 0.34, d + 0.08, x, bot + 0.17, z, STONE, { tint: mossy(0.8) }); this.P(w - 0.04, 1.75, d - 0.14, x, bot + 1.2, z); for (let i = 0; i < 4; i++) W(0.2, 1.75, d - 0.06, x - w / 2 + 0.1 + i * (w - 0.2) / 3, bot + 1.2, z, PINE); W(w, 0.16, d - 0.02, x, bot + 1.95, z, PINE); for (const q of [-1, 1]) L(w - 0.2, 0.05, 0.02, x, bot + 1.5, z + q * (d / 2 - 0.065), 0x8a6a50); this.cap(w + 0.3, d + 0.66, 0.42, x, bot + 2.06, z);
    } else if (k === 'office') this.office(b);
    else if (k === 'basin') {
      S(w, h - 0.16, d, x, bot + (h - 0.16) / 2, z, STONE, { tint: mossy(1.1) }); for (const q of [-1, 1]) { S(w, 0.18, 0.2, x, top - 0.09, z + q * (d / 2 - 0.1), STONE, { tint: mossy(0.8) }); S(0.2, 0.18, d - 0.4, x + q * (w / 2 - 0.1), top - 0.09, z, STONE); } L(w - 0.4, 0.02, d - 0.4, x, top - 0.1, z, 0x27424a); this.K('j_glow', 1.5, x, top - 0.08, z, 0, { rx: -PI / 2, mat: 'holo', color: new THREE.Color(0.1, 0.4, 0.5) });
      B.add('lac', cyl(0.06, 0.06, d + 0.3, 8), x, top + 0.1, z, { rx: PI / 2, color: 0x7f9a4a }); for (const q of [-0.5, 0, 0.5]) { B.add('lac', cyl(0.015, 0.015, 0.8, 5), x + q, top + 0.18, z + 0.1, { rx: PI / 2 - 0.1, color: OAK }); B.add('lac', cyl(0.07, 0.06, 0.1, 8), x + q, top + 0.15, z - 0.34, { color: OAK }); }
    } else if (k === 'ki') this.maple(x, bot, z, 1);
    else if (k === 'deck') {
      W(w, h - 0.1, d, x, y + 0.05, z, 0xdfae7e); const n = Math.round(d / 2); for (let i = 0; i <= n; i++) W(w + 0.24, 0.24, 0.2, x, bot - 0.02, z - d / 2 + 0.12 + i * (d - 0.24) / n, PINE); for (const q of [-1, 1]) { W(0.16, 0.3, d + 0.02, x + q * (w / 2 + 0.01), bot + 0.12, z, PINE); W(w + 0.02, 0.3, 0.16, x, bot + 0.12, z + q * (d / 2 + 0.01), PINE); }
    } else if (k === 'post') { W(w, h, d, x, y, z, PINE); S(w + 0.3, 0.16, d + 0.3, x, 0.08, z, STONE); }
    else if (k === 'kstep') { W(w, 0.12, d + 0.03, x, top - 0.06, z, 0xd9a878); W(w - 0.12, h - 0.12, d - 0.04, x, (h - 0.12) / 2, z, 0x6a4630); L(w + 0.02, 0.05, 0.05, x, top - 0.02, z - s * (d / 2), RED); }
    else if (k === 'bridge') this.hump(b);
    else if (k === 'hwall') {
      const H = h - 0.02, W1 = long ? w - 0.3 : 0.16, D1 = long ? 0.16 : d - 0.3; this.P(W1, H, D1, x, y, z); for (const q of [-1, 1]) { const px = x + (long ? q * (w / 2 - 0.15) : 0), pz = z + (long ? 0 : q * (d / 2 - 0.15)); B.add('lac', cyl(0.15, 0.15, H, 10, true), px, y, pz, { color: RED }); B.add('gold', cyl(0.16, 0.16, 0.09, 10, true), px, bot + 0.3, pz, { color: GOLD }); }
      for (const [yy, hh] of [[bot + 0.12, 0.24], [bot + 0.95, 0.1], [top - 0.5, 0.14], [top - 0.12, 0.22]]) L(long ? W1 : 0.24, hh, long ? 0.24 : D1, x, yy, z, RED); const n = Math.floor(((long ? w : d) - 0.5) / 0.13); for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 0.13; L(long ? 0.05 : 0.22, 1.28, long ? 0.22 : 0.05, x + (long ? o : 0), bot + 1.72, z + (long ? 0 : o), 0x3f7a62); } // 緑の連子窓
    } else if (k === 'sill') { this.P(w, h - 0.1, 0.16, x, y - 0.05, z); L(w, 0.12, d, x, top - 0.06, z, RED); L(w, 0.2, 0.24, x, bot + 0.1, z, RED); for (const q of [-1, 0, 1]) { B.add('lac', cyl(0.15, 0.15, 3, 10, true), x + q * (w / 2 - 0.15), bot + 1.5, z, { color: RED }); B.add('gold', cyl(0.16, 0.16, 0.09, 10, true), x + q * (w / 2 - 0.15), bot + 0.3, z, { color: GOLD }); } L(w, 0.24, 0.24, x, bot + 2.86, z, RED); }
    else if (k === 'eave') { if (h < 0.6) this.haiden(b); }
    else if (k === 'saisen') { W(w, h - 0.12, d, x, y - 0.06, z, 0x8a5a38); for (const q of [-1, 1]) { L(0.1, h, d + 0.04, x + q * (w / 2 - 0.05), y, z, INK); L(w, 0.1, 0.08, x, top - 0.05, z + q * (d / 2 - 0.02), INK); this.K('j_mon', 0.52, x, y, z + q * (d / 2 + 0.012), q > 0 ? 0 : PI, { color: GOLD }); } for (let i = 0; i < 9; i++) L(0.07, 0.07, d - 0.1, x - w / 2 + 0.2 + i * (w - 0.4) / 8, top - 0.08, z, 0x5a3a26); }
    else if (k === 'take') this.bamboo(x, z, h, 6);
    else if (k === 'iwa') this.boulder(x, 0, z, w * 0.6, h * 0.6, d * 0.6, 1);
    else if (k === 'toro') this.toro(x, 0, z, 1); else if (k === 'ema') this.ema(b); else if (k === 'yatai') this.yatai(b); else if (k === 'taru') this.taru(b);
  }
  cap(w, d, h, x, y, z, ry = 0) { // 塀の上の小さな屋根
    const B = this.bag, L = ry ? { ry } : {}; for (const s of [1, -1]) { B.add('tile', sheet(1, 4, (u, v) => [(u - 0.5) * w, h * (0.5 * (1 - v) + 0.5 * (1 - v) ** 2), s * v * d / 2, u * w / 2, v * d / 4], s < 0), x, y, z, L); B.add('lac', sheet(1, 1, (u, v) => [(u - 0.5) * w, -v * 0.09, s * d / 2], s < 0), x, y, z, { ...L, color: INK }); } B.add('wood', box(w - 0.1, 0.05, d - 0.08), x, y - 0.06, z, { ...L, uv: 2, color: PINE }); B.add('lac', cyl(0.085, 0.085, w + 0.06, 7), x, y + h + 0.03, z, { ry, rz: PI / 2, color: 0x3a4a44 });
    const at = place(x, z, ry); for (const s of [1, -1]) { const [px, pz] = at(s * (w / 2 - 0.02)); B.add('lac', sheet(8, 1, (u, v) => { const a = Math.abs(u * 2 - 1); return [0, (1 - v) * h * (0.5 * (1 - a) + 0.5 * (1 - a) ** 2), (u * 2 - 1) * d / 2]; }, s > 0), px, y, pz, { ry, color: 0xe9dcc4 }); }
  }
  railing(b) { // 朱塗りの高欄。板を張ってあり、弾は通らない
    const B = this.bag, { w, h, d, x, z } = b, bot = b.y0, long = w > d, len = Math.max(w, d), t = b.k === 'koran' ? 0.26 : 0.12, n = Math.max(1, Math.round(len / 1.7)), bar = (H, D, yy, c, o = 0) => this.L(long ? len + o : D, H, long ? D : len + o, x, yy, z, c);
    this.W(long ? len : t * 0.5, h * 0.52, long ? t * 0.5 : len, x, bot + h * 0.36, z, 0x9a6a48); bar(0.11, t + 0.05, bot + 0.08, RED); bar(0.09, t, bot + h * 0.64, RED); B.add('lac', cyl(0.06, 0.06, len + 0.16, 7), x, b.y1 - 0.05, z, { [long ? 'rz' : 'rx']: PI / 2, color: RED });
    for (let i = 0; i <= n; i++) { const o = (i / n - 0.5) * (len - 0.1), px = x + (long ? o : 0), pz = z + (long ? 0 : o), end = i === 0 || i === n; this.L(0.1, h - 0.06, 0.1, px, bot + h / 2 - 0.03, pz, RED); if (end) { B.add('lac', cyl(0.085, 0.085, h, 8, true), px, bot + h / 2, pz, { color: RED }); B.add('gold', cyl(0.092, 0.092, 0.08, 8, true), px, bot + h * 0.82, pz, { color: GOLD }); const g = ball(0.088, 7); g.scale(1, 1.2, 1); B.add('gold', g, px, b.y1 + 0.03, pz, { color: GOLD }); } }
  }
  kaname({ x, z, h, y0 }) { // 中央の要石。しめ縄と紙垂を巻き、まわりに光るお札が浮く
    const B = this.bag, g = boulder(1.38, h * 0.6, 1.38, 6, 0.84), y = h * 0.5, R = girth(g, y); B.add('stone', g, x, y0, z, { uv: 2.2, color: new THREE.Color(0.9, 0.88, 0.84), tint: mossy(1) }); B.add('sign', ring(t => R(t) + 0.06, 0.16, SIGNS.j_nawa), x, y0 + y, z, { color: STRAW }); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + 0.2, r = R(a) + 0.24; this.shide(x + Math.cos(a) * r, y0 + y - 0.1, z + Math.sin(a) * r, PI / 2 - a, 1.25); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; this.K('j_fuda' + i % 3, 0.95, x + Math.sin(a) * 1.75, y0 + 2.75 + (i % 2) * 0.34, z + Math.cos(a) * 1.75, a, { mat: 'holo', color: new THREE.Color(0.9, 1.1, 1.2) }); } this.pool(x, y0 + 0.02, z, 4.6, 0x3fd0e8, 0.34);
  }
  boulder(x, y, z, a, b, c, moss = 1, q = 4) { this.bag.add('stone', boulder(a, b, c, q), x, y, z, { ry: rnd(0, 6), uv: 2.2, color: new THREE.Color(0.9, 0.88, 0.84), tint: mossy(moss * 1.5) }); }
  toro(x, y, z, k = 1) { // 石灯籠
    const B = this.bag, c = (a, b, h, n, yy, o) => B.add('stone', cyl(a * k, b * k, h * k, n), x, y + yy * k, z, { uv: 2, color: STONE, tint: mossy(0.7), ...o });
    c(0.38, 0.45, 0.24, 6, 0.12); c(0.15, 0.2, 0.9, 8, 0.69); c(0.2, 0.2, 0.08, 8, 0.7); c(0.37, 0.22, 0.17, 6, 1.22); c(0.1, 0.5, 0.28, 6, 1.84); c(0.42, 0.5, 0.05, 6, 1.69); c(0.05, 0.11, 0.14, 8, 2.04); B.add('stone', ball(0.1 * k, 8), x, y + 2.17 * k, z, { uv: 2, color: STONE });
    this.G(cyl(0.2 * k, 0.2 * k, 0.34 * k, 6, true), x, y + 1.48 * k, z, LIT, 2.1); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; this.S(0.055 * k, 0.37 * k, 0.055 * k, x + Math.sin(a) * 0.215 * k, y + 1.48 * k, z + Math.cos(a) * 0.215 * k, STONE, { ry: a }); } this.pool(x, y + 0.02, z, 2.3 * k); this.halo(x, y + 1.48 * k, z, 0.85 * k);
  }
  maple(x, y, z, k, far) { // もみじ。葉は頭より高い所だけに付ける
    const B = this.bag, H = (far ? 5 : 6.6) * k, top = y + H, hue = [[0xe2461c, 0xf06a22, 0xd8341c, 0xf59a30], [0xf2912a, 0xf7b63e, 0xe86a22, 0xf3a52e], [0xc92a1e, 0xe2461c, 0xa8242a, 0xec5a24]][Math.floor(rnd(0, 3))];
    B.add('wood', cyl(0.2 * k, 0.42 * k, H, far ? 5 : 9), x, y + H / 2, z, { uv: 1.2, color: 0x6a4c3c }); const n = far ? 3 : 6, lean = rnd(0, 6.28);
    for (let i = 0; i < n; i++) { const a = lean + i / n * 6.283 + rnd(-0.3, 0.3), r = (i % 2 ? 2.5 : 1.7) * k * rnd(0.85, 1.15), yy = top + (i % 2 ? -0.1 : 1.0) * k, e = V(Math.sin(a) * r, yy - (top - 1.2 * k), Math.cos(a) * r), l = e.length(); if (!far) { const q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), e.clone().normalize())); B.add('wood', cyl(0.05 * k, 0.15 * k, l, 5), x + e.x / 2, top - 1.2 * k + e.y / 2, z + e.z / 2, { rx: q.x, ry: 0, rz: q.z, uv: 1.2, color: 0x6a4c3c }); } this.leaf.clump('maple', x + e.x, yy, z + e.z, 1.9 * k, 1.0 * k, 1.9 * k, far ? 12 : 30, (far ? 1.9 : 1.35) * k, hue); }
    this.leaf.clump('maple', x, top + 1.5 * k, z, 2.1 * k, 1.2 * k, 2.1 * k, far ? 14 : 34, (far ? 1.9 : 1.4) * k, hue);
    if (!far) for (let i = 0; i < 16; i++) { const a = rnd(0, 6.283), r = Math.sqrt(rnd()) * 3.6, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (Math.abs(px) < POND.x + 0.7 && Math.abs(pz) < POND.z + 0.7 || y > 0 && Math.abs(pz) < 24.8 || Math.abs(px) > 25.4) continue; const s = rnd(1.5, 2.3); this.leaf.card('chiri', px, y + 0.016 + i * 0.0014, pz, s, s, new THREE.Euler(-PI / 2, 0, rnd(0, 6.28)), hue[i % 4], 0.8, 0, 1, 0); } // 根もとの落ち葉
  }
  bamboo(x, z, h, n, y = 0) { // n=まわりの角の数。節のくびれは近くの竹だけに作る
    const near = n > 5, k = near ? 5 : 1, H = near ? 1.15 : h, top = [0x7f9c48, 0x93ac52, 0x6f8f42][Math.floor(rnd(0, 3))], a = rnd(-0.028, 0.028), e = rnd(-0.028, 0.028), R = v => 0.082 - 0.034 * v, row = near ? k * 3 + 1 : 1;
    const g = sheet(n, row, (u, v) => { const j = Math.round(v * row), i = Math.floor(j / 3), q = j % 3, yy = j === row ? h : i * H + [0, 0.045, H - 0.05][q], r = R(yy / h) * (near && !q && j < row ? 1.16 : 1), t = -u * 6.2832; return [Math.cos(t) * r, yy, Math.sin(t) * r]; }, true);
    this.bag.add('lac', g, x, y, z, { rx: a, rz: e, color: top, tint: near ? (X, Y) => { const d = Y - y > h - 1 ? 1 : (Y - y) % H; return d < 0.02 || d > H - 0.01 ? [1.7, 1.75, 1.5] : d < 0.06 ? [1.12, 1.12, 1.05] : [0.66, 0.72, 0.6]; } : undefined });
    const m = near ? 13 : 9; for (let i = 0; i < m; i++) { const t = i / (m - 1), yy = h * (0.44 + 0.58 * t), q = i * 2.4 + rnd(-0.4, 0.4), s = rnd(1.5, 2.1) * (1 - 0.3 * t) * (near ? 1 : 1.25), r = s * 0.26; this.leaf.card('sasa', x + Math.sin(q) * r - e * yy, y + yy, z + Math.cos(q) * r + a * yy, s, s, new THREE.Euler(rnd(-0.35, 0.35), q + rnd(-0.5, 0.5), rnd(-0.3, 0.3)), [0xa9c65a, 0xc6d670, 0x8cb04a][i % 3], 0.66 + 0.3 * t, Math.sin(q) * 0.45, 0.85, Math.cos(q) * 0.45); }
  }
  hump({ x, z, w, d, y1 }) { // そり橋の踏み板。両わきの縁と擬宝珠は garden() で通しで付ける
    this.W(w + 0.02, 0.2, d, x, y1 - 0.1, z, 0xd9a878); this.W(w, 0.16, d * 0.62, x, y1 - 0.27, z, PINE);
  }
  office({ x, y, z, w, h, d, y0, y1 }) { // 授与所。両面に窓口があり、中は明るい
    const B = this.bag, W = (...a) => this.W(...a), L = (...a) => this.L(...a); this.S(w + 0.1, 0.2, d + 0.1, x, y0 + 0.1, z); this.P(w - 0.2, h - 0.2, d - 0.3, x, y, z); for (const e of [-1, 1]) for (const q of [-1, 1]) L(0.22, h, 0.22, x + e * (w / 2 - 0.11), y, z + q * (d / 2 - 0.11), RED);
    for (const q of [-1, 1]) { const f = z + q * d / 2, ry = q > 0 ? 0 : PI; for (const e of [-1, 1]) this.K('j_mado', 1.24, x + e * (w - 0.5) / 4, y0 + 1.72, f - q * 0.14, ry, { w: (w - 0.5) / 2, mat: 'glow', color: new THREE.Color(0.95, 0.9, 0.84) }); W(w - 0.5, 0.1, 0.34, x, y0 + 1.08, f - q * 0.06, 0xd9a878); L(w - 0.44, 0.72, 0.06, x, y0 + 0.62, f - q * 0.06, 0x7c4a30); for (const yy of [1.14, 2.34]) L(w - 0.44, 0.1, 0.1, x, y0 + yy, f - q * 0.02, RED); for (let i = 1; i < 4; i++) L(0.1, 1.2, 0.1, x - w / 2 + i * w / 4, y0 + 1.72, f - q * 0.04, RED);
      for (let i = 0; i < 16; i++) if (i % 4 < 3) L(0.34, 0.06 + (i % 3) * 0.02, 0.2, x - w / 2 + 0.55 + i * (w - 1.1) / 15, y0 + 1.16, f - q * 0.02, [0xc4341f, 0xf0dfb8, 0x3567a8, 0xd9a13a][(i * 3) % 4]); // 台に並べた品
      for (let i = 0; i < 8; i++) this.cloth(new THREE.PlaneGeometry((w - 0.7) / 8 - 0.04, 0.36), x + (i - 3.5) * (w - 0.7) / 8, y0 + 2.14, f + q * 0.05, i % 2 ? TEAMS[z > 0 ? 0 : 1] : new THREE.Color(1.3, 1.2, 1.05), { ry }); for (let i = 0; i < 4; i++) this.K('j_mon', 0.28, x + (i * 2 - 3.5) * (w - 0.7) / 8, y0 + 2.13, f + q * 0.056, ry, { color: 0xb3261a }); this.K('j_mise4', 0.52, x, y0 + 2.66, f + q * 0.07, ry); for (const e of [-1, 1]) { this.K('j_mise5', 0.34, x + e * 2.7, y0 + 0.64, f + q * 0.01, ry); this.chochin(x + e * (w / 2 - 0.45), y0 + 2.42, f + q * 0.32, 0, 0.19, ry); } }
    for (const e of [-1, 1]) for (let i = 0; i < 5; i++) L(0.05, 1.3, 0.1, x + e * (w / 2 - 0.08), y0 + 1.7, z + (i - 2) * 0.34, 0x3f7a62); this.hat(roof(w + 2, d + 2.2, 1.55, { g: w * 0.36, lift: 0.34, th: 0.17, n: 5, m: 6 }), x, y1 + 0.02, z, 0); this.ridge(w * 0.72, x, y1 + 1.56, z, 0, 0.5); this.pool(x, y0 + 0.02, z - d / 2 - 1.2, 3.4, LIT, 0.34); this.pool(x, y0 + 0.02, z + d / 2 + 1.2, 3.4, LIT, 0.34);
  }
  haiden({ x, y0, z }) { // 高台の拝殿の屋根と、西(東)の壁ぎわの祭壇
    const s = z > 0 ? 1 : -1, B = this.bag, L = (...a) => this.L(...a), X = x - s * 3.06; this.W(8, 0.3, 10, x, y0 + 0.2, z, 0xb07c52); for (let i = 0; i < 17; i++) L(8.5, 0.12, 0.13, x, y0 + 0.02, z + (i - 8) * 0.6, 0xa8482a); this.hat(roof(12, 9.6, 3.3, { g: 3.5, lift: 0.75, th: 0.24 }), x, y0 + 0.42, z, PI / 2); this.ridge(7, x, y0 + 3.74, z, PI / 2, 0.85);
    for (const o of [-4, -2, 0, 2, 4]) { B.add('lac', cyl(0.15, 0.15, 3, 10, true), X, 4.5, z + o * 0.97, { color: RED }); B.add('gold', cyl(0.16, 0.16, 0.09, 10, true), X, 3.3, z + o * 0.97, { color: GOLD }); } L(0.22, 0.24, 8, X, 5.86, z, RED); L(0.3, 0.3, 8, X, 3.1, z, RED); for (const o of [-3, 3]) for (let i = 0; i < 13; i++) L(0.05, 2.4, 0.05, X, 4.4, z + o + (i - 6) * 0.145, 0x3f7a62);
    const ax = X - s * 0.42; this.W(0.9, 0.9, 3.6, ax, 3.5, z, 0xb88454); L(0.94, 0.06, 3.7, ax, 3.97, z, INK); this.W(0.5, 0.35, 2.6, ax - s * 0.2, 4.14, z, 0xb88454); const disc = cyl(0.46, 0.46, 0.05, 28); B.add('gold', disc, ax - s * 0.1, 4.86, z, { rz: PI / 2, color: 0xfff0c8 }); this.G(new THREE.TorusGeometry(0.5, 0.03, 6, 32), ax - s * 0.08, 4.86, z, 0xffd080, 2.4, { ry: PI / 2 }); this.halo(ax, 4.86, z, 1.3, 0xffb050, 0.3);
    for (const e of [-1, 1]) { this.cloth(new THREE.PlaneGeometry(0.7, 1.9), X + s * 0.17, 4.8, z + e * 1.45, TEAMS[s > 0 ? 0 : 1], { ry: PI / 2 }); this.K('j_mon', 0.5, X + s * 0.18, 5.1, z + e * 1.45, s * PI / 2, { color: PAPER }); B.add('lac', cyl(0.1, 0.12, 0.34, 10), ax + s * 0.12, 4.17, z + e * 1.3, { color: PAPER }); this.leaf.clump('kusa', ax + s * 0.12, 4.62, z + e * 1.3, 0.14, 0.16, 0.14, 4, 0.55, [0x6f9a4a]); this.chochin(x + s * 3.5, 5.55, z + e * 4.6, 0, 0.24, PI / 2); this.chochin(x + s * 3.5, 5.55, z + e * 2.1, 1, 0.24, PI / 2); }
    B.add('sign', sag(4.4, 0.2, 0.32, SIGNS.j_nawa), x + s * 3.16, 5.62, z, { ry: PI / 2, color: STRAW }); for (const o of [-1.5, -0.5, 0.5, 1.5]) this.shide(x + s * 3.3, 5.36 - 0.3 * (1 - (o / 2.2) ** 2), z + o, PI / 2, 1.3); this.pool(x + s * 1, 3.02, z, 3.6, LIT, 0.3);
  }
  ema({ x, z, w, d, y1 }) {
    const B = this.bag; for (const q of [-1, 1]) this.L(0.16, y1 - 0.2, 0.16, x + q * (w / 2 - 0.1), (y1 - 0.2) / 2, z, 0x8a2a14); this.W(w - 0.3, 1.1, 0.1, x, 1.12, z, 0xb88454); for (const yy of [0.52, 1.7]) this.L(w, 0.1, 0.14, x, yy, z, 0x8a2a14); this.S(w, 0.14, d, x, 0.07, z, STONE, { tint: mossy(0.8) }); this.cap(w + 0.3, d + 0.5, 0.26, x, y1 - 0.28, z);
    for (const q of [-1, 1]) for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) this.K('j_ema' + (i * 3 + r + (q > 0)) % 4, 0.27, x + (i - 3.5) * 0.4 + rnd(-0.03, 0.03), 0.78 + r * 0.34 + rnd(-0.02, 0.02), z + q * (0.075 + (i % 2) * 0.012), q > 0 ? 0 : PI, { rz: rnd(-0.09, 0.09) });
  }
  yatai({ x, z, w, d, y1 }) { // 屋台。前後どちらからも売り場が見える
    const i = (Math.abs(x) > 9.3 ? 0 : 2) + (z > 0 ? 0 : 1), B = this.bag, c = [0xd8341f, 0xf0b02c, 0x2a7fa0, 0xe86a8a][i], L = (...a) => this.L(...a), n = 7, cw = w / n;
    L(w - 0.1, 0.92, d - 0.1, x, 0.46, z, 0x6a4430); this.W(w, 0.07, d, x, 0.96, z, 0xe0b080); for (const a of [-1, 1]) for (const e of [-1, 1]) L(0.07, 2.2, 0.07, x + a * (w / 2 - 0.05), 1.1, z + e * (d / 2 - 0.05), 0xd9c4a0); L(w - 0.3, 0.92, 0.06, x, 1.44, z, 0x8a5a3c); this.G(box(w - 0.4, 0.07, 0.1), x, 2.02, z, 0xffdca0, 2.2);
    for (const q of [-1, 1]) { const f = z + q * d / 2, ry = q > 0 ? 0 : PI; for (let j = 0; j < n; j++) { const px = x + (j - (n - 1) / 2) * cw, C = j % 2 ? PAPER : c; this.cloth(new THREE.PlaneGeometry(cw, 0.9), px, 0.48, f + q * 0.005, C, { ry }); this.cloth(sheet(1, 2, (u, v) => [(u - 0.5) * cw, 0.34 * (1 - v) ** 1.3, v * (d / 2 + 0.2)], false), px, 2.14, z, C, { ry }); this.cloth(new THREE.PlaneGeometry(cw - 0.03, 0.22), px, 2.04, f + q * 0.2, C, { ry }); }
      this.K('j_mise' + i, 0.46, x, 1.7, z + q * 0.05, ry); for (let j = 0; j < 9; j++) { const px = x - w / 2 + 0.3 + j * (w - 0.6) / 8, pz = f - q * 0.3; if (i === 0) for (let m = 0; m < 2; m++) B.add('lac', ball(0.07, 6), px, 1.05, pz + q * m * 0.16, { color: 0xb8692c }); else if (i === 1) { B.add('lac', ball(0.085, 6), px, 1.24, pz, { color: 0xd01c20 }); B.add('lac', cyl(0.01, 0.01, 0.26, 3, true), px, 1.1, pz, { color: PAPER }); } else if (i === 2) L(0.15, 0.24, 0.1, px, 1.11, pz, [0xe8b53a, 0x3a9ad0, 0xd8342a][j % 3]); else { B.add('lac', ball(0.12, 7), px, 1.16, pz, { color: j % 2 ? 0xffffff : 0xf0a8b8 }); } }
      for (const e of [-1, 1]) this.chochin(x + e * (w / 2 - 0.16), 1.86, f + q * 0.16, i % 2, 0.15, ry); this.pool(x, 0.02, f + q * 0.7, 1.9, LIT, 0.42); }
  }
  taru({ x, z, w, d, h }) { // 積んだ酒樽
    const B = this.bag, long = w > d, n = 3, len = Math.max(w, d), D = Math.min(w, d); this.W(w, 0.08, d, x, 0.04, z, PINE);
    for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) { const o = (i - 1) * len / n, px = x + (long ? o : 0), pz = z + (long ? 0 : o), yy = 0.48 + r * 0.81; B.add('lac', cyl(0.42, 0.4, 0.78, 12), px, yy, pz, { color: 0xe6d4a8 }); for (const e of [-0.36, 0.36]) B.add('lac', cyl(0.428, 0.428, 0.05, 12, true), px, yy + e, pz, { color: 0xa8824a }); const s = SIGNS['j_taru' + (i + r) % 2]; for (const f of long ? [0, PI] : [PI / 2, -PI / 2]) { const g = sheet(5, 1, (u, v) => { const a = (u - 0.5) * 1.75; return [Math.sin(a) * 0.43, (0.5 - v) * 0.72, Math.cos(a) * 0.43, s.u0 + (s.u1 - s.u0) * u, s.v1 + (s.v0 - s.v1) * v]; }); B.add('sign', g, px, yy, pz, { ry: f }); } }
  }
  stilts(s) { // 高台の下の貫と、壁ぎわの灯り
    for (const z of [4, 10, 16]) this.W(12.6, 0.24, 0.16, -19.8 * s, 2.3, z * s, PINE); for (const x of [-14, -20, -25.6]) this.W(0.16, 0.24, 13.4, x * s, 2.1, 10 * s, PINE);
    for (const [x, z] of [[-17, 4], [-17, 16], [-22.8, 10]]) { this.chochin(x * s, 1.98, z * s, 0, 0.17, 0); this.pool(x * s, 0.02, z * s, 2.6, LIT, 0.4); }
  }
  garden(s) { // 判定のない飾り。橋の縁、参道の提灯、のぼり、竹林の足もと
    const B = this.bag, prof = [[-13, 3], [-12.3, 3], [-10.9, 2.8], [-9.5, 2.4], [-8.1, 1.9], [-6.7, 1.4], [-6, 1.05]];
    for (const q of [-1, 1]) { const z = (4.6 + q * 1.32) * s; for (let i = 0; i < prof.length - 1; i++) { const [a, ya] = prof[i], [b, yb] = prof[i + 1], l = Math.hypot(b - a, yb - ya); B.add('lac', box(l + 0.03, 0.14, 0.13), (a + b) / 2 * s, (ya + yb) / 2 + 0.16, z, { rz: Math.atan2(yb - ya, b - a) * s, color: RED }); B.add('lac', box(l + 0.03, 0.34, 0.1), (a + b) / 2 * s, (ya + yb) / 2 - 0.22, z + q * 0.1 * s, { rz: Math.atan2(yb - ya, b - a) * s, color: RED }); } for (const [a, y] of [[-12.9, 3], [-6.1, 1.1]]) { this.L(0.15, 0.46, 0.15, a * s, y + 0.23, z, RED); const g = ball(0.1, 8); g.scale(1, 1.2, 1); B.add('gold', g, a * s, y + 0.55, z, { color: GOLD }); } }
    for (const q of [-1, 1]) { const a = this.cord(V(q * 4.9 * s, 5.7, 19 * s), V(q * 7 * s, 6.7, 24.1 * s), 0.5); for (let i = 1; i < 9; i += 1) this.chochin(a[i].x, a[i].y - 0.27, a[i].z, i % 2, 0.2, q * s > 0 ? 0.5 : -0.5); } // 鳥居から石垣へ渡した提灯
    for (const [x, z, i] of [[-7, 24.1, 0], [7, 24.1, 1], [-12.5, 24.1, 2], [12.5, 24.1, 3], [-16.5, 24.1, 1], [16.5, 24.1, 0]]) this.nobori(x * s, 2, z * s, i, TEAMS[s > 0 ? 0 : 1], s > 0 ? PI : 0);
    for (let i = 0; i < 90; i++) { const x = rnd(13.3, 25.5), z = rnd(3.5, 20.8); if (x > 17.9 && x < 22.1) continue; const w = rnd(0.5, 0.9), h = rnd(0.18, 0.34); this.leaf.card('kusa', x * s, h / 2, z * s, w, h, new THREE.Euler(0, rnd(0, 6), 0), [0x7a9440, 0xb08a3c, 0x5f8038][i % 3], 0.8, 0, 1, 0); }
    for (let i = 0; i < 34; i++) { const x = rnd(13.4, 25.4), z = rnd(3.4, 20.6), q = rnd(1.6, 2.4); this.leaf.card('chiri', x * s, 0.014 + i * 0.0006, z * s, q, q, new THREE.Euler(-PI / 2, 0, rnd(0, 6.28)), [0xb8863a, 0xc86a2c, 0x9a7434][i % 3], 0.7, 0, 1, 0); }
  }
  nobori(x, y, z, i, c, ry) { const B = this.bag; B.add('lac', cyl(0.03, 0.04, 5.7, 6), x, y + 2.85, z, { color: 0xe6d9bc }); B.add('lac', box(0.96, 0.035, 0.035), x + 0.42 * Math.cos(ry), y + 5.58, z - 0.42 * Math.sin(ry), { ry, color: 0xe6d9bc }); const at = place(x, z, ry), [px, pz] = at(0.48, 0), s = SIGNS['j_nobori' + i]; for (const e of [1, -1]) B.add('sign', sheet(3, 8, (u, v) => [(u - 0.5) * 0.84, (0.5 - v) * 3.3, Math.sin(v * 4 + u * 2 + x) * 0.07 * v + e * 0.006, e > 0 ? s.u0 + (s.u1 - s.u0) * u : s.u1 + (s.u0 - s.u1) * u, s.v1 + (s.v0 - s.v1) * v]), px, y + 3.88, pz, { ry, color: new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.35) }); } // 布は目の高さより上。敵を隠さない。裏からも読める

  honden(s) { // 両端の奥にそびえる本殿。判定の外
    const ry = s > 0 ? PI : 0, z0 = s * 47, y0 = 4.6, at = place(0, z0, ry), B = this.bag, P = (m, g, a, y, b, o = {}) => { const [x, z] = at(a, b); B.add(m, g, x, y, z, { ry: ry + (o.r || 0), ...o }); }, team = TEAMS[s > 0 ? 0 : 1];
    P('ishi', box(25, 3.4, 16), 0, y0 - 1.7, 0, { uv: 4, color: new THREE.Color(1.5, 1.44, 1.34) }); P('stone', box(25.6, 0.3, 16.6), 0, y0 - 0.05, 0, { uv: 2, color: STONE }); for (let i = 0; i < 6; i++) P('stone', box(7, 0.44, 0.9), 0, 2.2 + i * 0.44, 12.6 - i * 0.8, { uv: 2, color: STONE });
    P('wood', box(21, 0.5, 12.6), 0, y0 + 0.9, 0, { uv: 2, color: PINE }); P('lac', box(18.6, 4.6, 9.6), 0, y0 + 3.3, -0.6, { color: PLASTER }); for (let i = 0; i < 8; i++) { const a = (i - 3.5) * 2.66; P('lac', cyl(0.22, 0.22, 5.1, 10, true), a, y0 + 3.5, 5.2, { color: RED }); P('lac', cyl(0.2, 0.2, 4.8, 8, true), a, y0 + 3.4, 4.3, { color: RED }); P('lac', box(0.5, 0.3, 1.3), a, y0 + 5.9, 5.2, { color: 0x2f6a58 }); P('gold', cyl(0.235, 0.235, 0.14, 10, true), a, y0 + 1.6, 5.2, { color: GOLD }); }
    for (const yy of [1.3, 2.2, 5.4]) P('lac', box(19, 0.28, 0.24), 0, y0 + yy, 4.35, { color: RED }); P('lac', box(20, 0.34, 0.34), 0, y0 + 6.1, 5.2, { color: RED }); for (let i = 0; i < 7; i++) { const [x, z] = at((i - 3) * 2.66, 4.26), k = i === 3 ? 1.5 : 1.05; this.K('j_shoji', 2.9, x, y0 + 3.8, z, ry, { w: 2.2, mat: 'glow', color: new THREE.Color(k, k, k) }); }
    for (let i = 0; i < 10; i++) { const [x, z] = at((i - 4.5) * 1.96, 5.45); this.cloth(sheet(2, 3, (u, v) => [(u - 0.5) * 1.96, -v * (1.15 - 0.35 * Math.sin(u * PI)), 0]), x, y0 + 5.95, z, i % 2 ? PAPER : team, { ry }); } for (const a of [-5.9, 0, 5.9]) { const [x, z] = at(a, 5.52); this.K('j_mon', 0.8, x, y0 + 5.5, z, ry, { color: 0x2a1a14 }); }
    for (let i = 0; i < 9; i++) { const [x, z] = at((i - 4) * 2.3, 6.5); this.chochin(x, y0 + 5.45, z, i % 2, 0.38, ry); } const [lx, lz] = at(0, 0); this.hat(roof(27, 17, 7, { g: 7.6, lift: 1.5, th: 0.4, n: 8, m: 12 }), lx, y0 + 6.5, lz, ry); this.ridge(15.4, lx, y0 + 13.55, lz, ry, 1.6); for (let i = 0; i < 24; i++) P('lac', box(0.16, 0.16, 2.9), (i - 11.5) * 1.08, y0 + 6.5, 7.1, { rx: 0.1, color: 0xa8482a });
    const [gx, gz] = at(0, 3.3); this.hat(roof(8.4, 9.6, 3.9, { g: 3.95, lift: 0.5, th: 0.26, n: 5, m: 6 }), gx, y0 + 7.4, gz, ry + PI / 2); this.ridge(7.4, gx, y0 + 11.35, gz, ry + PI / 2, 0.8); { const [x, z] = at(0, 3.3 + 3.75); this.K('j_mon', 1.5, x, y0 + 9.5, z, ry, { color: 0x8a2a14 }); } // 正面の千鳥破風
    for (const q of [-1, 1]) { const [tx, tz] = at(q * 6.2, 11.6); this.toro(tx, 2, tz, 1.5); const [ux, uz] = at(q * 10.4, 10.8); this.toro(ux, 2, uz, 1.5); }
    // 立ち入れない境目。低い玉垣と、しめ縄の結界
    for (const q of [-1, 1]) { const [x, z] = at(q * 14.4, 12.75); this.solid({ k: 'tama', w: 21.6, h: 1.1, d: 0.35, x, y: 2.55, z, y0: 2, y1: 3.1 }); const [px, pz] = at(q * 3.4, 12.75); this.L(0.34, 3.4, 0.34, px, 3.7, pz, RED); B.add('gold', box(0.4, 0.12, 0.4), px, 5.42, pz, { color: GOLD }); } P('sign', sag(6.5, 0.17, 0.6, SIGNS.j_nawa), 0, 4.9, 12.75, { color: STRAW }); for (const a of [-2, -1, 0, 1, 2]) { const [x, z] = at(a, 12.95); this.shide(x, 4.78 - 0.55 * (1 - (a / 3.25) ** 2), z, ry, 1.5); }
  }

  ground() { // 玉砂利、苔、石畳、池のふち
    const B = this.bag, tint = (x, y, z) => {
      const a = z >= 0 ? x : -x, v = Math.abs(z), q = noise(x * 0.33 + 7, z * 0.33), m = noise(x * 0.8, z * 0.8 + 5); let c = mix([1.28, 1.2, 1.06], [1, 0.92, 0.79], q); if (y > 1) return mix(c, [0.8, 0.86, 0.42], sat((v - 30) / 4) * m * 0.8 + sat(Math.abs(x) - 23) * m * 0.6);
      c = mix(c, [0.86, 0.66, 0.38], sat(a - 12.4) * sat(v - 2.4) * sat((22 - v) / 2)); c = mix(c, [0.86, 0.7, 0.56], sat(-12.2 - a) * sat(v - 2) * sat((19 - v) / 2)); const d = Math.max(Math.abs(x) - POND.x, Math.abs(z) - POND.z); return mix(c, [0.62, 0.78, 0.34], sat(Math.max(sat(1 - d / 1.8) * 0.8, sat((v - 20.5) / 3) * 0.7, sat((Math.abs(x) - 23.5) / 2) * 0.7) * (0.25 + 1.3 * m))); };
    const bed = (x0, x1, z0, z1, y, k = 1) => B.add('gravel', sheet(Math.round((x1 - x0) / k), Math.round((z1 - z0) / k), (u, v) => [x0 + (x1 - x0) * u, y, z0 + (z1 - z0) * v]), 0, 0, 0, { uv: 2.5, tint });
    bed(-27, 27, 11, 24, 0, 1.5); bed(-27, 27, -24, -11, 0, 1.5); bed(-27, -12, -11, 11, 0, 1.5); bed(12, 27, -11, 11, 0, 1.5); bed(-27, 27, 24, 34.8, 2, 2.2); bed(-27, 27, -34.8, -24, 2, 2.2);
    const flags = (x0, x1, z0, z1, y, nx, nz) => { const w = (x1 - x0) / nx, d = (z1 - z0) / nz; for (let j = 0; j < nz; j++) for (let i = 0; i <= nx; i++) { // 1段おきに半分ずらす。絵の4枚の石と、その裏返しを使い分ける
      const r = ((i * 7 + j * 13 + nx * 5 + 1) * 2654435761 >>> 0) / 2 ** 32, n = r * 16 | 0, k = i < nx ? rnd(0.92, 1.28) : 0.92 + r * 0.36, a = x0 + i * w - (j % 2) * w * 0.5, p = Math.max(x0, a), q = Math.min(x1, a + w), at = (t, b) => ((n >> b & 1) + (n >> b + 1 & 1 ? 1 - t : t)) / 2; if (q - p < 0.01) continue;
      B.add('ishidatami', sheet(1, 1, (u, v) => { const x = p + (q - p) * u; return [x, y + 0.019, z0 + (j + v) * d, at((x - a) / w, 0), at(v, 2)]; }), 0, 0, 0, { color: new THREE.Color(k * 1.06, k * 1.02, k * 0.94), tint: mossy(0.5) }); } };
    for (const s of [1, -1]) {
      const R = (x0, x1, z0, z1, y, nx, nz) => s > 0 ? flags(x0, x1, z0, z1, y, nx, nz) : flags(-x1, -x0, -z1, -z0, y, nx, nz);
      R(-2.4, 2.4, 11, 21.5, 0, 5, 14); R(-2.4, 2.4, 7, 11, 0.042, 5, 5); R(7, 12, -1.5, 1.5, 0.042, 6, 4); R(12, 18.5, -1.5, 1.5, 0, 8, 4); R(18.5, 21.5, -1.5, 21.5, 0, 3, 30); R(-2.4, 2.4, 24.5, 29.1, 2, 5, 6); R(18.2, 21.8, 24.5, 29, 2, 4, 6);
      this.S(5.5, 0.1, 0.18, 0, 0.022, s * POND.z, STONE, { tint: mossy(0.7) }); this.S(0.18, 0.1, 3.7, s * POND.x, 0.022, 0, STONE, { tint: mossy(0.7) }); for (const q of [-1, 1]) { this.S(0.14, 0.14, 4, q * 2.4, 0.03, s * 9, STONE, { tint: mossy(0.9) }); this.S(5, 0.14, 0.14, s * 9.5, 0.03, q * 1.5, STONE, { tint: mossy(0.9) }); } // 石橋の縁石。水面は地面より少し高いので、渡り口の断面を隠す
      for (const [x, z, a] of [[-7, 9.6, 0], [-4.2, 8.4, 1], [6.3, 9.5, 2], [10.4, 7.4, 3], [9.2, 3.6, 4], [3.6, 9.9, 5], [-11, -3.2, 6]]) { const X = x * s, Z = z * s, blue = a % 3 === 0; this.W(0.34, 0.05, 0.34, X, POND.y + 0.02, Z, PINE, { ry: a }); for (let f = 0; f < 4; f++) { const t = a + f * PI / 2; this.K(blue ? 'j_ton2' : 'j_ton' + f % 2, 0.31, X + Math.sin(t) * 0.131, POND.y + 0.2, Z + Math.cos(t) * 0.131, t, { w: 0.262, mat: 'glow', color: new THREE.Color(1.4, 1.35, 1.3) }); } for (const e of [-1, 1]) for (const q of [-1, 1]) { const [px, pz] = place(X, Z, a)(e * 0.13, q * 0.13); this.L(0.025, 0.34, 0.025, px, POND.y + 0.2, pz, 0x4a2c1c, { ry: a }); } this.pool(X, POND.y + 0.012, Z, 1.3, blue ? 0x3ac0dc : LIT, 0.42); } // 池に流す灯籠
      for (let i = 0; i < 22; i++) { const e = rnd(0, 1) < 0.5, x = e ? rnd(8.2, 11.4) : rnd(3, 11.4), z = e ? rnd(2, 10.4) : rnd(7.8, 10.4), r = rnd(0.16, 0.34), q = i % 2 ? 1 : -1; if (q < 0 && x > 5.5 && x < 13 && Math.abs(z - 4.6) < 1.6) continue; B.add('lac', new THREE.CircleGeometry(r, 11, 0.25, 5.8), x * s * q, POND.y + 0.006 + i * 0.0006, z * s, { rx: -PI / 2, rz: 0, ry: 0, color: [0x6f9a4c, 0x86a850, 0x5a8444][i % 3] }); if (i % 6 === 0) { const g = new THREE.ConeGeometry(0.11, 0.16, 7, 1, true); B.add('lac', g, x * s * q, POND.y + 0.08, z * s, { rx: PI, color: 0xf6b6c6 }); } } // 蓮
    }
    const curb = (x, z) => { const a = rnd(0.32, 0.47), c = new THREE.ConeGeometry(a, 0.5, 7, 2, true), k = rnd(0.9, 1.25), P = c.attributes.position; for (let i = 0; i < P.count; i++) { const row = i >> 3, r = (row > 1 ? 0.97 : 2) * (1 + Math.sin(i % 8 % 7 * 2.4 + x * 3 + z * 5) * 0.11); P.setXYZ(i, P.getX(i) * r, [0.15, 0.09, -0.12][row], P.getZ(i) * r); } c.computeVertexNormals(); B.add('stone', c, x + rnd(-0.08, 0.08), 0.01 + rnd(-0.03, 0.03), z + rnd(-0.08, 0.08), { ry: rnd(0, 6), rx: rnd(-0.08, 0.08), rz: rnd(-0.08, 0.08), uv: 2, color: new THREE.Color(k, k * 0.98, k * 0.93), tint: mossy(1.3) }); };
    for (const q of [-1, 1]) { this.S(POND.x * 2 + 0.12, 0.12, 0.12, 0, 0, q * POND.z, 0x9c9282, { tint: mossy(1.6) }); this.S(0.12, 0.12, POND.z * 2, q * POND.x, 0, 0, 0x9c9282, { tint: mossy(1.6) }); } // 池のふち。石の間から水面の断面が見えないようにする
    for (let x = -POND.x; x <= POND.x; x += 0.8) for (const z of [-POND.z, POND.z]) if (Math.abs(x) > 2.7) curb(x, z); for (let z = -POND.z + 0.7; z < POND.z; z += 0.8) for (const x of [-POND.x, POND.x]) if (Math.abs(z) > 1.8) curb(x, z);
  }
  // 山の高さ。東と南北は登り、西は崖
  hill(x, z) { const e = Math.max(0, x - 26.2), v = Math.max(0, Math.abs(z) - 34.8), w = Math.max(0, -26.6 - x), q = noise(x * 0.07 + 3, z * 0.07), E = 3.2 + e * 0.25 + q * 3 * sat(e / 10), F = 2 + Math.max(0, v - 21) * 0.34 + q * 2.4 * sat((v - 14) / 10) + sat((Math.abs(x) - 15) / 8) * sat(v / 6) * 2; return (e > 0 && v > 0 ? Math.max(E * sat(e / 3), F) : e > 0 ? E : F * (v > 0 ? 1 : 0)) - w * 1.5 - w * w * 0.03; }
  edges() { // ステージの端。西は崖ぎわの手すり、東は石垣
    const B = this.bag, rail = (x, z0, z1, y) => { const l = z1 - z0, z = (z0 + z1) / 2; for (const [yy, q] of [[0.12, 0.13], [0.62, 0.09]]) this.L(q, q, l, x, y + yy, z, RED); B.add('lac', cyl(0.07, 0.07, l, 7), x, y + 1.06, z, { rx: PI / 2, color: RED }); this.S(0.5, 0.2, l, x, y - 0.06, z, STONE, { tint: mossy(0.9) }); const n = Math.round(l / 2.2); for (let i = 0; i <= n; i++) { const pz = z0 + l * i / n; this.L(0.13, 1.1, 0.13, x, y + 0.55, pz, RED); if (i % 3 === 0) { this.L(0.19, 1.24, 0.19, x, y + 0.62, pz, RED); const g = ball(0.11, 8); g.scale(1, 1.25, 1); B.add('gold', g, x, y + 1.32, pz, { color: GOLD }); } } };
    rail(-26.35, -23.9, 2.9, 0); rail(-26.35, 17.2, 23.9, 0); rail(-26.35, 24.1, 34.6, 2); rail(-26.35, -34.6, -24.1, 2);
    B.add('ishi', sheet(24, 2, (u, v) => [26.25, 3.3 * (1 - v), (u - 0.5) * 69.6], false), 0, 0, 0, { uv: 4, color: new THREE.Color(1.5, 1.44, 1.34), tint: (x, y, z) => mix([1, 1, 1], MOSS, sat(0.3 + 0.7 * noise(z * 0.4, y)) * 0.55) }); this.S(0.7, 0.26, 69.6, 26.5, 3.28, 0, STONE, { tint: mossy(1.2) });
    for (let i = 0; i < 60; i++) { const z = rnd(-24, 24), x = -26.9 - rnd(0, 1.9), q = rnd(1.5, 2.2); this.leaf.card('susuki', x, this.hill(x, z) + q * 0.44, z, q, q, new THREE.Euler(0, PI / 2 + rnd(-0.9, 0.9), 0), [0xe6cf98, 0xd2b070, 0xf0dcae][i % 3], 0.62, -0.5, 0.8, 0.2); } // 崖ぎわのすすき
    for (let i = 0; i < 46; i++) { const z = rnd(-34, 34), h = rnd(0.3, 0.6); this.leaf.card('kusa', 26.35 + rnd(0, 0.4), 3.4 + h / 2, z, h * 1.6, h, new THREE.Euler(0, rnd(0, 6), 0), [0x7a9440, 0xa88a3c, 0x5f8038][i % 3], 0.9, -0.4, 0.9, 0); }
  }
  outside() { // ステージの外の景色。判定はない
    const B = this.bag, xs = [-60, -48, -40, -34, -30, -26.6, -17, -8, 0, 8, 17, 26.2, 29, 33, 38, 44, 52, 62, 76, 96, 130], zh = [34.8, 38, 43, 50, 58, 68, 82, 104, 140], zs = [...zh.slice().reverse().map(v => -v), -22, -11, 0, 11, 22, ...zh], floor = (x, y, z) => mix(mix([0.5, 0.52, 0.2], [0.34, 0.4, 0.16], noise(x * 0.3, z * 0.3)), [0.66, 0.36, 0.14], sat(noise(x * 0.11 + 4, z * 0.11) * 2.4 - 1.05));
    for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) { const [x0, x1, z0, z1] = [xs[i], xs[i + 1], zs[j], zs[j + 1]]; if (x0 >= -26.6 && x1 <= 26.2 && z0 >= -34.8 && z1 <= 34.8) continue; B.add('gravel', sheet(1, 1, (u, v) => { const x = u ? x1 : x0, z = v ? z1 : z0; return [x, this.hill(x === -26.6 ? x - 0.001 : x === 26.2 ? x + 0.001 : x, z) - (x === -26.6 ? 0.05 : 0), z]; }), 0, 0, 0, { uv: 2.2, tint: floor }); }
    const cedar = (x, z, k) => { const y = this.hill(x, z) - 0.3, H = 15 * k, n = 7, c = [0x4f6e42, 0x5d7c48, 0x446238][Math.floor(rnd(0, 3))]; B.add('wood', cyl(0.14 * k, 0.4 * k, H * 0.8, 5), x, y + H * 0.4, z, { uv: 1.2, color: 0x5a4236 }); for (let i = 0; i < n; i++) { const t = i / n, r = (1 - t * 0.86) * 3.1 * k, a = rnd(0, 3); for (let q = 0; q < 3; q++) this.leaf.card('sugi', x, y + H * (0.26 + 0.7 * t), z, r * 2, H * 0.21, new THREE.Euler(0, a + q * 1.047, 0), c, 0.7 + t * 0.4, null); } };
    for (const s of [1, -1]) { for (const [x, z] of [[-17, 40], [17, 41], [-20, 48], [20, 50], [-16, 60], [-5, 63], [7, 62], [17, 61], [27, 56], [-24, 57], [32, 46], [0, 72], [-12, 74], [13, 75], [28, 70]]) cedar(x * (s > 0 ? 1 : x < -22 ? 1 : 1), z * s, rnd(0.9, 1.3)); for (const [x, z] of [[-22, 38], [13, 37.6], [-13, 38], [23, 37.4], [30, 38]]) this.maple(x, this.hill(x, z * s) - 0.2, z * s, rnd(1, 1.3), true); }
    for (const [x, z] of [[40, 20], [47, 27], [36, 30], [55, 16], [62, 4], [60, -14], [50, -24], [39, -31], [44, -14], [58, 30], [70, 18], [72, -6], [66, -28], [78, 30], [84, 6], [80, -20], [52, 42], [50, -42], [64, 46], [66, -48]]) cedar(x, z, rnd(1, 1.5));
    for (const [x, z] of [[30, 26], [33, 17], [31, 1], [30, -5], [33, -12], [31, -20], [35, -26], [39, 10], [37, -4], [44, 14], [54, 6]]) this.maple(x, this.hill(x, z) - 0.2, z, rnd(1, 1.35), true);
    for (let i = 0; i < 230; i++) { const a = rnd(-1.5, 1.5), r = rnd(0, 1), R = 62 + r * 62, x = Math.cos(a) * R + 8, z = Math.sin(a) * R * 1.15, h = rnd(9, 15), y = this.hill(x, z), c = i % 5 < 3 ? [0x4f6e42, 0x5d7c48, 0x446238][i % 3] : [0xc8502a, 0xd98a34][i % 2]; if (x < -14 || Math.abs(z) < 34 && x < 60) continue; for (const q of [0, 1.57]) this.leaf.card(i % 5 < 3 ? 'sugi' : 'maple', x, y + h * 0.42, z, h * (i % 5 < 3 ? 0.62 : 0.9), h, new THREE.Euler(0, a + q, 0), c, 0.8, null); } // 奥の山の森
    for (let i = 0; i < 70; i++) { const s = i % 2 ? 1 : -1, x = rnd(-25, 25), z = rnd(35.2, 39.5) * s, q = rnd(1.8, 2.8); if (Math.abs(x) < 4) continue; if (i % 3) this.leaf.card('chiri', x, this.hill(x, z) + 0.03 + i * 0.0005, z, q, q, new THREE.Euler(-PI / 2, 0, rnd(0, 6.28)), [0xe2461c, 0xf2a032, 0xc93a1e][i % 3], 0.8, 0, 1, 0); else this.leaf.card('kusa', x, this.hill(x, z) + 0.3, z, 1.2, 0.7, new THREE.Euler(0, rnd(0, 3), 0), 0x7a9440, 0.75, 0, 1, 0); }
    for (let i = 0; i < 30; i++) { const x = rnd(27, 32), z = rnd(4, 23); this.bamboo(x, z, rnd(9, 12), 4, this.hill(x, z) - 0.3); } for (let i = 0; i < 12; i++) { const x = rnd(-29, -27), z = rnd(-22, -4); this.bamboo(x, z, rnd(10, 12), 4, this.hill(x, z) - 0.3); }
    for (let i = 0; i < 150; i++) { const x = 27.4 + rnd() ** 1.6 * 26, z = rnd(-40, 40), q = rnd(0.8, 1.7); this.leaf.card(i % 3 ? 'kusa' : 'sasa', x, this.hill(x, z) + q * 0.3, z, q * 1.5, q, new THREE.Euler(0, rnd(0, 3.1), 0), [0x6f8a3c, 0x8a9a48, 0xa8762e, 0x56702f][i % 4], 0.72, -0.5, 0.8, 0); }
    for (const [x, z, a, b] of [[-28, -24, 2, 2.6], [-28.4, -2, 1.8, 1.6], [-28.6, 20, 2.2, 2.4], [-28, 33, 2, 4.2], [-28.4, -33, 2.2, 4]]) this.boulder(x, this.hill(x, z) - 1, z, a, b, a * 1.2, 1.2, 2);
    this.pagoda(45, this.hill(45, 1) - 0.4, 1); this.horizon();
  }
  pagoda(x, y, z) { // 五重塔
    const B = this.bag; this.S(9, 1.4, 9, x, y + 0.5, z, STONE); let yy = y + 1.2;
    for (let i = 0; i < 5; i++) { const w = 6.2 - i * 0.72, h = i ? 2 : 2.9; this.P(w, h, w, x, yy + h / 2, z); for (const a of [-1, 1]) for (const e of [-1, 1]) B.add('lac', cyl(0.17, 0.17, h, 7), x + a * w / 2, yy + h / 2, z + e * w / 2, { color: RED }); for (const q of [-1, 1]) { this.L(w + 0.3, 0.2, w + 0.3, x, yy + (q > 0 ? h - 0.1 : 0.1), z, RED); this.G(box(w * 0.34, h * 0.6, 0.05), x, yy + h * 0.48, z + q * (w / 2 + 0.02), 0xffb060, 1.5); this.G(box(0.05, h * 0.6, w * 0.34), x + q * (w / 2 + 0.02), yy + h * 0.48, z, 0xffb060, 1.5); }
      this.hat(roof(w + 4.4, w + 4.4, 1.5, { g: 0.1, lift: 0.7, th: 0.2, n: 3, m: 5 }), x, yy + h, z, 0, { trim: 0x8a2a14 }); yy += h + 0.9; }
    B.add('gold', cyl(0.07, 0.12, 6.4, 7), x, yy + 3.2, z, { color: GOLD }); for (let i = 0; i < 9; i++) B.add('gold', new THREE.TorusGeometry(0.62 - i * 0.045, 0.06, 5, 12), x, yy + 1.1 + i * 0.42, z, { rx: PI / 2, color: GOLD }); B.add('gold', ball(0.24, 8), x, yy + 6.5, z, { color: GOLD });
  }
  horizon() { // 遠くの山なみと、雲から頭を出す街
    const B = this.bag, west = Math.atan2(DISC.z, DISC.x);
    for (const [R, base, amp, a, b, o] of [[330, 10, 46, [0.60, 0.30, 0.34], [1.02, 0.52, 0.36], 1], [250, 0, 38, [0.36, 0.2, 0.32], [0.84, 0.46, 0.42], 7], [180, -7, 24, [0.17, 0.11, 0.22], [0.58, 0.36, 0.42], 13]]) { const H = u => base + amp * (noise(u * 9 + o, o) * 0.62 + noise(u * 24 + o, o) * 0.26 + noise(u * 70 + o, 1) * 0.12) ** 1.5; B.add('far', sheet(110, 1, (u, v) => { const t = west + (u - 0.5) * 4.6; return [Math.cos(t) * R, v ? -14 : H(u), Math.sin(t) * R]; }), 0, 0, 0, { tint: (x, y) => y > -13 ? a : b }); }
    for (let i = 0; i < 46; i++) { const t = west - 0.75 + rnd(-0.34, 0.34), R = rnd(128, 168), x = Math.cos(t) * R, z = Math.sin(t) * R, w = rnd(3, 7), h = rnd(8, 15) + 15 * Math.exp(-(((t - west + 0.75) / 0.14) ** 2)) * rnd(0.5, 1), ry = -t; B.add('far', box(w, h, w), x, -13 + h / 2, z, { ry, tint: (X, Y) => Y > -12 ? [0.2, 0.13, 0.24] : [0.66, 0.42, 0.46] }); for (let j = 0; j < 7; j++) { const [px, pz] = place(x, z, ry + PI / 2)(rnd(-0.38, 0.38) * w, -w / 2 - 0.05); B.add('far', new THREE.PlaneGeometry(rnd(0.3, 0.8), rnd(0.3, 1.6)), px, -13 + h * rnd(0.55, 0.97), pz, { ry: ry - PI / 2, color: new THREE.Color([0xffc070, 0x6fe0ff, 0xff6ab0][j % 3]).multiplyScalar(1.7) }); } }
  }
  // 池に映る景色。大きな部品だけを集め、光の当たり方を頂点に焼いて上下を逆さに置く
  mirror() {
    const avg = { stone: 0.44, ishi: 0.13, wood: 0.4, tile: 0.36, lac: 1, gold: 0.75, glow: 1 }, P = [], C = [], c = new THREE.Color(0xffa05a), sun = [c.r * 1.15, c.g * 1.15, c.b * 1.15], up = new THREE.Color(0xb3a6f2), dn = new THREE.Color(0x9a6c50), bb = new THREE.Box3(), sz = V(), wx = Math.fround((SIGNS.j_white.u0 + SIGNS.j_white.u1) / 2);
    for (const k in avg) for (const g of this.bag.m.get(k) || []) {
      const p = g.attributes.position, n = g.attributes.normal, q = g.attributes.color; bb.setFromBufferAttribute(p).getSize(sz); const big = Math.max(sz.x, sz.y, sz.z), near = Math.max(0, Math.abs((bb.min.x + bb.max.x) / 2) - 12, Math.abs((bb.min.z + bb.max.z) / 2) - 11); if (bb.max.y < 0.12 || big < 0.62 + near * 0.06 || sz.x + sz.y + sz.z - big - Math.min(sz.x, sz.y, sz.z) < 0.12 + near * 0.018 || p.count > (near > 9 ? 700 : 1500) || bb.max.x < -29 || near > 46) continue;
      for (let i = 0; i < p.count; i++) { const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i), l = k === 'glow' ? 0 : Math.max(0, nx * SUN.x + ny * SUN.y + nz * SUN.z), h = ny * 0.5 + 0.5, a = avg[k] * (k === 'glow' && g.attributes.uv.getX(i) !== wx ? 0.9 : 1), e = k === 'glow' ? 1 : 0; P.push(p.getX(i), POND.y * 2 - p.getY(i), p.getZ(i)); C.push(q.getX(i) * a * (sun[0] * l + (dn.r + (up.r - dn.r) * h) * 0.72 + e), q.getY(i) * a * (sun[1] * l + (dn.g + (up.g - dn.g) * h) * 0.72 + e), q.getZ(i) * a * (sun[2] * l + (dn.b + (up.b - dn.b) * h) * 0.72 + e)); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })), t = this.mats.leaf.map;
    const l = new THREE.Mesh(this.bag.m.get('leaf')[0], new THREE.MeshBasicMaterial({ map: t, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, color: new THREE.Color(0.95, 0.62, 0.5) })); l.scale.y = -1; l.position.y = POND.y * 2; m.renderOrder = l.renderOrder = 5; this.upside = [m, l]; this.group.add(m, l);
  }
  shishi() { // ししおどし。水がたまると先が下がり、戻るときに石を打って鳴る
    const B = this.bag, X = 11.35, Z = 11.5, T = 16, TAP = 14.6, g = new THREE.LatheGeometry([[0.001, -0.66], [0.066, -0.66], [0.066, -0.34], [0.075, -0.33], [0.075, -0.31], [0.066, -0.3], [0.064, 0.14], [0.073, 0.15], [0.073, 0.17], [0.063, 0.18], [0.06, 0.52], [0.05, 0.52], [0.05, 0.24], [0.001, 0.24]].map(p => new THREE.Vector2(...p)), 9); g.rotateX(-PI / 2);
    const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: 0x93a850 }), 2), M = new THREE.Matrix4(), R = new THREE.Matrix4(), base = []; m.castShadow = true; m.frustumCulled = false; this.group.add(m);
    for (const s of [1, -1]) {
      const ry = s > 0 ? 0.5 : 0.5 + PI, at = place(X * s, Z * s, ry), P = (m, g, a, y, b, o) => { const [x, z] = at(a, b); B.add(m, g, x, y, z, { ry, ...o }); }; base.push(new THREE.Matrix4().makeRotationY(ry).setPosition(X * s, 0.5, Z * s));
      for (const q of [-1, 1]) P('lac', cyl(0.028, 0.034, 0.64, 7), q * 0.115, 0.32, 0, { color: 0x7d8f45 }); P('lac', cyl(0.012, 0.012, 0.3, 5), 0, 0.5, 0, { rz: PI / 2, color: 0x5a4028 }); { const b = ball(0.19, 7); b.scale(1.2, 0.72, 1); P('stone', b, 0, 0.06, 0.62, { uv: 2, color: STONE, tint: mossy(1.3) }); }
      P('lac', cyl(0.04, 0.046, 1.02, 8), 0.5, 0.51, -0.4, { color: 0x86974a }); P('lac', cyl(0.03, 0.032, 0.62, 7), 0.25, 0.94, -0.4, { rz: PI / 2, color: 0x93a850 }); P('lac', cyl(0.007, 0.005, 0.26, 5), -0.05, 0.8, -0.4, { color: 0xd6eaf2 });
    }
    const turn = p => p < 13.2 ? 0.34 - 0.06 * (p / 13.2) ** 4 : p < 13.6 ? 0.28 - 0.8 * ((p - 13.2) / 0.4) ** 2 : p < 14.25 ? -0.52 : p < TAP ? -0.52 + 0.86 * ((p - 14.25) / 0.35) ** 2 : 0.34 - Math.abs(Math.sin((p - TAP) * 22)) * 0.07 * Math.exp((TAP - p) * 7), was = [];
    this.anim.push(t => { for (let i = 0; i < 2; i++) { const p = (t + i * 7.3) % T, a = turn(p), o = was[i] || { a: 9, p: 99 }; if (Math.abs(a - o.a) > 0.002) { m.setMatrixAt(i, M.multiplyMatrices(base[i], R.makeRotationX(a))); m.instanceMatrix.needsUpdate = true; o.a = a; } const s = i ? -1 : 1; if (o.p < 13.7 && p >= 13.7) this.wet({ x: 11 * s, z: 10.6 * s }); if (o.p < TAP && p >= TAP) this.say?.('kon', { x: X * s, y: 0.5, z: Z * s }); o.p = p; was[i] = o; } });
  }
  koi() { // 舞台の上の空を泳ぐ、光の錦鯉。泳ぎはシェーダーで動かす
    const P = [], N3 = [], C = [], A = [], put = (g, c, a) => { const q = g.index ? g.toNonIndexed() : g, p = q.attributes.position, n = q.attributes.normal; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N3.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(...c(p.getX(i), p.getY(i), p.getZ(i))); A.push(...a); } };
    const wid = t => 0.2 * Math.pow(Math.sin(Math.min(1, t * 1.02 + 0.03) * PI * 0.97), 0.72) * (1 - 0.5 * t) + 0.012;
    [[5.2, 8.9, 0, 0.26, 2.3, 0], [6.6, 10.2, 2.3, 0.21, 2.7, 1], [4.2, 10.9, 4.2, 0.3, 1.8, 2], [7.6, 9.4, 5.2, -0.2, 2, 1], [5.6, 11.8, 1.2, -0.24, 1.6, 0], [3.2, 9.7, 3.1, 0.34, 1.4, 2]].forEach(([R, y, ph, sp, k, h], f) => {
      const hue = [[2.1, 0.36, 0.06], [0.3, 1.5, 2.2], [2, 0.95, 0.12]][h], skin = (x, yy, z) => noise(z * 3.4 + f * 5, x * 4 + yy * 3 + f) > 0.42 ? hue : [0.3, 0.66, 0.86], fin = () => hue.map(v => v * 0.55 + 0.1), a = [R, y, ph, sp, k];
      put(sheet(8, 12, (u, v) => { const b = u * 6.2832, r = wid(v); return [Math.sin(b) * r * 0.82, Math.cos(b) * r * 1.12, 0.5 - v]; }), skin, a);
      const tri = (...q) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.flat(), 3)); g.computeVertexNormals(); put(g, fin, a); };
      tri([0, 0.02, -0.46], [0, 0.26, -0.8], [0, 0, -0.66]); tri([0, -0.02, -0.46], [0, 0, -0.66], [0, -0.26, -0.8]); tri([0, 0.18, 0.1], [0, 0.34, -0.04], [0, 0.13, -0.2]); for (const s of [-1, 1]) { tri([s * 0.13, -0.08, 0.26], [s * 0.4, -0.16, 0.1], [s * 0.13, -0.1, 0.08]); tri([s * 0.08, -0.13, -0.08], [s * 0.24, -0.22, -0.2], [s * 0.07, -0.12, -0.2]); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N3, 3)); g.setAttribute('c', new THREE.Float32BufferAttribute(C, 3)); const a1 = [], a2 = []; for (let i = 0; i < A.length; i += 5) { a1.push(A[i], A[i + 1], A[i + 2], A[i + 3]); a2.push(A[i + 4]); } g.setAttribute('a', new THREE.Float32BufferAttribute(a1, 4)); g.setAttribute('k', new THREE.Float32BufferAttribute(a2, 1));
    const m = this.fish = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { t: this.U.t },
      vertexShader: 'attribute vec3 c;attribute vec4 a;attribute float k;uniform float t;varying vec3 vc,n,v;varying float y;void main(){vec3 p=position;float w=smoothstep(.35,-.8,p.z);p.x+=sin(p.z*5.5+t*3.4+a.z*3.)*.16*w*w+sin(p.z*3.+t*3.4+a.z*3.)*.03;p*=k;float q=a.z+t*a.w,s=sign(a.w);vec3 f=vec3(-sin(q)*s,.0,cos(q)*s),r=vec3(f.z,0.,-f.x);mat3 m=mat3(r,vec3(0,1,0),f);vec3 o=vec3(cos(q)*a.x,a.y+sin(t*.5+a.z*2.)*.35,sin(q)*a.x);vec4 g=vec4(o+m*p,1.);n=m*normal;v=normalize(cameraPosition-g.xyz);y=g.y;vc=c;gl_Position=projectionMatrix*viewMatrix*g;}',
      fragmentShader: 'varying vec3 vc,n,v;varying float y;uniform float t;void main(){float f=pow(max(1.-abs(dot(normalize(n),v)),0.),1.5),s=.72+.28*sin(y*46.-t*5.);gl_FragColor=vec4(vc*(.34+f*.66)*s,.42+f*.3);\n#include <colorspace_fragment>\n}' })); m.frustumCulled = false; this.group.add(m);
  }
  falling() { // 舞い落ちるもみじ。カメラのまわりだけに降らせる
    const n = 170, P = [], S = [], C = [], out = []; for (let k = 0; k < 5; k++) { const b = (k - 2) * 0.86, l = 1 - Math.abs(k - 2) * 0.17; out.push([Math.sin(b) * l, Math.cos(b) * l], [Math.sin(b + 0.43) * 0.36, Math.cos(b + 0.43) * 0.36]); } out[9] = [0, -0.3];
    const hue = [[0.9, 0.16, 0.05], [1, 0.34, 0.06], [1, 0.55, 0.12], [0.75, 0.08, 0.05]]; for (let i = 0; i < n; i++) { const s = [rnd(0, 32), rnd(0, 11), rnd(0, 32), rnd(0, 6.28)], c = hue[i % 4]; for (let k = 0; k < 10; k++) for (const [x, y] of [[0, 0], out[k], out[(k + 1) % 10]]) { P.push(x * 0.085, y * 0.085, 0); S.push(...s); C.push(...c); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('s', new THREE.Float32BufferAttribute(S, 4)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); this.leafN = P.length / 3;
    const m = this.fall = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: this.U.t, e: { value: V() } }, vertexColors: true,
      vertexShader: 'attribute vec4 s;uniform float t;uniform vec3 e;varying vec3 c;void main(){float q=s.w,a=t*(1.1+fract(q)*1.6)+q*7.,b=t*(.7+fract(q*3.)*.9)+q*3.;vec3 p=position;p.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.yz;p.xz=mat2(cos(b),sin(b),-sin(b),cos(b))*p.xz;vec3 o=s.xyz;o.y=mod(o.y-t*(.55+fract(q*5.)*.4),11.);o.x+=sin(t*.9+q*4.)*.7+t*.5;o.z+=cos(t*.7+q*6.)*.6;o.xz=mod(o.xz-e.xz,32.)-16.+e.xz;float d=distance(o.xz,e.xz);p*=smoothstep(16.,12.,d)*smoothstep(.7,1.6,d)*smoothstep(0.,.4,o.y);c=color*(.62+.5*abs(sin(a)));gl_Position=projectionMatrix*viewMatrix*vec4(o+p,1.);}',
      fragmentShader: 'varying vec3 c;void main(){gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); m.frustumCulled = false; this.group.add(m); this.anim.push((t, cam) => m.material.uniforms.e.value.copy(cam.position));
  }

  // 足もとの様子。木の床（舞台、橋、社）か、水の中か
  foot(a) { const x = Math.abs(a.x), z = Math.abs(a.z); if (a.y > 0.5 && (x < 13.5 && z < 7.4 || a.y > 2.3 && z < 18)) return 'wood'; return a.y > 0.1 || x > POND.x || z > POND.z || x < 7 && z < 7 || x < 2.4 || z < 1.5 ? '' : 'water'; }
  kindAt(p) { return this.foot(p) === 'water' ? 'water' : 'stone'; } // 鉄がないので、火花は散らさない
  setRain() {}
  sees(cam) { fm.multiplyMatrices(cam.projectionMatrix, fv.copy(cam.matrixWorld).invert()); return fu.setFromProjectionMatrix(fm).intersectsBox(pool); }
  // 水面に波紋を出す
  wet(a, k = 1) { this.water.userData.U.rip.value[this.ri++ % 6].set(a.x, a.z, this.U.t.value, 0.085 * k); }
  update(t, cam) { this.sky.position.copy(cam.position); this.sky.material.uniforms.t.value = this.clouds.material.uniforms.t.value = this.U.t.value = this.water.userData.U.t.value = t; for (const f of this.anim) f(t, cam); if (!this.refl.on) { const on = this.sees(cam); for (const m of this.upside) m.visible = on; } }
  reflect(renderer, cam, extra = []) { // 池が画面に入っているときだけ、鏡像を描く
    if (this.sees(cam)) this.refl.render(renderer, this.scene, cam, [this.water, this.fall, ...extra]);
  }
  quality(q) {
    this.simple(q.simple); this.sun.castShadow = q.shadows; this.refl.on = q.reflect; this.water.userData.U.uOn.value = q.reflect ? 1 : 0; for (const m of this.upside) m.visible = false; for (const l of this.lamps) l.visible = !q.simple; this.fall.geometry.setDrawRange(0, q.simple ? 100 * 30 : Infinity); if (!q.reflect) this.refl.size(8, 8);
  }
}
