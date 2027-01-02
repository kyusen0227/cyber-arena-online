// オープンワールドの画面。目標と依頼の行、目印、順番に出す知らせ、地図、進み具合の保存を受け持つ。
// 遊びのルールは roam.js、地図の絵は roam-map.js。ここは起きたことを見せるだけで、遊びの結果は変えない
import { ROAM, CHIPS, MECH, TEAM } from './config.js';
import { PLACES, CHEST_IDS, WATER, RIVER, nearLine, sea, gap } from './field.js';
import { rankOf, loadRoam, saveRoam, cleanRoam } from './roam.js';
import { plan, drawMap, spot } from './roam-map.js';
import { blessText, BAD } from './omikuji.js';
import { saveMade } from './craft.js';
import { TITLES, countRoam } from './records.js';
import { esc } from './kit.js';
import { CAR, PLANE } from './config.js';

const $ = id => document.getElementById(id), dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), HUES = { main: '#ffb454', quest: '#6affc4', event: '#ff9ade' };
const clock = s => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`, hour = d => { const m = Math.floor(d * 144) * 10; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; }, own5 = d => d.own.filter(k => k !== 'fort').length;
// 乱入の知らせ。[始まり, 果たしたとき, 終わってしまったとき]。null は、ほかの知らせに任せる
const STIR = {
  core: [() => ['オーバーコアが降りてくる', '敵より先に光の輪に入ると、メックに乗れる'], () => null, () => ['オーバーコアが消えた']],
  supply: [() => ['補給ポッドが落ちてくる', 'そばに立っていると開く。強化が1つ入っている'], () => null, () => ['補給ポッドは持ち去られた']],
  bounty: [e => [`賞金首 ${e.name}`, '手下を連れて歩き回っている'], e => [`${e.name}を倒した`], e => [`${e.name}は去っていった`]],
  raid: [e => [`${e.name}が襲われている`, `${clock(e.time)}以内に${e.need}人を追い払おう`], e => [`${e.name}を守りきった`], () => null],
};
const chipText = (k, n) => `${CHIPS[k].label} +${CHIPS[k].step * n}${CHIPS[k].unit}`;
// タイトル画面に出す、保存してある進み具合
export function drawTrip() { const d = loadRoam(), on = d.xp > 0 || d.time > 60; $('tripst').innerHTML = on ? `<span>${d.round}周目</span><span>ランク ${rankOf(d.xp).n}</span><span>拠点 ${own5(d)}/5</span><span>宝箱 ${d.open.length}/${CHEST_IDS.length}</span>` : 'これから始まる、広い街と野山の旅。'; $('fresh').hidden = !on; return on; }
export const wipe = () => saveRoam(cleanRoam(null));

export class RoamUi {
  // g = { hud, audio, fx, point, later(秒, 関数), quake(場所, 強さ), buzz(ミリ秒, 強さ), resume, rec, keep() 戦績を保存 }
  constructor(g) { this.g = g; this.sim = null; this.last = {}; this.box = []; $('pins').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) this.choose(b.dataset.p); }); $('trav').addEventListener('click', e => { if (e.target.closest('button')) this.go(); }); addEventListener('resize', () => this.shown && this.draw()); }
  start(sim, me) { Object.assign(this, { sim, me, q: [], nT: 1.2, lineT: 0, saveT: 20, tickT: 0, airT: 0, seenAt: {}, last: {}, t: 0, tT: 0, pick: '', shown: false, wet: 0, slipT: 0, madeV: sim.craft.ver }); $('slip').hidden = true; $('gain').innerHTML = ''; $('line').className = ''; for (const id of ['emark', 'foe']) $(id).hidden = true; $('rhud').hidden = false; $('dnote').textContent = '近くの味方の拠点から復帰します'; plan(sim.map); this.draw(); this.refresh(); } // 地図の絵は描くのに時間がかかるので、歩き出す前に作っておく
  stop() { if (!this.sim) return; this.g.audio.engine(null); this.save(); this.sim = null; $('rhud').hidden = $('emark').hidden = true; $('dnote').textContent = 'まもなく復帰'; $('zmark').style.color = ''; }
  save() { const s = this.sim; if (!s) return; saveRoam(s.data()); if (s.craft.ver !== this.madeV) { this.madeV = s.craft.ver; saveMade(s.craft.data()); } const r = this.g.rec, add = Math.floor(s.clock - this.tT); if (add > 0) { this.tT += add; countRoam(r, 'time', { s: add }); } this.saveT = 20; this.g.keep(); }

  // ---- 起きたことを見せる ----
  on(k, e) {
    const { hud, audio, fx } = this.g, me = this.me, s = this.sim, play = (n, at, v) => audio.play(n, at || null, !at, v); for (const t of countRoam(this.g.rec, k, e, me)) { this.news(`称号「${TITLES[t].label}」`, TITLES[t].how, 'skill', 2600, 1); this.g.later(0.5, () => play('done')); }
    if (k === 'xp') this.gain(e.n, e.why);
    else if (k === 'area') { const t = this.seenAt[e.id]; this.seenAt[e.id] = this.t; if (e.first && e.id !== 'town') { this.news(e.name, '新しい場所を見つけた', 'place', 2400); play('place'); } else if (t === undefined && this.t > 2) this.news(e.name, '', 'place', 1500, -1); }
    else if (k === 'take') { const f = e.S.flag; for (const y of [1, 4, 7]) fx.burst({ x: f.x, y: f.y + y, z: f.z }, null, 34, TEAM[0].color, 9, 1.8, 0.9); play('take'); this.g.buzz(120, 0.8); if (e.S.id !== 'fort') this.news(`${e.S.name}を取り返した`, '倒されたときは、ここから復帰できる', 'take', 3000, 2); this.save(); }
    else if (k === 'lost') { this.news(`${e.S.name}が奪われた`, '敵が居座った。もう一度取り返そう', 'bad', 2800, 2); play('zoneLost'); this.save(); }
    else if (k === 'gate') { this.news('赤の砦の門が開いた', '最後の拠点。隊長が待っている', 'skill', 3200, 2); this.g.later(1.2, () => play('gate')); }
    else if (k === 'boss') { this.news(e.a.name, '大型のメックに乗って出てきた', 'bad', 2600, 3); play('boss'); this.g.quake(e.a, 1.6); }
    else if (k === 'clear') { this.news('ネオンフロンティアを取り返した', '街の広場へ戻ると、次の周が始まる', 'take', 5200, 3); play('win'); this.party(s.sites.at(-1).flag); this.save(); }
    else if (k === 'round') { this.news(`${e.n}周目`, '敵が少し強くなった。拠点と宝箱は元に戻った', 'skill', 3800, 3); play('gate'); this.save(); }
    else if (k === 'chest') { const c = e.c; fx.burst({ x: c.x, y: c.y + 0.7, z: c.z }, { x: 0, y: 1, z: 0 }, 34, 0xffc24a, 5, 1.3, 0.8); play('chest'); this.g.buzz(40, 0.5); this.save(); }
    else if (k === 'put' || k === 'unput') this.craft(k === 'put', e, play);
    else if (k === 'omi') this.omi(e, play);
    else if (k === 'chip') { this.news(`強化: ${CHIPS[e.k].label}`, `${chipText(e.k, e.n)}（${e.n} / ${CHIPS[e.k].max}枚）`, 'skill', 2400, 1); this.g.later(0.35, () => play('chip')); this.save(); }
    else if (k === 'locked') { this.tip(`${e.S.name}を取り返すと、この箱の鍵が開く`); play('locked', e.c); }
    else if (k === 'rank') { this.news(`ランク ${e.n}`, '体力とスキルが満タンになった', 'skill', 2200, 1); play('rank'); this.save(); }
    else if (k === 'quest') this.quest(e.q, e.st, play);
    else if (k === 'event') { const m = STIR[e.e.k][{ new: 0, done: 1, gone: 2 }[e.st]](e.e); if (m) this.news(m[0], m[1] || '', e.st === 'new' ? 'stir' : e.st === 'done' ? 'take' : 'dim', e.st === 'new' ? 3000 : 2000, e.st === 'new' ? 1 : 0); play(e.st === 'new' ? 'event' : e.st === 'done' ? 'done' : 'gone'); if (e.st !== 'new') this.save(); }
    else if (k === 'camp') { hud.note(`${e.S.name}の敵をすべて倒した`); play('done'); }
    else if (k === 'alarm') play('alarm', { x: e.a.x, y: e.a.y + 1.6, z: e.a.z });
    else if (k === 'say') { $('line').innerHTML = `<b>${esc(e.a.name)}</b>${esc(e.text)}`; $('line').className = 'on'; this.lineT = 1.7 + e.text.length * 0.1; }
    else if (k === 'ride') { play('door', e.a === me ? null : e.a); if (e.a === me) { play('ignite'); this.g.buzz(30, 0.4); this.g.later(1.4, () => me.ride && s.say(me.ride.kind === 'plane' ? 'plane' : 'car')); } }
    else if (k === 'leaveCar') { if (!e.why) play('door', e.a === me ? null : e.a); if (e.a === me) { audio.engine(null); this.g.onFoot(); } }
    else if (k === 'chute') { play('chute', e.a === me ? null : e.a); if (e.a === me) { this.g.buzz(50, 0.5); this.tip('落下傘で下りる。進む向きへ、ゆっくり流れる'); } }
    else if (k === 'touch') { play('bump', e.a === me ? null : e.a); if (e.a === me) audio.engine(null); }
    else if (k === 'takeoff') { if (me.ride === e.c) this.g.buzz(40, 0.3); }
    else if (k === 'edge') this.tip('地図の端。中の方へ向き直る');
    else if (k === 'afloat') this.tip(e.low ? '低すぎて飛び降りられない。上がるか、着陸しよう' : '深い水の上では降りられない。岸へ寄せよう');
    else if (k === 'lap') this.lap(e, play);
    else if (k === 'horn') { play('horn', e.a === me ? null : e.c); this.g.buzz(40, 0.3); }
    else if (k === 'crash') { const c = e.c, mine = me.ride === c, n = Math.min(1, e.v / 16), at = { x: c.x - Math.sin(c.yaw) * 2, y: c.y + 0.7, z: c.z - Math.cos(c.yaw) * 2 }; play('crash', mine ? null : c, e.v); fx.burst(at, null, 10 + n * 20, 0xffd08a, 7, 1, 0.35); fx.smoke(at, { x: 0, y: 0.8, z: 0 }, 1, 0.25); this.g.quake(c, 0.5 + n); if (mine) this.g.buzz(60 + n * 80, 0.5 + n * 0.5); }
    else if (k === 'carLand') { const c = e.c; if (e.wet) { play('splash', me.ride === c ? null : c); for (let i = 0; i < 8; i++) fx.impact({ x: c.x + (Math.random() - 0.5) * 3, y: WATER, z: c.z + (Math.random() - 0.5) * 5 }, { x: 0, y: 1, z: 0 }, true, 'water'); return true; } play('bump', me.ride === c ? null : c); this.g.quake(c, Math.min(0.9, e.v * 0.06)); for (let i = 0; i < 5; i++) fx.smoke({ x: c.x + (Math.random() - 0.5) * 2, y: c.y + 0.2, z: c.z + (Math.random() - 0.5) * 3 }, { x: 0, y: 0.5, z: 0 }, 0.8, 0.22, 0xb9a98c); }
    else if (k === 'ram') { play('ram', e.e); fx.burst({ x: e.e.x, y: e.e.y + 1, z: e.e.z }, null, 16, 0xffe0b0, 7, 1, 0.3); this.g.quake(e.e, 0.7); this.g.buzz(50, 0.6); }
    else if (k === 'wreck') { const p = { x: e.at.x, y: e.at.y + 0.9, z: e.at.z }, mine = !!e.mine; fx.boom(p, 3, 0xffb454, e.at.y); fx.debris(p, { x: 0, y: 1, z: 0 }, 26, this.g.paint(), 8, 0.2, e.at.y); play('boom', p); this.g.quake(e.at, 1.6); if (mine) { const fly = e.c.kind === 'plane'; this.news(fly ? '飛行機が壊れた' : '車が壊れた', fly ? '新しい機体が、しばらくすると滑走路に出る' : '車は、しばらくすると元の場所に戻る', 'bad', 2200, 1); if (!fly) this.g.later(1.2, () => s.say('wreck')); } }
    else if (k === 'splash') { if (e.deep) { const p = { x: e.from.x, y: WATER, z: e.from.z }; for (let i = 0; i < 3; i++) fx.impact(p, { x: 0, y: 1, z: 0 }, true, 'water'); } if (e.a === me) { play('splash', null); if (e.deep) this.tip(me.ride ? '車は深い川に入れない。橋を渡ろう' : '深い川は泳げない。浅い所か、橋を渡ろう'); } }
    else if (k === 'travel') { this.news(e.b.name, '', 'place', 1500, 1); play('travel'); const v = $('skveil'); v.classList.add('hop'); this.g.later(0.08, () => v.classList.remove('hop')); this.save(); }
    else if (k === 'pod') { const at = e.at; this.g.quake(at, 1.6); fx.boom({ x: at.x, y: at.y + 0.6, z: at.z }, 2.4, 0xffb454, at.y); play('boom', at); }
    else if (k === 'hop') { const a = e.a; fx.burst({ x: a.x, y: a.y + 0.2, z: a.z }, { x: 0, y: 1, z: 0 }, 22, 0x48d8ff, 8, 1.2, 0.5); play('pad', a === me ? null : a); }
    else return false; return true;
  }
  // 置いたとき、こわしたとき
  craft(put, { p, a, quiet }, play) {
    const mine = a === this.me, b = p.box, at = { x: p.x, y: (b.y0 + b.y1) / 2, z: p.z }; this.saveT = Math.min(this.saveT, 1.5); if (quiet) return; play(put ? 'put' : 'unput', mine ? null : at); if (mine) this.g.buzz(put ? 18 : 30, 0.35);
    if (put) for (let i = 0; i < 4; i++) this.g.fx.smoke({ x: p.x + (i % 2 ? 1 : -1) * (b.x1 - b.x0) * 0.45, y: b.y0 + 0.12, z: p.z + (i > 1 ? 1 : -1) * (b.z1 - b.z0) * 0.45 }, { x: 0, y: 0.35, z: 0 }, 0.5, 0.2, 0xd8c8a8); else this.g.fx.debris(at, { x: 0, y: 1, z: 0 }, 12, 0x9a7450, 4, 0.12, b.y0); if (put && mine && p.k === 'flag') this.news('自分の拠点', '地図から移動できて、倒されたときもここから復帰できる', 'take', 3000, 2);
  }
  // 空の輪。1つ目で計り始め、最後までくぐると記録が残る
  lap({ st, n, at, t, best, first }, play) {
    const N = this.sim.map.rings.length; if (at) this.g.fx.burst(at, null, 40, 0xffcf4a, 9, 1.6, 0.6); if (st === 'step') { play('ring', null, Math.ceil(n * 9 / N)); this.g.buzz(30, 0.3); if (n === 1) this.news('空の輪', '光る輪を、順に全部くぐろう', 'quest', 2000, 1); }
    else if (st === 'done') { play('ring', null, 9); this.g.later(0.25, () => play('done')); this.news(`空の輪 ${t.toFixed(1)}秒`, first ? '全部くぐった。時間が記録に残った' : best ? '自己ベスト' : `自己ベストは ${(this.sim.save.air / 10).toFixed(1)}秒`, best ? 'take' : 'quest', 3200, 2); this.save(); } else { play('gone'); this.news('空の輪', '時間切れ。最初の輪からやり直せる', 'dim', 1800); }
  }
  quest(q, st, play) {
    if (st === 'new') { this.news(q.text, q.name && q.name !== q.text ? q.name : '', 'quest', 2400); play('quest'); } else if (st === 'step') { if (q.k === 'carry') { this.news('荷物を受け取った', `${clock(q.time)}以内に、${q.name}へ届ける`, 'quest', 2400, 1); play('chip'); } else play('ring', null, q.n); }
    else if (st === 'done') { this.news('依頼を達成', q.text, 'quest', 2000, 1); play('done'); this.save(); } else { this.news('時間切れ', q.text, 'dim', 1700); play('gone'); this.save(); }
  }
  // おみくじの紙。読んでいる間だけ出し、離れるか戦いになると片づける
  omi({ st, at, f }, play) {
    if (st === 'shake') { play('shake'); this.g.buzz(60, 0.3); this.tip('おみくじを振っている…'); return; } if (st === 'tying') { play('shake'); this.tip('凶のくじを結んでいる…'); return; } if (st === 'look') return; if (st === 'none') return this.tip('結び所。おみくじで凶が出たら、ここに結ぶ'); if (st === 'fine') return this.tip(f.v === BAD ? '凶のくじは、もう結んである' : `${f.name}のくじは、持ち帰ると良いことがある`);
    if (st === 'tied') { this.slipT = 0; this.news('厄を落とした', '結んだ枝に、小さな花が咲いた', 'take', 2200, 2); play('lot'); this.g.fx.burst({ x: at.x - 1.2, y: at.y + 1.5, z: at.z }, { x: 0, y: 1, z: 0 }, 40, 0xffb4cc, 4, 1.8, 0.8); this.save(); return; }
    const tied = this.sim.save.omi.tied; $('slip').innerHTML = `<small>第${String(f.n).padStart(4, '0')}番</small><b class="${f.v === BAD ? 'bad' : f.v ? '' : 'best'}">${f.name}</b><p class="verse">${f.verse.split('　').map(t => `<span>${t}</span>`).join('')}</p><dl>${f.items.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}<dt>お守り</dt><dd>${f.charm}</dd></dl><p class="bless">${f.k ? `今日のご利益<strong>${blessText(f)}</strong>` : tied ? '結び所に結んで<strong>厄を落とした</strong>' : '隣の結び所に結ぶと<strong>強化に変わる</strong>'}</p>`;
    $('slip').hidden = false; this.slipT = 14; this.slipAt = at; if (st === 'new') { play(f.v === BAD ? 'gone' : 'lot'); this.g.buzz(50, 0.5); if (!f.v) this.g.fx.burst({ x: at.x, y: at.y + 2, z: at.z }, null, 60, 0xffcf4a, 6, 1.8, 1); this.save(); }
  }
  // 砦を落としたときの花火
  party(at) { for (let i = 0; i < 16; i++) this.g.later(0.6 + i * 0.42, () => { const p = { x: at.x + (Math.random() - 0.5) * 34, y: at.y + 15 + Math.random() * 11, z: at.z + (Math.random() - 0.5) * 26 }, c = [0xffb454, 0x5fe0ff, 0xff7ab8, 0x7affc0, 0xfff0c0][i % 5]; this.g.fx.burst(p, null, 70, c, 13, 2.6, 1.3); this.g.fx.burst(p, null, 24, 0xffffff, 6, 2, 0.6); this.g.audio.play('hanabi', p); }); }
  gain(n, why) { const box = $('gain'), d = document.createElement('div'); d.innerHTML = `<b>+${n}</b>${esc(why)}`; box.append(d); while (box.children.length > 4) box.firstChild.remove(); setTimeout(() => d.remove(), 1800); }
  tip(t) { $('line').innerHTML = esc(t); $('line').className = 'on tip'; this.lineT = 3.4; }
  // 知らせは重ねず、順番に出す。top が大きいほど先。たまりすぎたら、大事でないものから捨てる
  news(t, sub = '', cls = '', ms = 2000, top = 0) { const Q = this.q; if (top < 0 && (Q.length || this.nT > 0)) return; Q.push({ t, sub, cls, ms, top, at: this.t }); Q.sort((a, b) => b.top - a.top || a.at - b.at); if (Q.length > 4) Q.pop(); }

  // ---- 毎フレーム ----
  update(dt) {
    const s = this.sim; this.t += dt; if ((this.nT -= dt) <= 0) { this.q = this.q.filter(n => n.top > 0 || this.t - n.at < 9); const n = this.q.shift(); if (n) { this.g.hud.banner(n.t, n.sub, 'news ' + n.cls, n.ms); this.nT = n.ms / 1000 + 0.2; } }
    if (this.slipT > 0 && ((this.slipT -= dt) <= 0 || s.heat > 0 || dist(this.slipAt, this.me) > 4.5)) this.slipT = 0; if (!(this.slipT > 0) && !$('slip').hidden) $('slip').hidden = true;
    const near = !!s.car && !this.me.ride; if (this.last.near !== (near && s.car.kind)) { this.last.near = near && s.car.kind; $('getin').hidden = !near; if (near) $('getin').lastChild.textContent = s.car.kind === 'plane' ? '飛行機に乗る' : '車に乗る'; $('touch').classList.toggle('near', near); }
    const c = this.me.ride; if (c) { const fly = c.kind === 'plane'; this.g.audio.engine({ sky: fly, k: Math.min(1, Math.abs(c.u) / (fly ? PLANE.top : CAR.speed)), gas: Math.abs(this.me.cmd.f || 0), skid: fly ? 0 : c.skid, air: c.air }); } else if (this.me.chute) this.g.audio.engine({ k: 0, gas: 0, skid: 0, air: true, wind: 0.55 }); else if (this.last.fall) this.g.audio.engine(null); this.last.fall = !!this.me.chute;
    if (this.lineT > 0 && (this.lineT -= dt) <= 0) $('line').className = ''; if ((this.saveT -= dt) <= 0) this.save(); if ((this.tickT -= dt) <= 0) { this.tickT = 0.12; this.refresh(); } if ((this.airT -= dt) <= 0) { this.airT = 0.25; this.g.audio.wild?.(this.air()); }
  }
  put(id, v, sub) { const L = this.last, k = id + '|' + v + '|' + sub; if (L[id] === k) return; L[id] = k; const el = $(id); el.hidden = !v; if (!v) return; el.children[0].textContent = v; el.children[1].textContent = sub; }
  refresh() {
    const s = this.sim, m = this.me, M = s.main, S = M?.S, q = s.quest, e = s.event, far = p => `${Math.round(dist(p, m))}m`, join = (...L) => L.filter(Boolean).join('　'), n = o => o.need > 1 ? ` ${Math.min(o.n, o.need)}/${o.need}` : '';
    this.put('gmain', !M ? '' : M.near ? S.id === 'fort' ? '赤の砦を落とす' : `${S.name}を取り返す` : M.text + (M.of ? ` ${M.n}/${M.of}` : ''), !M ? '' : M.near ? `残り${S.left}人` : join(M.name, far(M.at)));
    if (s.lap.on && (s.lap.n || this.me.ride.air)) { const A = s.lap, r = s.map.rings[A.n], b = s.save.air; this.put('gquest', `空の輪 ${A.n}/${s.map.rings.length}`, join(far(r), A.n > 0 && `${A.t.toFixed(0)}秒`, b && `最高 ${(b / 10).toFixed(1)}秒`)); } else this.put('gquest', q ? q.text + n(q) : '', q ? join(q.mark !== q.at ? `飛び台で${q.name}へ` : q.name, q.mark && far(q.mark), q.time !== undefined && clock(q.time)) : ''); this.put('gevent', e ? e.text + n(e) : '', e ? join(e.name !== e.text && e.name, far(e.at), clock(e.time)) : '');
    const R = s.rank, k = `${R.n}|${R.have}|${R.need}|${s.here}`; if (this.last.rank !== k) { this.last.rank = k; $('rankn').textContent = `ランク ${R.n}`; $('here').textContent = s.here; $('rankb').style.transform = `scaleX(${R.have / R.need})`; }
    s.narrow = innerWidth < innerHeight; this.pals(); this.foe(); this.fence();
  }
  // 仲間の名前、いる向き、距離。画面の外にいても分かるように、いつも左上に出す。変わったときだけ書きかえる
  pals() {
    const m = this.me, R = this.rows ||= [...$('mates').children]; this.sim.mates.forEach((a, i) => { const el = R[i], t = a.alive ? Math.round((m.yaw - Math.atan2(m.x - a.x, m.z - a.z)) * 12 / Math.PI) * 15 : 0, d = a.alive ? `${Math.round(dist(a, m))}m` : '復帰中', k = `${a.name}|${t}|${d}`; if (this.last['pal' + i] === k) return; this.last['pal' + i] = k; el.className = a.alive ? '' : 'out'; el.children[0].style.transform = `rotate(${t}deg)`; el.children[1].textContent = a.name; el.children[2].textContent = d; });
  }
  // 近くの拠点の残り人数、隊長や賞金首の体力
  foe() {
    const s = this.sim, m = this.me, B = s.boss, H = s.event?.k === 'bounty' && dist(s.event.a, m) < 48 && s.event.a, S = !B && !H && s.sites.find(S => S.on && gap(S, m.x, m.z) < 14), el = $('foe'), cut = (t, sub, k, cls) => { const q = `${t}|${sub}|${k.toFixed(3)}|${cls}`; if (this.last.foe === q) return; this.last.foe = q; el.hidden = !t; el.className = cls; el.children[0].textContent = t; el.children[1].textContent = sub; el.querySelector('i').style.transform = `scaleX(${k})`; };
    if (B) cut(B.name, B.mech > 0 ? '装甲' : '体力', clamp(B.mech > 0 ? B.armor / B.full : B.hp / B.maxHp, 0, 1), 'hot'); else if (H) cut(H.name, '賞金首', clamp(H.hp / H.maxHp, 0, 1), 'hot'); else if (S) cut(S.name, `残り${S.left}人${S.hot > 0 ? '' : '　気づかれていない'}`, clamp(S.left / S.n, 0, 1), S.hot > 0 ? 'hot' : 'calm'); else cut('', '', 0, '');
  }
  // 隊長と戦っている間に出るオーバーコア。乱入ではないが、同じ目印で示す
  get orb() { const s = this.sim, C = s.core; return s.boss && !s.event && (C.on || C.t < MECH.warn) && C.rider < 0 ? { at: s.map.mech, name: 'オーバーコア' } : null; }
  // 地図とレーダーに出す目印
  marks() { const s = this.sim, L = [], e = s.event || this.orb; if (s.main?.at) L.push({ ...pos(s.main.at), k: 'main', c: HUES.main }); if (e?.at) L.push({ ...pos(e.at), k: 'event', c: HUES.event }); if (s.lap.on && s.lap.n) L.push({ ...pos(s.map.rings[s.lap.n]), k: 'quest', c: HUES.quest }); else if (s.quest?.mark) L.push({ ...pos(s.quest.mark), k: 'quest', c: HUES.quest }); return L; }
  // 画面に重ねる目印。遠いほど少し高く出して、まっすぐ見たときに照準と重ならないようにする
  points(on) {
    const s = this.sim, m = this.me, M = s.main, q = s.quest, e = s.event || this.orb, used = [...this.box];
    const A = s.lap, ring = A.on && m.ride?.air && s.map.rings[A.n]; for (const [id, at, h, name] of [['mark', M?.at && !M.near && M.at, 3.6, M?.name], ring ? ['zmark', ring, 0, `空の輪 ${A.n + 1}/${s.map.rings.length}`] : ['zmark', q?.mark, q?.k === 'chest' && q.mark === q.at ? 1.1 : 2.3, q && (q.mark !== q.at ? '飛び台' : q.k === 'race' ? `光の輪 ${q.n + 1}/${q.need}` : q.name || q.text)], ['emark', e?.at, 2.6, e?.name]]) { const el = $(id), d = at ? dist(at, m) : 0, show = on && d > 1.5; if (el.hidden === show) el.hidden = !show; if (show) this.g.point(el, at.x, at.y + h + Math.max(0, d - 10) * 0.05, at.z, name, 0, used); }
  }
  // 目印を重ねない所。照準のまわり、中央に出ている知らせの文字、画面の上の端から左上の地図と一覧まで、指で押すボタンから下の端まで
  fence() {
    const L = this.box = [{ px: innerWidth / 2, py: innerHeight / 2, w: 26, tall: 26 }], add = (r, a = r.top, b = r.bottom) => { if (r.width) L.push({ px: (r.left + r.right) / 2, py: (a + b) / 2, w: r.width, tall: b - a }); }, rect = e => e.getBoundingClientRect(), B = $('banner');
    for (const id of ['rank', 'goals', 'foe']) add(rect($(id)), 0); for (const b of document.querySelectorAll('#touch button:not([data-b=map],[data-b=pause])')) { const r = rect(b); add(r, r.top, innerHeight); }
    if (B.classList.contains('on')) for (const e of B.children) { const t = document.createRange(); t.selectNodeContents(e); add(rect(t)); }
  }
  // 場所と時刻から、まわりの音の混ざり具合を決める
  air() { const m = this.me, s = this.sim, at = k => dist(PLACES[k], m), near = (d, r) => 1 / (1 + (d / r) ** 2), r = nearLine(RIVER, m.x, m.z), town = Math.max(0, 1 - at('town') / 62); return { sea: clamp(sea(m.x, m.z) * 1.1 + near(Math.max(0, 128 - m.x), 22) * 0.7 * clamp((m.z + 60) / 40, 0, 1) + near(Math.max(0, 128 - m.z), 20) * clamp((m.x - 10) / 40, 0, 1), 0, 1), river: near(Math.max(0, r.d - 3), 9) * (m.y < 9 ? 1 : 0.4), fall: near(at('fall'), 17), city: town * 0.8 + near(at('power'), 26) * 0.6, wood: clamp(0.35 + near(at('camp'), 40) * 0.6 + near(at('shrine'), 40) * 0.7 + clamp((m.y - 6) / 12, 0, 1) * 0.5 - town * 0.3, 0.1, 1.2), night: s.night, town, dusk: at('shrine') < 60 && s.day > 0.66 && s.day < 0.8, port: at('port') < 60 || at('beach') < 50 }; }

  // ---- 地図 ----
  open() { this.shown = true; this.sim.mapped = true; this.pick = ''; this.pins(); this.choose(this.pick); this.info(); requestAnimationFrame(() => this.draw()); }
  close() { this.shown = false; }
  draw() { if (this.sim && this.shown) drawMap($('mapcv'), this.sim, this.me, this.marks()); }
  pins() {
    const s = this.sim, D = s.save, here = s.home()?.id, camp = s.craft.camp(); $('pins').innerHTML = [...Object.entries(PLACES), ...(camp ? [['mine', camp]] : [])].map(([id, p]) => {
      const S = s.sites.find(q => q.id === id), base = id === 'town' || id === 'mine' || S?.own === 0, seen = id === 'mine' || D.seen.includes(id), [x, y] = spot(S ? S.flag : p), cls = base ? 'base' : S ? 'foe' : seen ? 'seen' : 'dim', lock = S?.id === 'fort' && S.own && !s.gate; return `<button data-p="${id}" class="${cls}${here === id ? ' here' : ''}" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%" aria-label="${seen || S ? p.name : 'まだ行っていない場所'}"><i></i><span>${seen || S ? p.name : '？'}${lock ? '<small>門は閉じている</small>' : ''}</span></button>`;
    }).join(''); const m = this.me, [x, y] = spot(m); if (m.alive) $('pins').insertAdjacentHTML('beforeend', `<svg class="me" viewBox="-12 -12 24 24" aria-hidden="true" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%;rotate:${(-m.yaw).toFixed(3)}rad"><path d="M0-10 7.4 8.4 0 4.6-7.4 8.4z"/></svg>`);
  }
  // 移動できない理由。できるときは空
  why(id) { const s = this.sim, m = this.me; return !m.alive ? '復帰するまで移動できません。' : m.mech > 0 ? 'メックに乗っている間は移動できません。' : m.ride ? '乗り物を降りると、移動できます。' : m.hop || m.air ? '地面に立っているときに移動できます。' : s.home()?.id === id ? 'いま、ここにいます。' : !s.calmly() ? '敵が近くにいる間と、戦った直後は移動できません。' : ''; }
  choose(id) {
    this.pick = id; for (const b of $('pins').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.p === id); const el = $('trav'), s = this.sim, p = PLACES[id] || id === 'mine' && s.craft.camp(); if (!p) { el.innerHTML = `<p>${s.sites.some(S => S.own === 0) ? '青い拠点を選ぶと、そこへ移動できます。' : '敵の拠点を取り返すと、地図から移動できるようになります。'}</p>`; return; }
    const S = s.sites.find(q => q.id === id), base = id === 'town' || id === 'mine' || S?.own === 0, seen = id === 'mine' || s.save.seen.includes(id), L = s.chests.filter(c => c.at === id), got = L.filter(c => s.opened.has(c.id)).length, why = base && this.why(id), box = seen && L.length ? `宝箱 ${got}/${L.length}` : '';
    el.innerHTML = `<h3>${seen || S ? p.name : 'まだ行っていない場所'}</h3><p>${base ? [box, why].filter(Boolean).join('　') || (id === 'mine' ? '自分で旗を立てた拠点です。' : '味方の拠点です。') : S ? S.id === 'fort' && !s.gate ? '5つの拠点をすべて取り返すと、門が開きます。' : `敵の拠点。残り${S.left}人。${box}` : seen ? box || '静かな場所です。' : '近くまで行くと、名前と宝箱の場所が分かります。'}</p>${base && !why ? '<button class="primary">ここへ移動する</button>' : ''}`;
  }
  go() { if (!this.pick || this.why(this.pick)) return this.choose(this.pick); const id = this.pick; this.g.resume(); this.sim.travel(id); }
  info() {
    const s = this.sim, d = s.data(), R = s.rank; $('tripinfo').innerHTML = `<dl>${[['時刻', hour(s.day)], ['周', d.round], ['ランク', R.n], ['次まで', R.need - R.have], ['拠点', `${own5(d)}/5`], ['宝箱', `${d.open.length}/${CHEST_IDS.length}`], ['依頼', d.quests], ['乱入', d.events]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><ul>${Object.entries(CHIPS).map(([k, C]) => `<li class="${d.chips[k] ? '' : 'none'}"><span>${C.label}</span><b>${d.chips[k] ? `+${C.step * d.chips[k]}${C.unit}` : '—'}</b><i style="--n:${d.chips[k]}"></i></li>`).join('')}</ul>${s.omi ? `<p class="omi">今日の運勢 <b>${s.omi.name}</b>${s.omi.k ? blessText(s.omi) : s.save.omi.tied ? '結んで厄を落とした' : '結び所に結ぶと強化に変わる'}</p>` : '<p class="omi">今日のおみくじは、まだ引いていません。</p>'}<p class="legend"><i class="main"></i>目標<i class="quest"></i>依頼<i class="event"></i>乱入<i class="box"></i>宝箱<i class="lot"></i>おみくじ<i class="car"></i>車</p>`;
  }
}
const pos = p => ({ x: p.x, y: p.y, z: p.z });
