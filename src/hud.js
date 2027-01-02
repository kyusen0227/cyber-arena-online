// 画面表示。戦闘中は必要なものだけを出す
import { Radar } from './radar.js';
import { WEAPONS, CLASSES, SKILL, ZONE, TEAM, MECH, GRENADE } from './config.js';
import { worth } from './kit.js';
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// 目印を出す縦の位置。used=重ねたくない所（ほかの目印や、画面の表示）の中心と大きさ。ぶつかるときは、いま出ている所(now)に近い方へずらす。迷ったら、照準にかからない上へ。空きがなければ、そのまま
export function slot(py, now, px, w, tall, used, H) {
  const L = used.filter(u => Math.abs(u.px - px) < (u.w + w) / 2), free = v => v > tall / 2 && v < H - tall / 2 && L.every(u => Math.abs(u.py - v) > (u.tall + tall) / 2 - 0.1);
  return free(py) ? py : L.flatMap(u => [-1, 1].map(s => u.py + s * (u.tall + tall) / 2)).filter(free).map(v => [Math.abs(v - now) + (v > py ? 30 : 0), v]).sort((a, b) => a[0] - b[0])[0]?.[1] ?? py;
}
export class Hud {
  constructor() { this.last = {}; this.dirs = []; this.hmT = 0; this.pops = []; this.radar = new Radar($('radar')); }
  set(id, v) { if (this.last[id] !== v) { this.last[id] = v; $(id).textContent = v; } }
  show(on) { $('hud').hidden = !on; }
  mode(m) { for (const i of ['hud', 'touch', 'pause', 'result']) for (const k of ['range', 'roam']) $(i).classList.toggle(k, m === k); const open = m === 'roam'; document.body.classList.toggle('roaming', open); $('ptitle').textContent = open ? '地図' : '一時停止'; $('resume').textContent = open ? '探索に戻る' : '試合に戻る'; $('quit').textContent = open ? 'タイトルへ' : '試合をやめる'; }
  reset() { this.zoned = false; this.radar.reset(); $('dmg').innerHTML = ''; this.pops = []; $('feed').innerHTML = ''; $('dirs').innerHTML = ''; this.dirs = []; $('banner').className = ''; this.last = {}; this.coach(null); $('touch').classList.remove('dead'); }
  // 操作の案内。dev は 0=タッチ 1=キーボード 2=ゲームパッド
  coach(s, me, dev) {
    const v = s ? s.k + dev : ''; if (this.last.coach === v) return; this.last.coach = v; for (const b of document.querySelectorAll('#touch .hint')) b.classList.remove('hint'); $('coach').classList.toggle('on', !!s); if (!s) return;
    $('coachk').textContent = s.key[dev]; $('coacht').textContent = s.text(me); if (!dev && s.b) document.querySelector(`#touch [data-b=${s.b}]`).classList.add('hint');
  }
  kit(me) { const W = WEAPONS[me.weapon]; this.W = W; $('mag').textContent = '/ ' + W.mag; $('wname').textContent = W.label; $('skname').textContent = CLASSES[me.cls].skill; $('skveil').className = ''; }
  // エリア制圧の様子と、次に移るまでの時間
  area(sim, me) {
    const Z = sim.zone, el = $('area'); if (!Z || sim.phase !== 'live') { if (this.last.area !== '') { this.last.area = ''; el.hidden = true; } return; }
    const w = !Z.open ? 'wait' : Z.both ? 'both' : Z.own < 0 ? 'none' : 't' + Z.own, s = Math.max(1, Math.ceil(Z.t)); if (this.last.area !== w) { this.last.area = w; el.hidden = false; el.className = w + (Z.open && Z.own === me.team ? ' ours' : ''); $('areas').textContent = !Z.open ? 'まもなく開始' : Z.both ? '取り合い中' : Z.own < 0 ? 'だれもいない' : Z.own === me.team ? '制圧中' : '敵が制圧中'; }
    this.set('areat', Z.open ? `移動まで ${s}秒` : `${s}秒`); el.classList.toggle('soon', s <= ZONE.warn);
  }
  // メックに乗っている間の表示。体力の所に装甲、残弾の所に残り時間を出す
  ride(me) {
    const on = me.mech > 0 && me.alive, was = this.last.ride; if (was !== on) {
      this.last.ride = on; $('hud').classList.toggle('mech', on); $('touch').classList.toggle('mech', on); for (const b of document.querySelectorAll('#touch [data-m]')) { b.dataset.h ||= b.textContent; b.textContent = on ? b.dataset.m : b.dataset.h; }
      if (!on) { if (was) this.kit(me); this.last.sk = this.last.veil = null; } else { $('mag').textContent = '秒'; $('wname').textContent = '残り時間'; $('skname').textContent = MECH.fist.label; }
    } if (!on) return false;
    const k = 1 - Math.min(1, me.pnT / MECH.fist.cd), st = k >= 1 ? 'ready' : '', veil = me.boot > 0 ? 'boot' : ''; if (this.last.sk !== st) { this.last.sk = st; $('skill').className = st; $('tskill').className = st; } $('skbar').style.transform = `scaleX(${k})`; $('tskill').style.setProperty('--p', Math.round(k * 100) + '%'); this.set('skpct', k >= 1 ? '使える' : '');
    if (this.last.veil !== veil) { this.last.veil = veil; $('skveil').className = veil; } this.set('hp', Math.ceil(me.armor)); $('hpbar').style.transform = `scaleX(${me.armor / MECH.armor})`; $('vital').classList.toggle('low', me.armor < MECH.armor * 0.3); this.set('ammo', Math.ceil(me.mech)); $('gunbox').className = me.mech < 6 ? 'low' : ''; $('ejbar').style.transform = `scaleX(${Math.min(1, me.ejT / MECH.eject)})`; return true;
  }
  // 車を運転している間の表示。残弾の所に速さ、その下に車の傷み具合を出す
  drive(me) {
    const c = me.alive && me.ride, on = !!c, sky = on && c.kind === 'plane', mode = sky ? 'f' : on ? 'c' : ''; if ((this.last.car || '') !== mode) {
      this.last.car = mode; $('hud').classList.toggle('fly', sky); $('touch').classList.toggle('fly', sky); $('hud').classList.toggle('car', on); $('touch').classList.toggle('car', on); for (const b of document.querySelectorAll('#touch [data-c],#touch [data-f]')) { b.dataset.h ||= b.textContent; b.textContent = sky && b.dataset.f || (on ? b.dataset.c : b.dataset.h); } if (on) { $('mag').textContent = 'km/h'; $('wname').textContent = sky ? '機体の耐久' : '車の耐久'; } else this.kit(me);
    } if (!on) return false; this.set('ammo', Math.round(Math.hypot(c.vx, c.vz) * 3.6)); if (sky) this.set('mag', `km/h 高さ${Math.round(Math.max(0, c.y + 0.7))}m`); $('rlbar').style.transform = `scaleX(${Math.max(0, c.hp / c.spec.hp).toFixed(3)})`; $('gunbox').classList.toggle('low', c.hp < c.spec.hp * 0.3); return true;
  }
  skill(me) { // たまり具合と、使っている間の残り時間
    const on = me.cloak > 0 ? me.cloak / SKILL.cloak.time : me.sk?.k === 'beam' && me.sk.phase === 'fire' ? 1 - me.sk.t / SKILL.beam.time : me.sk ? 1 : 0, k = on || me.charge / 100, st = on ? 'on' : me.charge >= 100 ? 'ready' : '';
    if (this.last.sk !== st) { this.last.sk = st; $('skill').className = st; $('tskill').className = st; } $('skbar').style.transform = `scaleX(${k})`; $('tskill').style.setProperty('--p', Math.round(k * 100) + '%'); this.set('skpct', on ? '使用中' : me.charge >= 100 ? '使える' : Math.floor(me.charge) + '%');
    const v = !me.alive ? '' : me.cloak > 0 ? 'cloak' : me.sk?.phase === 'dash' ? 'dash' : ''; if (this.last.veil !== v) { this.last.veil = v; $('skveil').className = v; }
  }
  // 持っているグレネードと、次が届くまで
  nade(sim, me) {
    const k = me.nadeH > 0 ? 1 : 1 - Math.min(1, me.nadeCd / sim.nadeCd), st = me.nadeH > 0 ? 'on' : k >= 1 ? 'ready' : ''; if (this.last.nd !== st) { this.last.nd = st; $('nade').className = $('tnade').className = st; } const p = Math.round(k * 100) + '%'; if (this.last.ndp !== p) { this.last.ndp = p; $('nade').style.setProperty('--p', p); $('tnade').style.setProperty('--p', p); }
  }
  // 近くにある敵のグレネード。照準のまわりに、ある方向を出す
  warn(list, me) {
    const box = $('nwarn'); while (box.children.length < list.length) box.append($('nade').querySelector('svg').cloneNode(true)); [...box.children].forEach((el, i) => { const q = list[i]; el.style.display = q ? '' : 'none'; if (!q) return; const a = Math.atan2(-(q.x - me.x), -(q.z - me.z)) - me.yaw, r = Math.min(innerWidth, innerHeight) * 0.24, d = Math.hypot(q.x - me.x, q.z - me.z); el.style.transform = `translate(${(-Math.sin(a) * r).toFixed(1)}px,${(-Math.cos(a) * r).toFixed(1)}px) translate(-50%,-50%) scale(${(1.35 - d / GRENADE.warn * 0.5).toFixed(2)})`; el.classList.toggle('near', d < GRENADE.radius); });
  }
  update(sim, me, dt, spreadPx, ads) {
    if (sim.mode !== 'roam') this.points(sim, me); this.nums(sim, me, dt, spreadPx, ads);
  }
  points(sim, me) { // 得点と残り時間
    this.set('s0', Math.floor(sim.score[0])); this.set('s1', Math.floor(sim.mode === 'range' ? Math.max(sim.record, sim.score[0]) : sim.score[1])); this.area(sim, me); const t = Math.ceil(sim.time); this.set('time', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`); $('b0').style.transform = `scaleX(${sim.score[0] / sim.target})`; $('b1').style.transform = `scaleX(${sim.score[1] / sim.target})`;
  }
  nums(sim, me, dt, spreadPx, ads) {
    const big = this.ride(me), car = this.drive(me); if (!big) { this.set('hp', Math.ceil(me.hp)); $('hpbar').style.transform = `scaleX(${me.hp / me.maxHp})`; $('vital').classList.toggle('low', me.hp <= me.maxHp * 0.35 && me.alive); this.skill(me); this.nade(sim, me); if (!car) { this.set('ammo', me.ammo); $('gunbox').classList.toggle('low', me.ammo <= this.W.mag * 0.27 && !me.reload); $('gunbox').classList.toggle('rl', me.reload > 0); $('rlbar').style.transform = `scaleX(${me.reload > 0 ? 1 - me.reload / this.W.reload : 0})`; } }
    const x = $('cross'); x.style.setProperty('--g', spreadPx.toFixed(1) + 'px'); x.style.opacity = !me.alive || car || me.boot > 0 ? 0 : big ? me.fireT > 0 ? 0.35 : 1 : Math.max(0, 1 - ads * 2.2); this.hmT = Math.max(0, this.hmT - dt); $('hm').style.opacity = Math.min(1, this.hmT * 7); $('hm').style.setProperty('--s', (1 + this.hmT * 1.6).toFixed(2));
    for (const d of this.dirs) { d.t -= dt; const a = Math.atan2(-(d.x - me.x), -(d.z - me.z)) - me.yaw; d.el.style.transform = `rotate(${-a}rad)`; d.el.style.opacity = Math.max(0, d.t); if (d.t <= 0) d.el.remove(); } this.dirs = this.dirs.filter(d => d.t > 0);
    $('dead').hidden = me.alive || sim.phase === 'end'; if (this.last.dead !== me.alive) { this.last.dead = me.alive; $('touch').classList.toggle('dead', !me.alive); } if (!me.alive) this.set('respawn', Math.max(1, Math.ceil(me.respawn)));
  }
  // スコープの画面。輪の大きさがばらつき、数字が距離。k=見えている度合い
  scope(k, px, dist, ready) {
    const el = $('scope'), on = k > 0.01; if (this.last.scope !== on) { this.last.scope = on; el.hidden = !on; $('hud').classList.toggle('scoped', on); } if (!on) return;
    el.style.opacity = k; el.style.setProperty('--s', Math.min(160, px * 2).toFixed(1) + 'px'); el.classList.toggle('wide', px > 9); this.set('scd', dist === null ? '---' : dist + 'm'); $('scb').style.transform = `scaleX(${ready})`;
  }
  // 与えたダメージ。続けて当てている間は、同じ数字に足していく
  pop(e, at, v, head, dead) {
    let p = this.pops.find(p => p.e === e && p.t > 0.35); if (!p) { if (this.pops.length > 7) this.pops.shift().el.remove(); p = { e, v: 0, el: document.createElement('b') }; $('dmg').append(p.el); this.pops.push(p); }
    p.v += v; p.t = 0.95; p.x = at.x; p.y = at.y + 0.3; p.z = at.z; p.el.textContent = Math.round(p.v); p.el.className = dead ? 'dead' : head ? 'head' : '';
  }
  float(dt, project) { for (const p of this.pops) { p.t -= dt; const q = project(p.x, p.y + (0.95 - p.t) * 0.55, p.z); p.el.style.opacity = q ? Math.min(1, p.t * 3.5) : 0; if (q) p.el.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(30%,-50%) scale(${1 + Math.max(0, p.t - 0.83) * 2.6})`; if (p.t <= 0) p.el.remove(); } this.pops = this.pops.filter(p => p.t > 0); }
  hit(head, dead) { this.hmT = dead ? 0.34 : 0.17; $('hm').className = dead ? 'dead' : head ? 'head' : ''; }
  from(x, z) { const el = document.createElement('i'); $('dirs').append(el); this.dirs.push({ el, x, z, t: 1.1 }); if (this.dirs.length > 5) this.dirs.shift().el.remove(); }
  feed(a, e, head, me, kind) { const d = document.createElement('div'); d.className = a === me || e === me ? 'mine' : ''; d.innerHTML = `<b class="t${a.team}">${esc(a.name)}</b>${kind === 'car' ? '' : '<svg viewBox="0 0 44 14"><path d="M2 4h22l2 2h15v2H27l-2 2h-7l-2 4h-4l1-4H7l-2 2H2z"/></svg>'}${kind === 'beam' ? '<em>サイコキャノン</em>' : kind === 'meteor' ? '<em>メテオ</em>' : kind === 'shell' ? '<em>メックキャノン</em>' : kind === 'punch' ? '<em>パンチ</em>' : kind === 'car' ? '<em>車ではねた</em>' : kind === 'nade' ? '<em>グレネード</em>' : head ? '<em>HEAD</em>' : ''}<b class="t${e.team}">${esc(e.name)}</b>`; $('feed').prepend(d); while ($('feed').children.length > 5) $('feed').lastChild.remove(); setTimeout(() => d.classList.add('out'), 4500); setTimeout(() => d.remove(), 5000); }
  note(t) { const d = document.createElement('div'); d.textContent = t; $('feed').prepend(d); while ($('feed').children.length > 5) $('feed').lastChild.remove(); setTimeout(() => d.remove(), 5000); }
  banner(t, sub = '', cls = '', ms = 1300) { const b = $('banner'); b.innerHTML = `<strong>${esc(t)}</strong><span>${esc(sub)}</span>`; b.className = ''; void b.offsetWidth; b.className = 'on ' + cls; clearTimeout(this.bt); this.bt = setTimeout(() => b.className = '', ms); }
  table(sim, me) { const Z = !!sim.zone, row = a => `<tr class="${a === me ? 'me' : ''}"><td>${esc(a.name)}</td>${Z ? `<td>${Math.floor(a.cap)}秒</td>` : ''}<td>${a.kills}</td><td>${a.deaths}</td>${Z ? '' : `<td>${a.shots ? Math.round(a.hits / a.shots * 100) : 0}%</td>`}</tr>`; return [0, 1].map(t => `<table class="t${t}"><caption>${TEAM[t].name}<b>${Math.floor(sim.score[t])}</b></caption><thead><tr><th>プレイヤー</th>${Z ? '<th>制圧</th>' : ''}<th>撃破</th><th>被撃破</th>${Z ? '' : '<th>命中</th>'}</tr></thead><tbody>${sim.actors.filter(a => a.team === t).sort((a, b) => worth(b) - worth(a) || a.deaths - b.deaths).map(row).join('')}</tbody></table>`).join(''); }
}
