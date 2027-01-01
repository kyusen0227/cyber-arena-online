// 顔の画像。選んだ写真を端末の中で小さな正方形に作り直し、頭の前の面に貼る。
import * as THREE from 'three';
import { FACE_SIZE as S, cleanFace } from './protocol.js';

// 頭の骨に付ける面。体と同じ uniform を使うので、透明化や撃破の演出も一緒にかかる
export class FacePlate {
  constructor(head, geometry, U) {
    const c = this.c = document.createElement('canvas'); c.width = c.height = S; const t = this.t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.head = head;
    const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.1, roughness: 0.62, metalness: 0, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
    m.onBeforeCompile = s => { for (const k of ['uHit', 'uGone', 'uVis']) s.uniforms[k] = U[k]; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHit,uGone,uVis;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif(uGone>.25||uVis<1.&&fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00584))))>uVis)discard;').replace('#include <opaque_fragment>', 'outgoingLight+=vec3(1.3,1.,.9)*uHit*.25;\n#include <opaque_fragment>'); };
    m.customProgramCacheKey = () => 'face'; this.m = new THREE.Mesh(geometry, m); this.m.receiveShadow = true; this.m.visible = false; head.add(this.m);
  }
  set(url) { // 読み込みが終わるまでは出さない。大きすぎる画像は描かない
    if (url === this.url) return; this.url = url; if (!url) { this.m.visible = false; return; }
    const i = new Image(); i.onload = () => { if (this.url !== url || i.naturalWidth > S * 2 || i.naturalHeight > S * 2) return; this.draw(i); this.m.visible = true; }; i.src = url;
  }
  draw(i) { // たまご形に切り抜き、ふちを少し暗くして面の厚みに見せる
    const g = this.c.getContext('2d'), oval = k => { g.beginPath(); g.ellipse(S / 2, S / 2, S * 0.405 * k, S * 0.49 * k, 0, 0, 7); }; g.clearRect(0, 0, S, S); g.save(); oval(1); g.clip(); g.drawImage(i, 0, 0, S, S); g.lineWidth = 7; g.strokeStyle = 'rgba(16,14,22,.35)'; oval(1); g.stroke(); g.lineWidth = 3; g.strokeStyle = 'rgba(16,14,22,.8)'; g.stroke(); g.restore(); this.t.needsUpdate = true;
  }
  dispose() { this.url = null; this.head.remove(this.m); this.t.dispose(); this.m.material.dispose(); }
}

// 位置と大きさを合わせる画面
export class FaceEditor {
  constructor(canvas, zoom, onChange) {
    Object.assign(this, { canvas, zoom, onChange, img: null, x: 0, y: 0 }); canvas.width = canvas.height = 320; const g = this.g = canvas.getContext('2d'); let p = null; g.imageSmoothingQuality = 'high';
    canvas.addEventListener('pointerdown', e => { if (!this.img) return; p = e; canvas.setPointerCapture(e.pointerId); }); canvas.addEventListener('pointermove', e => { if (!p) return; const k = 320 / canvas.clientWidth; this.move((e.clientX - p.clientX) * k, (e.clientY - p.clientY) * k); p = e; });
    for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { if (p) { p = null; this.commit(); } });
    canvas.addEventListener('keydown', e => { const d = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[e.key]; if (d && this.img) { e.preventDefault(); this.move(...d); this.commit(); } });
    zoom.addEventListener('input', () => this.move(0, 0)); zoom.addEventListener('change', () => this.commit());
  }
  // 端末の中だけで読む。どこにも送らない
  async load(file) { const url = URL.createObjectURL(file); try { await this.open(url); } finally { URL.revokeObjectURL(url); } this.commit(); }
  open(url) { return new Promise((ok, ng) => { const i = new Image(); i.onload = () => { if (!i.naturalWidth) return ng(new Error('image')); this.img = i; this.x = this.y = 0; this.zoom.value = 1; this.move(0, 0); ok(); }; i.onerror = () => ng(new Error('image')); i.src = url; }); }
  clear() { this.img = null; this.paint(); }
  rect(n) { const i = this.img, k = n / Math.min(i.naturalWidth, i.naturalHeight) * this.zoom.value, w = i.naturalWidth * k, h = i.naturalHeight * k; return [(n - w) / 2 + this.x * n / 320, (n - h) / 2 + this.y * n / 320, w, h]; }
  move(dx, dy) { if (!this.img) return; this.x += dx; this.y += dy; const [, , w, h] = this.rect(320), a = (w - 320) / 2, b = (h - 320) / 2; this.x = Math.max(-a, Math.min(a, this.x)); this.y = Math.max(-b, Math.min(b, this.y)); this.paint(); }
  paint() { const g = this.g; g.clearRect(0, 0, 320, 320); if (!this.img) return; g.drawImage(this.img, ...this.rect(320)); g.fillStyle = 'rgba(18,12,26,.66)'; g.beginPath(); g.rect(0, 0, 320, 320); g.ellipse(160, 160, 320 * 0.405, 320 * 0.49, 0, 0, 7); g.fill('evenodd'); g.strokeStyle = '#f4f1ea'; g.lineWidth = 3; g.beginPath(); g.ellipse(160, 160, 320 * 0.405, 320 * 0.49, 0, 0, 7); g.stroke(); }
  commit() { // 小さく描き直す。元の画像に入っている撮影場所などの情報はここで消える
    if (!this.img) return; const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#8a7c74'; g.fillRect(0, 0, S, S); g.drawImage(this.img, ...this.rect(S));
    for (const q of [0.86, 0.72, 0.55, 0.38]) { const d = cleanFace(c.toDataURL('image/jpeg', q)); if (d) return this.onChange(d); }
  }
}
