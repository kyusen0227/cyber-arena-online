// 光のにじみ、色の仕上げ、画質の切り替え
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const QUALITY = {
  // simple=軽い材質 tex=画像の細かさ
  low: { label: '軽い', post: false, shadows: false, reflect: false, dpr: 1, msaa: 0, simple: true, tex: 0.5 },
  mid: { label: '標準', post: true, shadows: true, reflect: false, dpr: 1.25, msaa: 2, simple: false, tex: 1 },
  high: { label: '高い', post: true, shadows: true, reflect: true, dpr: 1.5, msaa: 4, simple: false, tex: 1 },
};
const Grade = {
  uniforms: { tDiffuse: { value: null }, t: { value: 0 }, hurt: { value: 0 }, low: { value: 0 }, ads: { value: 0 }, vig: { value: 0.62 } },
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse;uniform float t,hurt,low,ads,vig;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23))+t)*43758.5);}
    void main(){vec2 c=u-.5;float r=dot(c,c);vec2 o=c*r*(.006+hurt*.03);vec3 k=vec3(texture2D(tDiffuse,u+o).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-o).b);
      float l=dot(k,vec3(.25,.65,.1));k=mix(vec3(l),k,1.08-low*.75);k+=vec3(-.008,.0,.018)*(1.-l)*(1.-l);k=mix(k,k*k*(3.-2.*k),.18);
      k*=1.-r*(vig+ads*.55+low*.5);k=mix(k,vec3(.55,.03,.03),smoothstep(.12,.6,r)*(hurt*.75+low*.35*(.8+.2*sin(t*5.))));
      k+=(h(u*vec2(1920.,1080.))-.5)*.022;gl_FragColor=vec4(k,1.);}`,
};
export class Post {
  constructor(r, scene, cam, vm) { Object.assign(this, { r, scene, cam, vm }); r.toneMapping = THREE.ACESFilmicToneMapping; }
  look(L) { this.L = L; this.r.toneMappingExposure = L.exposure; if (this.bloom) { this.bloom.strength = L.bloom; this.bloom.threshold = L.threshold; this.grade.uniforms.vig.value = L.vig; } }
  quality(q, w, h) {
    this.q = q; for (const p of this.comp?.passes || []) p.dispose(); this.comp?.dispose(); this.comp = this.bloom = null; if (!q.post) return;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.msaa }), C = this.comp = new EffectComposer(this.r, rt); this.gun = new RenderPass(this.vm.scene, this.vm.cam); this.gun.clear = false; this.gun.clearDepth = true;
    C.addPass(new RenderPass(this.scene, this.cam)); C.addPass(this.gun); this.bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.42, 0.62, 1.0); C.addPass(this.bloom); C.addPass(new OutputPass()); this.grade = new ShaderPass(Grade); C.addPass(this.grade); if (this.L) this.look(this.L);
  }
  // 使う材質を、裏で並べて準備する。描く先で中身が変わるので、本番と同じ所に向けて行う。待つのは長くて4秒
  async warm() {
    const r = this.r; r.setRenderTarget(this.comp?.readBuffer || null); const p = [r.compileAsync(this.scene, this.cam), r.compileAsync(this.vm.scene, this.vm.cam)]; r.setRenderTarget(null);
    await Promise.race([Promise.allSettled(p), new Promise(f => setTimeout(f, 4000))]);
  }
  size(w, h, dpr) { if (this.comp) { this.comp.setPixelRatio(dpr); this.comp.setSize(w, h); } }
  render(gun, u) { if (this.comp) { this.gun.enabled = gun; for (const k in u) this.grade.uniforms[k].value = u[k]; this.comp.render(); return; } const r = this.r; r.autoClear = true; r.render(this.scene, this.cam); if (gun) { r.autoClear = false; r.clearDepth(); r.render(this.vm.scene, this.vm.cam); r.autoClear = true; } }
}
