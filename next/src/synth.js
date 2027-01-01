// その場で音を作るための小さな道具。BGM(music.js)と効果音(sfx.js)で使う
export const hz = m => 440 * 2 ** ((m - 69) / 12), Off = () => window.OfflineAudioContext || window.webkitOfflineAudioContext;
const shape = k => { const a = new Float32Array(1025); for (let i = 0; i < 1025; i++) a[i] = Math.tanh((i / 512 - 1) * k) / Math.tanh(k); return a; };
// 作りかけの音をつなぐ小さな道具
export class Kit {
  constructor(c, noise, at = 0) { this.c = c; this.o = c.destination; this.noise = noise; this.at = at; } // at をずらすと、ざらつきの違う音になる
  gain(v, to = this.o) { const g = this.c.createGain(); g.gain.value = v; g.connect(to); return g; }
  env(to, a, d, v = 1, t = 0, sus = 0.0001) { const g = this.gain(0, to); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sus * v), t + a + d); return g; }
  osc(type, f, to, { det = 0, t = 0, to2, dt = 0.1, vib = 0 } = {}) { const o = this.c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (to2) o.frequency.exponentialRampToValueAtTime(to2, t + dt); o.detune.value = det; if (vib) { const l = this.c.createOscillator(), g = this.c.createGain(); l.frequency.value = 5.4; g.gain.setValueAtTime(0, 0); g.gain.setValueAtTime(0, 0.22); g.gain.linearRampToValueAtTime(vib, 0.6); l.connect(g); g.connect(o.detune); l.start(); } o.connect(to); o.start(t); return o; }
  ns(to, t = 0) { const s = this.c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.connect(to); s.start(t, (t * 1.7 + this.at) % 1); return s; }
  fil(type, f, to = this.o, q = 0.7) { const l = this.c.createBiquadFilter(); l.type = type; l.frequency.value = f; l.Q.value = q; l.connect(to); return l; }
  sweep(l, a, b, d, t = 0) { l.frequency.setValueAtTime(a, t); l.frequency.exponentialRampToValueAtTime(b, t + d); return l; }
  drive(k, to = this.o) { const s = this.c.createWaveShaper(); s.curve = shape(k); s.oversample = '4x'; s.connect(to); return s; }
  pan(p, to = this.o) { if (!this.c.createStereoPanner) return to; const n = this.c.createStereoPanner(); n.pan.value = p; n.connect(to); return n; }
}
export const seeded = (c, sec) => { const b = c.createBuffer(1, Math.ceil(c.sampleRate * sec), c.sampleRate), d = b.getChannelData(0); let s = 20261; for (let i = 0; i < d.length; i++) { s = s * 16807 % 2147483647; d[i] = s / 1073741823.5 - 1; } return b; };
export const render = c => new Promise((ok, no) => { c.oncomplete = e => ok(e.renderedBuffer); const p = c.startRendering(); p?.catch?.(no); }); // 古いSafariは約束を返さない
