// 炎、煙、粉じん。全部の粒を1回で描く。熱い粒は光を足し、冷えると光をさえぎる煙に変わる。
import * as THREE from 'three';

const N = 170, rnd = (a, b) => a + Math.random() * (b - a);
export class Puffs {
  constructor(scene, tex) {
    const q = new THREE.PlaneGeometry(1, 1), g = this.g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position);
    const A = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a.array; }; this.P = A('aP', 4); this.Q = A('aQ', 4); this.C = A('aC', 3); g.instanceCount = 0;
    this.U = { t: { value: tex }, amb: { value: new THREE.Color(1, 1, 1) } };
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      // aP=位置と大きさ aQ=[進み具合0-1, 熱さ, 回転, 濃さ]
      vertexShader: 'attribute vec4 aP,aQ;attribute vec3 aC;varying vec2 u;varying vec4 q;varying vec3 c;varying float up;void main(){float s=sin(aQ.z),k=cos(aQ.z);vec2 p=vec2(position.x*k-position.y*s,position.x*s+position.y*k);u=position.xy+.5;up=p.y;q=aQ;c=aC;vec4 v=viewMatrix*vec4(aP.xyz,1.);v.xy+=p*aP.w;v.z+=aP.w*.18;gl_Position=projectionMatrix*v;}',
      fragmentShader: `varying vec2 u;varying vec4 q;varying vec3 c;varying float up;uniform sampler2D t;uniform vec3 amb;
        void main(){float r=length(u-.5)*2.;if(r>1.)discard;vec2 o=vec2(fract(q.z*3.7),fract(q.z*7.3));float n=texture2D(t,u*.55+o+vec2(0.,q.x*.18)).r*.62+texture2D(t,u*1.25-o).r*.38;
          float body=smoothstep(1.,.25,r),d=body*smoothstep(q.x*.62+.12,q.x*.62+.46,n*.75+body*.45);if(d<.004)discard;
          float heat=clamp(q.y*(1.35-q.x*2.1)*(.35+n*1.1)*(.45+body*.8),0.,1.5);
          vec3 fire=vec3(1.05,.3,.05)*smoothstep(.12,.75,heat)+vec3(.55,.62,.3)*smoothstep(.72,1.3,heat);
          vec3 lit=c*amb*(.5+.5*smoothstep(-.5,.5,up+(n-.5)*.7));float a=d*q.w*(1.-smoothstep(.25,.8,heat)*.75);
          gl_FragColor=vec4(lit*a+fire*d*min(1.,q.w*1.3),a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    m.frustumCulled = false; m.renderOrder = 4; scene.add(m); this.list = [];
  }
  // heat>0 で炎から始まる。grow=広がる倍率
  add(at, v, { size = 0.5, life = 0.7, op = 0.35, color = 0xa8a4b4, heat = 0, grow = 1.8, drag = 1.5, rise = 0 } = {}) {
    if (this.thin && (this.skip = !this.skip)) return; if (this.thin) op = Math.min(0.9, op * 1.45); // 軽い画質では粒を半分にし、1粒を濃くする
    if (this.list.length >= N) this.list.shift(); this.list.push({ x: at.x, y: at.y, z: at.z, vx: v.x, vy: v.y, vz: v.z, t: 0, life: life * rnd(0.85, 1.15), size, op, heat, grow, drag, rise, rot: rnd(0, 6.28), spin: rnd(-0.5, 0.5), c: new THREE.Color(color) });
  }
  update(dt, cam) {
    const L = this.list = this.list.filter(p => (p.t += dt / p.life) < 1); for (const p of L) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k + p.rise * dt; p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt; }
    if (cam) { const c = cam.position; for (const p of L) p.d = (p.x - c.x) ** 2 + (p.y - c.y) ** 2 + (p.z - c.z) ** 2; L.sort((a, b) => b.d - a.d); } // 奥から順に重ねる
    L.forEach((p, i) => { const e = 1 - (1 - p.t) ** 2.4; this.P.set([p.x, p.y, p.z, p.size * (1 + (p.grow - 1) * e)], i * 4); this.Q.set([p.t, p.heat, p.rot, p.op * Math.min(1, p.t * 14)], i * 4); this.C.set([p.c.r, p.c.g, p.c.b], i * 3); });
    this.g.instanceCount = L.length; this.mesh.visible = L.length > 0; if (L.length) for (const n of ['aP', 'aQ', 'aC']) this.g.attributes[n].needsUpdate = true;
  }
  clear() { this.list = []; }
}
