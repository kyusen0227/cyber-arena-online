// 自分で作る遊びの操作と画面。下の一覧から部品と色を選び、見ている先に置く、こわす、回す。
// 置けるかどうかと結果は craft.js が決める。ここは入力を読んで頼むだけ
import { CRAFT } from './config.js';
import { PARTS, KEYS, HUES, WORDS, cleanText } from './craft.js';
import { thumb, GLOW } from './craft-view.js';
import { esc } from './kit.js';

const $ = id => document.getElementById(id), hex = c => '#' + c.toString(16).padStart(6, '0'), LIT = new Set(['lamp', 'neon']);
export class CraftUi {
  // g = { audio, buzz, tip(文字), view() 見た目, ask(窓, 閉じたとき), leave() 銃を持ち直す, send(頼み) 置く・こわす }
  constructor(g) {
    this.g = g; this.on = false; this.pick = 'box'; this.rot = 0; this.hue = 0; this.text = WORDS[0]; this.sim = null;
    $('cparts').innerHTML = KEYS.map((k, i) => `<button data-k="${k}" aria-label="${PARTS[k].label}"><canvas width="96" height="72"></canvas><span>${PARTS[k].label}</span>${i < 10 ? `<kbd>${(i + 1) % 10}</kbd>` : ''}</button>`).join(''); $('chues').innerHTML = HUES.map((h, i) => `<button data-c="${i}" aria-label="${h.label}"></button>`).join('');
    $('craft').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !this.on) return; if (b.dataset.k) this.choose(b.dataset.k); else if (b.dataset.c) this.paint(+b.dataset.c); else if (b.id === 'cword') this.word(); });
    $('wordin').maxLength = CRAFT.text; $('words').innerHTML = WORDS.map(w => `<button type="button">${w}</button>`).join(''); $('words').addEventListener('click', e => { if (e.target.closest('button')) $('wordin').value = e.target.textContent; }); $('wordin').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('wordd').close(); } });
  }
  start(sim, me) { this.sim = sim; this.me = me; this.set(false, true); }
  stop() { if (this.sim) this.set(false, true); this.sim = null; }
  // 作れない理由。作れるなら空
  why() { const s = this.sim, m = this.me; return !s?.craft ? 'いまは作れない' : m.ride ? '乗り物を降りると作れる' : !m.alive || m.mech > 0 || m.chute || m.hop || m.sk ? 'いまは作れない' : m.hurtT < 4 || s.heat > 0 || s.foes(m, 18) ? '敵が近くにいる間は作れない' : ''; }
  set(on, quiet) {
    if (on) { const no = this.why(); if (no) { this.g.tip(no); return; } } if (this.on === on && !quiet) return; this.on = on; if (this.me) this.me.craft = on; this.held = { fire: true, ads: true, reload: true, skill: true }; this.next = 0; this.k = 0; this.aimed = null; this.g.view()?.show(null);
    $('craft').hidden = !on; for (const id of ['hud', 'touch']) $(id).classList.toggle('craft', on); for (const b of document.querySelectorAll('#touch [data-k]')) { b.dataset.h ||= b.textContent; b.textContent = on ? b.dataset.k : b.dataset.h; } if (on) { this.draw(); this.choose(this.pick, true); } else if (!quiet) this.g.leave(); if (!quiet) this.g.audio.play('ui');
  }
  choose(k, quiet) { this.pick = k; for (const b of $('cparts').children) { const me = b.dataset.k === k; b.setAttribute('aria-pressed', me); if (me) b.scrollIntoView({ block: 'nearest', inline: 'center' }); } $('cword').hidden = k !== 'sign'; $('cwordt').textContent = this.text; this.hues(); this.aimed = null; if (!quiet) this.g.audio.play('ui'); }
  paint(c) { this.hue = c; this.hues(); this.draw(); this.aimed = null; this.g.audio.play('ui'); }
  hues() { const lit = LIT.has(this.pick); [...$('chues').children].forEach((b, i) => { b.style.background = hex(lit ? GLOW[i] : HUES[i].c); b.setAttribute('aria-pressed', i === this.hue); }); }
  draw() { for (const b of $('cparts').children) thumb(b.firstChild, b.dataset.k, this.hue); }
  word() { $('wordin').value = this.text; this.g.ask('wordd', () => { this.text = cleanText($('wordin').value) || WORDS[0]; $('cwordt').textContent = this.text; this.aimed = null; }); }
  // 毎フレーム。入力を読んで、銃やスキルには渡さない
  drive(dt, input) {
    const H = input.hot, m = this.me, c = m?.cmd; if (!this.sim) { H.flip = H.word = false; H.turn = 0; H.num = -1; return; } if (H.flip) this.set(!this.on); else if (this.on && (m.hurtT < 0.3 || !m.alive || m.ride || m.mech > 0 || m.hop)) { const hit = m.hurtT < 0.3 && m.alive; this.set(false); if (hit) this.g.tip('攻撃された。作るのを中断した'); }
    if (this.on) {
      if (H.turn) { const n = KEYS.length; this.choose(KEYS[((KEYS.indexOf(this.pick) + Math.sign(H.turn)) % n + n) % n]); } if (H.num >= 0) this.choose(KEYS[H.num]); if (H.word && this.pick === 'sign') this.word();
      const W = this.held, hit = k => { const on = !!c[k], first = on && !W[k]; W[k] = on; return first; }, put = hit('fire'), cut = hit('ads'), C = this.sim.craft; if (hit('reload')) { this.rot = (this.rot + 1) % 4; this.aimed = null; this.g.audio.play('ui'); m.craftR = 1; } if (hit('skill')) this.paint((this.hue + 1) % HUES.length); this.next -= dt;
      const q = m.yaw / (Math.PI / 2), yaw = this.quad === undefined || Math.abs(q - this.quad) > 0.62 ? this.quad = Math.round(q) : this.quad, V = this.g.view(); // 斜めを向いたときに、向きが何度も入れ替わらないようにする
      if (c.ads) { const L = C.look(this.sim.eye(m), this.sim.aim(m.yaw, m.pitch)); V?.show(L?.p, false, true); this.aimed = null; if (cut || this.next <= 0) { if (L) { this.g.send({ cut: L.p }); m.craftX = 1; this.next = CRAFT.every; } else if (cut) this.g.tip('見ている先に、自分で置いた物がない'); } }
      else { if (!this.aimed || put || (this.k ^= 1)) this.aimed = C.aim(m, { k: this.pick, rot: this.rot, c: this.hue, t: this.text, quad: yaw }); const A = this.aimed, id = A.p?.q.join(); if (id !== this.id) { this.id = id; this.shape = A.p; } V?.show(this.shape, !A.why);
        const went = !this.last || Math.hypot(m.x - this.last.x, m.z - this.last.z) > 0.7 || Math.abs(m.yaw - this.last.yaw) + Math.abs(m.pitch - this.last.pitch) > 0.14; if (put || c.fire && this.next <= 0 && !A.why && (went || this.pick === 'floor')) { // 押し続けたときは、動くか見回したときだけ次を置く
        if (!A.why) { this.g.send({ put: A.p.q }); this.next = CRAFT.every * (put ? 1.6 : 1); this.last = { x: m.x, z: m.z, yaw: m.yaw, pitch: m.pitch }; this.aimed = null; } else this.g.tip(A.why), this.g.audio.play('no'); } }
      const n = `${C.list.length}/${CRAFT.max}`; if (this.n !== n) { this.n = n; $('ccount').textContent = n; } c.fire = c.ads = c.reload = c.skill = c.nade = false;
    }
    H.flip = H.word = false; H.turn = 0; H.num = -1;
  }
}
