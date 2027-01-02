// キーボード・マウス、タッチ、ゲームパッドを1つの入力(cmd)にまとめる
import { assist } from './assist.js';
import { WEAPONS } from './config.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), $ = id => document.getElementById(id);
export const DRAG = { x: 1.8, y: 1.05 }, TILT = 1.4; // 指で1px なぞったときの動き（上下は控えめ。真上や真下まで振れないように）と、見上げ・見下ろしの限界（約80度）
export class Input {
  constructor(canvas, opt, { onPause, onTab }) {
    Object.assign(this, { canvas, opt, active: false, keys: {}, mouse: {}, dx: 0, dy: 0, lock: false, noLock: false, stick: { f: 0, r: 0 }, t: {}, touch: matchMedia('(pointer:coarse)').matches, slideQ: false, adsT: false, pad: { f: 0, r: 0 }, aid: { id: -1 }, hot: { flip: false, word: false, turn: 0, num: -1 }, padT: -99, now: 0 }); // padT=最後にゲームパッドを触った時刻
    addEventListener('keydown', e => { if (e.target.matches?.('input,select')) return; if (e.code === 'Tab' && this.active) { e.preventDefault(); onTab(true); } if (this.active && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (e.repeat) return; this.keys[e.code] = true; if ((e.code === 'KeyC' || e.code === 'ControlLeft') && this.active) this.slideQ = true; if (e.code === 'KeyQ' && this.active) this.skillQ = true; if (e.code === 'KeyG' && this.active) this.nadeQ = true; if (this.active) { const H = this.hot; if (e.code === 'KeyB') H.flip = true; else if (e.code === 'KeyT') H.word = true; else if (/^Digit\d$/.test(e.code)) H.num = (+e.code[5] + 9) % 10; } if (e.code === 'Escape' && this.active && this.noLock) onPause(); });
    addEventListener('wheel', e => { if (this.active && e.deltaY) this.hot.turn = Math.sign(e.deltaY); }, { passive: true }); // hot=自分で作る遊びの操作。flip=始める・終わる turn=となりの部品 num=部品の番号 word=看板の文字
    addEventListener('keyup', e => { this.keys[e.code] = false; if (e.code === 'Tab') onTab(false); }); addEventListener('blur', () => { this.reset(); onTab(false); }); // Alt+Tab で窓を離れると、キーを離した知らせが来ない
    addEventListener('mousedown', e => { if (!this.active || this.touch || e.target.closest?.('button,.panel')) return; if (!this.lock && !this.noLock) this.request(true); this.mouse[e.button] = true; }); addEventListener('mouseup', e => { this.mouse[e.button] = false; }); addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => { if (!this.active || this.touch || !(this.lock || this.noLock)) return; if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return; this.dx += e.movementX; this.dy += e.movementY; this.padT = -99; });
    document.addEventListener('pointerlockchange', () => { const was = this.lock; this.lock = document.pointerLockElement === canvas; if (this.lock) { this.denied = 0; $('clickme').hidden = true; } if (was && !this.lock && this.active) onPause(); });
    this.initTouch(onPause);
  }
  // クリックなしで始まった試合では、ブラウザーがマウスの固定を断る。次のクリックでやり直し、それも続けて断られたら固定なしで動かす
  request(click) {
    if (this.touch) return; const ng = () => { if (!this.active || this.lock) return; if (click && ++this.denied >= 3) this.noLock = true; $('clickme').hidden = this.noLock || this.soft; };
    try { const p = this.canvas.requestPointerLock(); p?.catch?.(ng); } catch { ng(); }
  }
  start() { this.active = true; this.denied = 0; this.reset(); this.request(); $('touch').hidden = !this.touch; }
  stop() { this.active = false; $('clickme').hidden = true; this.reset(); $('touch').hidden = true; if (document.pointerLockElement) document.exitPointerLock(); }
  reset() { this.keys = {}; this.mouse = {}; this.stick = { f: 0, r: 0 }; this.t = {}; this.dx = this.dy = 0; this.slideQ = this.skillQ = this.nadeQ = false; Object.assign(this.hot, { flip: false, word: false, turn: 0, num: -1 }); }
  initTouch(onPause) {
    const root = $('touch'), knob = $('knob'), base = $('stick'); let sid = null, lid = null, sx = 0, sy = 0, lx = 0, ly = 0;
    const look = e => { this.dx += (e.clientX - lx) * DRAG.x; this.dy += (e.clientY - ly) * DRAG.y; lx = e.clientX; ly = e.clientY; };
    root.addEventListener('pointerdown', e => { e.preventDefault(); const b = e.target.closest('[data-b]'); if (b) { const k = b.dataset.b; if (k === 'pause' || k === 'map') return onPause(); if (k === 'craft') this.hot.flip = true; if (k === 'ads' && !root.classList.contains('craft')) { this.adsT = !this.adsT; b.classList.toggle('on', this.adsT); } else this.t[k] = true; if (k === 'slide') this.slideQ = true; if (k === 'skill') this.skillQ = true; if (k === 'nade') this.nadeQ = true; if (k === 'fire' || k === 'nade') { lid = e.pointerId; lx = e.clientX; ly = e.clientY; } b.setPointerCapture(e.pointerId); return; }
      if (e.clientX < innerWidth * 0.45 && sid === null) { sid = e.pointerId; sx = e.clientX; sy = e.clientY; base.style.left = sx + 'px'; base.style.top = sy + 'px'; base.classList.add('on'); } else if (lid === null) { lid = e.pointerId; lx = e.clientX; ly = e.clientY; } root.setPointerCapture(e.pointerId); });
    root.addEventListener('pointermove', e => { if (e.pointerId === sid) { const dx = e.clientX - sx, dy = e.clientY - sy, l = Math.hypot(dx, dy), m = Math.min(1, l / 52); this.stick.r = l ? dx / l * m : 0; this.stick.f = l ? -dy / l * m : 0; knob.style.transform = `translate(${this.stick.r * 44}px,${-this.stick.f * 44}px)`; } else if (e.pointerId === lid) look(e); });
    const up = e => { const b = e.target.closest?.('[data-b]'); if (b) this.t[b.dataset.b] = false; if (e.pointerId === lid) lid = null; if (e.pointerId === sid) { sid = null; this.stick = { f: 0, r: 0 }; knob.style.transform = ''; base.classList.remove('on'); } }; root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
  }
  gamepad(dt) {
    const g = [...(navigator.getGamepads?.() || [])].find(Boolean); this.pad = { f: 0, r: 0 }; if (!g) return; if (g.buttons.some(q => q.pressed) || g.axes.some(q => Math.abs(q) > 0.25)) { this.padT = this.now; this.dev = g; } const z = v => Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86, b = i => !!g.buttons[i]?.pressed, P = this.pad; P.f = -z(g.axes[1]); P.r = z(g.axes[0]); const k = dt * 1250; this.dx += z(g.axes[2]) * Math.abs(z(g.axes[2])) ** 0.5 * k; this.dy += z(g.axes[3]) * Math.abs(z(g.axes[3])) ** 0.5 * k * 0.7; P.fire = b(7); P.ads = b(6); P.skill = b(5); P.nade = b(4); P.use = b(3); P.jump = b(0); P.reload = b(2); P.sprint = b(10) || Math.hypot(P.f, P.r) > 0.95; P.crouch = b(1); const up = b(12), side = b(15) - b(14); if (up && !this.pu) this.hot.flip = true; if (side && !this.ps) this.hot.turn = side; this.pu = up; this.ps = side; if (b(1) && !this.pb) this.slideQ = true; this.pb = b(1);
  }
  // ゲームパッドのメニューボタンを押した瞬間だけ true。止めている間も読む
  menu() { const g = [...(navigator.getGamepads?.() || [])].find(Boolean), on = !!(g?.buttons[8]?.pressed || g?.buttons[9]?.pressed), hit = on && !this.pm; this.pm = on; return hit; }
  get soft() { return this.touch || this.now - this.padT < 4; } // 指かスティックで狙っている
  // 手応えの振動
  buzz(ms, k = 0.5) {
    if (!this.opt.buzz || !this.soft) return; try { if (this.touch) navigator.vibrate?.(ms); else this.dev?.vibrationActuator?.playEffect('dual-rumble', { duration: ms * 1.6, strongMagnitude: k, weakMagnitude: Math.min(1, k * 1.3) })?.catch?.(() => {}); } catch { /* 振動できない端末 */ }
  }
  apply(a, dt, sim) { // 視点と行動を反映する。戻り値は銃の揺れに使う
    this.now += dt; this.gamepad(dt); const k = this.keys, c = a.cmd, P = this.pad, T = this.t, S = this.stick, W = WEAPONS[a.weapon];
    const ar = dt * 900; if (k.ArrowLeft) this.dx -= ar; if (k.ArrowRight) this.dx += ar; if (k.ArrowUp) this.dy -= ar * 0.7; if (k.ArrowDown) this.dy += ar * 0.7;
    const act = this.dx || this.dy || S.f || S.r || P.f || P.r || T.fire || P.fire, aid = this.soft && sim && !a.ride ? assist(sim, a, this.aid, this.opt.assist, act) : 1, s = 0.0022 * this.opt.sens * (c.ads ? W.aimT ? 1 + (W.adsSens - 1) * a.aim : W.adsSens : 1) * aid, look = { dx: this.dx, dy: this.dy }; a.yaw -= this.dx * s; a.pitch = clamp(a.pitch - this.dy * s * (this.opt.invert ? -1 : 1), -TILT, TILT); this.dx = this.dy = 0;
    c.f = clamp((k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0) + S.f + P.f, -1, 1); c.r = clamp((k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) + S.r + P.r, -1, 1);
    c.fire = !!(this.mouse[0] || k.KeyF || T.fire || P.fire); c.ads = !!(this.mouse[2] || k.KeyV || this.adsT || a.craft && T.ads || P.ads) && a.reload <= 0 && !(a.nadeH > 0); c.jump = !!(k.Space || T.jump || P.jump); c.reload = !!(k.KeyR || T.reload || P.reload); c.skill = !!(this.skillQ || k.KeyQ || T.skill || P.skill); this.skillQ = false; c.use = !!(k.KeyE || T.use || P.use); c.nade = !!(this.nadeQ || k.KeyG || T.nade || P.nade) && !(a.mech > 0); this.nadeQ = false;
    if (a.mech > 0) { if (this.adsT) { this.adsT = false; document.querySelector('#touch [data-b=ads]').classList.remove('on'); } c.skill ||= c.ads; c.ads = false; } // メックでは「狙う」もパンチになる
    c.sprint = !!(k.ShiftLeft || P.sprint || this.opt.autoSprint || S.f > 0.85); const mv = Math.hypot(a.vx, a.vz); c.slide = this.slideQ && mv > 5.5; c.crouch = !!(k.KeyC || k.ControlLeft || P.crouch || T.slide); this.slideQ = false; return look;
  }
}
