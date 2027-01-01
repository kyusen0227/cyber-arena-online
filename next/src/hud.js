// 画面表示。戦闘中は必要なものだけを出す
import { RIFLE, MATCH, TEAM } from './config.js';
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export class Hud {
  constructor() { this.last = {}; this.dirs = []; this.hmT = 0; }
  set(id, v) { if (this.last[id] !== v) { this.last[id] = v; $(id).textContent = v; } }
  show(on) { $('hud').hidden = !on; }
  reset() { $('feed').innerHTML = ''; $('dirs').innerHTML = ''; this.dirs = []; $('banner').className = ''; this.last = {}; $('tips').classList.remove('gone'); clearTimeout(this.tipT); this.tipT = setTimeout(() => $('tips').classList.add('gone'), 12000); }
  update(sim, me, dt, spreadPx, ads) {
    this.set('s0', sim.score[0]); this.set('s1', sim.score[1]); const t = Math.ceil(sim.time); this.set('time', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`); $('b0').style.transform = `scaleX(${sim.score[0] / MATCH.target})`; $('b1').style.transform = `scaleX(${sim.score[1] / MATCH.target})`;
    this.set('hp', Math.ceil(me.hp)); $('hpbar').style.transform = `scaleX(${me.hp / MATCH.hp})`; $('vital').classList.toggle('low', me.hp <= 35 && me.alive); this.set('ammo', me.ammo); $('gunbox').classList.toggle('low', me.ammo <= 8 && !me.reload); $('gunbox').classList.toggle('rl', me.reload > 0); $('rlbar').style.transform = `scaleX(${me.reload > 0 ? 1 - me.reload / RIFLE.reload : 0})`;
    const x = $('cross'); x.style.setProperty('--g', spreadPx.toFixed(1) + 'px'); x.style.opacity = me.alive ? Math.max(0, 1 - ads * 2.2) : 0; this.hmT = Math.max(0, this.hmT - dt); $('hm').style.opacity = Math.min(1, this.hmT * 7); $('hm').style.setProperty('--s', (1 + this.hmT * 1.6).toFixed(2));
    for (const d of this.dirs) { d.t -= dt; const a = Math.atan2(-(d.x - me.x), -(d.z - me.z)) - me.yaw; d.el.style.transform = `rotate(${-a}rad)`; d.el.style.opacity = Math.max(0, d.t); if (d.t <= 0) d.el.remove(); } this.dirs = this.dirs.filter(d => d.t > 0);
    $('dead').hidden = me.alive || sim.phase === 'end'; if (!me.alive) this.set('respawn', Math.max(1, Math.ceil(me.respawn)));
  }
  hit(head, dead) { this.hmT = dead ? 0.34 : 0.17; $('hm').className = dead ? 'dead' : head ? 'head' : ''; }
  from(x, z) { const el = document.createElement('i'); $('dirs').append(el); this.dirs.push({ el, x, z, t: 1.1 }); if (this.dirs.length > 5) this.dirs.shift().el.remove(); }
  feed(a, e, head, me) { const d = document.createElement('div'); d.className = a === me || e === me ? 'mine' : ''; d.innerHTML = `<b class="t${a.team}">${esc(a.name)}</b><svg viewBox="0 0 44 14"><path d="M2 4h22l2 2h15v2H27l-2 2h-7l-2 4h-4l1-4H7l-2 2H2z"/></svg>${head ? '<em>HEAD</em>' : ''}<b class="t${e.team}">${esc(e.name)}</b>`; $('feed').prepend(d); while ($('feed').children.length > 5) $('feed').lastChild.remove(); setTimeout(() => d.classList.add('out'), 4500); setTimeout(() => d.remove(), 5000); }
  banner(t, sub = '', cls = '', ms = 1300) { const b = $('banner'); b.innerHTML = `<strong>${esc(t)}</strong><span>${esc(sub)}</span>`; b.className = ''; void b.offsetWidth; b.className = 'on ' + cls; clearTimeout(this.bt); this.bt = setTimeout(() => b.className = '', ms); }
  table(sim, me) { const row = a => `<tr class="${a === me ? 'me' : ''}"><td>${esc(a.name)}</td><td>${a.kills}</td><td>${a.deaths}</td><td>${a.shots ? Math.round(a.hits / a.shots * 100) : 0}%</td></tr>`; return [0, 1].map(t => `<table class="t${t}"><caption>${TEAM[t].name}<b>${sim.score[t]}</b></caption><thead><tr><th>プレイヤー</th><th>撃破</th><th>被撃破</th><th>命中</th></tr></thead><tbody>${sim.actors.filter(a => a.team === t).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths).map(row).join('')}</tbody></table>`).join(''); }
}
