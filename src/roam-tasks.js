// オープンワールドの依頼と乱入。依頼は1つずつ出て、3つ続けて果たすと強化が1枚もらえる。
// 乱入はときどき起きる。どちらも、放っておいて好きに歩いてよい。
import { ROAM, CLASSES } from './config.js';
import { ROADS, gap } from './field.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), pick = (S, L) => L[Math.floor(S.rand() * L.length)], within = (S, L, a, b) => L.filter(p => { const d = dist(p, S.me); return d >= a && d <= b; });
const reach = (S, p, r = ROAM.quest.reach) => S.me.alive && dist(S.me, p) < r && Math.abs(S.me.y - p.y) < 2.6, quiet = (S, p, r) => S.sites.every(s => s.own === 0 || gap(s, p.x, p.z) > r); // quiet=敵の拠点から離れている
// 目印を出す所。建物の上にあるものへは、下にいる間は、そこへ飛べる飛び台の乗り場を指す。何段も乗り継ぐこともある
export function way(S, p, n = 0) {
  const m = S.me, up = q => q.y > S.map.terrain.at(q.x, q.z) + 3; if (p.y < m.y + 3 || n > 6 || !up(p)) return p;
  const L = S.map.pads.filter(d => up(d.to) && Math.abs(d.to.y - p.y) < 1.5 && dist(d.to, p) < 12).sort((a, b) => dist(a.from, m) - dist(b.from, m)); return L.length ? way(S, L[0].from, n + 1) : p;
}
// 荷物の受け取り場所と届け先
const stops = S => [{ id: 'town', name: '街', ...S.map.homes[4] }, ...S.camps.map(c => ({ id: c.id, name: c.name, ...c.at[0] })), ...S.sites.filter(s => s.own === 0).map(s => ({ id: s.id, name: s.name, ...s.back[0] }))];
// 道に沿って並べた光の輪。敵の拠点の手前で切る
function course(S) {
  const out = []; for (const r of ROADS) for (const P of [r.p, [...r.p].reverse()]) { const L = []; let left = 0, go = true; for (let i = 0; i < P.length - 1 && go; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], l = Math.hypot(bx - ax, bz - az); let s = left; for (; s < l; s += 15) { const x = ax + (bx - ax) * s / l, z = az + (bz - az) * s / l, p = { x, z, y: S.phys.ground(x, z, 60) }; if (!quiet(S, p, 18) || S.phys.blocked(x, z, p.y)) { go = false; break; } L.push(p); } left = s - l; } if (L.length >= 5 && dist(L[0], S.me) < 130) out.push(L.slice(0, 9)); }
  return out.length ? pick(S, out.sort((a, b) => dist(a[0], S.me) - dist(b[0], S.me)).slice(0, 4)) : null;
}
const STYLES = [['head', 'ヘッドショットで倒す', 3], ['nade', 'グレネードで倒す', 2], ['skill', 'スキルで倒す', 2], ['quiet', '気づかれる前に倒す', 2]];
// make=作れなければ null。step が true を返すと達成。at=目印の場所 name=目印の名前 time=残り時間（なければ無制限）
export const QUESTS = {
  camp: {
    make(S) { const c = pick(S, within(S, S.camps, 20, 150).filter(c => c.rest <= 0 && !c.on)); return c && { text: '敵の集まりを倒す', name: c.name, at: c.at[0], need: c.max, c }; },
    step(S, q) { q.n = q.c.rest > 0 ? q.need : q.c.max - q.c.left; return q.c.rest > 0; },
  },
  carry: {
    make(S) { const L = stops(S), a = pick(S, within(S, L, 6, 80)), b = a && pick(S, L.filter(p => dist(p, a) > 50 && dist(p, a) < 150 && quiet(S, p, 20))); return b && { text: '荷物を受け取る', name: a.name, at: a, to: b }; },
    step(S, q) { if (!reach(S, q.at)) return false; if (q.st) return true; Object.assign(q, { st: 1, at: q.to, name: q.to.name, text: '荷物を届ける', time: Math.ceil(dist(S.me, q.to) / 5.2 + 14) }); S.emit('quest', { q, st: 'step' }); return false; },
  },
  race: {
    make(S) { const L = course(S); return L && { text: '光の輪を順にくぐる', name: '', at: L[0], rings: L, need: L.length }; },
    step(S, q) { if (!reach(S, q.at, 3.4)) return false; if (++q.n >= q.need) return true; if (q.n === 1) q.time = Math.ceil((q.need - 1) * 15 / 7.2 + 6); q.at = q.rings[q.n]; S.emit('quest', { q, st: 'step' }); return false; },
  },
  style: {
    make(S) { if (!S.sites.some(s => s.own)) return null; const [style, text, need] = pick(S, STYLES.filter(([k]) => k !== 'skill' || ['esper', 'tank'].includes(S.me.cls))); return { style, text, need, name: '', at: null }; },
    kill(S, q, k) { if (k.mine && (q.style === 'head' ? k.head : q.style === 'nade' ? k.kind === 'nade' : q.style === 'skill' ? ['beam', 'meteor'].includes(k.kind) : k.quiet)) q.n++; return q.n >= q.need; },
  },
  view: {
    make(S) { const v = pick(S, within(S, S.map.views, 12, 170).filter(v => v.name !== S.lastView && quiet(S, v, 0.1))); if (!v) return null; S.lastView = v.name; return { text: '見晴らしのよい所へ行く', name: v.name, at: v }; },
    step: (S, q) => reach(S, q.at),
  },
  chest: {
    make(S) { const c = within(S, S.chests.filter(c => !S.opened.has(c.id) && quiet(S, c, 0.1)), 12, 140).sort((a, b) => dist(a, S.me) - dist(b, S.me))[0]; return c && { text: '宝箱を見つけて開ける', name: '宝箱', at: c, c }; },
    step: (S, q) => S.opened.has(q.c.id),
  },
};
export function ask(S, kind) {
  const L = kind ? [kind] : S.mix(Object.keys(QUESTS)).sort((a, b) => (a === S.lastQ) - (b === S.lastQ)); // 同じ依頼が続かないようにする
  for (const k of L) { const q = QUESTS[k].make(S); if (!q) continue; S.quest = { k, n: 0, need: 0, step: S.save.chain + 1, ...q, mark: q.at && way(S, q.at) }; S.lastQ = k; S.emit('quest', { q: S.quest, st: 'new' }); return S.quest; } S.askT = 10; return null;
}
function close(S, ok) {
  const q = S.quest, d = S.save; S.quest = null; S.askT = ROAM.quest.gap; if (!ok) { d.chain = 0; S.emit('quest', { q, st: 'fail' }); return; }
  d.quests++; S.emit('quest', { q, st: 'done' }); S.gain(ROAM.xp.quest, '依頼'); if (++d.chain >= ROAM.quest.chain) { d.chain = 0; S.gain(ROAM.xp.chain, '連続で達成'); S.chip('chain'); }
}
export function questStep(S, dt) { const q = S.quest; if (!q) { if (S.me.alive && (S.askT -= dt) <= 0) ask(S); return; } q.mark = q.at && way(S, q.at); if (q.time !== undefined && (q.time -= dt) <= 0) close(S, false); else if (S.me.alive && QUESTS[q.k].step?.(S, q, dt)) close(S, true); }
export function questKill(S, k) { const q = S.quest; if (q && QUESTS[q.k].kill?.(S, q, k)) close(S, true); }

// ---- 乱入 ----
const spot = (S, a, b) => pick(S, within(S, S.map.open, a, b).filter(p => quiet(S, p, 14)));
export const EVENTS = {
  core: { // オーバーコアが降りてくる。敵が先に集まる
    make(S) { const at = spot(S, 35, 95); if (!at) return null; S.summon(at); return { text: 'オーバーコアに乗る', name: 'オーバーコア', at, time: 85, band: S.band({ x: at.x, z: at.z, left: 3, posts: S.around(at, 3, 8) }) }; },
    step: S => S.core.rider === S.me.id, end(S, e, ok) { if (!ok) Object.assign(S.core, { on: false, t: Infinity }); },
  },
  supply: { // 補給ポッドが落ちてくる。そばに少し立っていると開く
    make(S) { const at = spot(S, 22, 80); return at && { text: '補給ポッドを開ける', name: '補給ポッド', at, fall: 6, hold: 0, time: 95 }; },
    step(S, e, dt) { if (e.fall > 0) { if ((e.fall -= dt) <= 0) { S.emit('pod', { at: e.at }); e.band = S.band({ x: e.at.x, z: e.at.z, left: 3, posts: S.around(e.at, 3, 10) }); } return false; } e.hold = reach(S, e.at, 2.8) ? e.hold + dt : Math.max(0, e.hold - dt); if (e.hold < 1.5) return false; const m = S.me; m.hp = m.maxHp; m.charge = 100; m.nadeCd = 0; S.chip('supply'); return true; },
  },
  bounty: { // 名前のある強い敵が、手下を連れて歩き回る
    make(S) {
      const at = spot(S, 45, 110); if (!at) return null; const walk = [at]; for (let i = 0; i < 4; i++) { const L = S.map.open.filter(p => { const d = dist(p, walk.at(-1)); return d > 14 && d < 40 && quiet(S, p, 20) && walk.every(w => dist(w, p) > 12); }); if (L.length) walk.push(pick(S, L)); }
      const [name, kit] = pick(S, ROAM.hero), band = S.band({ x: at.x, z: at.z, r: 60, left: 3, posts: S.around(at, 3, 4), walk, step: 0 }), a = S.deploy(band, band.posts[0], { kit }); if (!a) { band.end = true; return null; } a.name = name; a.hero = true; a.hp = a.maxHp = Math.round(CLASSES[a.cls].hp * ROAM.heroTough * S.strength(band.lv)); return { text: '賞金首を倒す', name, at: a, a, time: 190, band };
    },
    step: (S, e) => !e.a.alive || e.a.unit !== e.band,
  },
  raid: { // 取り返した拠点が襲われる。時間までに追い払えないと、敵が居座る
    make(S) { const s = pick(S, S.sites.filter(s => s.own === 0 && s.id !== 'fort' && gap(s, S.me.x, S.me.z) < 105)), from = s && pick(S, S.map.open.filter(p => { const d = dist(p, s); return d > s.r + 12 && d < s.r + 50 && dist(p, S.me) > 30; })); return from && { text: '襲われた拠点を守る', name: s.name, at: s.flag, s, time: 120, need: 5, n: 0, band: S.band({ x: s.x, z: s.z, r: s.r, left: 5, max: 4, posts: S.around(from, 4, 6), storm: s.flag }) }; },
    step(S, e) { e.n = 5 - e.band.left; return e.band.left <= 0; }, end(S, e, ok) { if (ok) return; const L = [...e.band.up]; e.band.up.clear(); S.lose(e.s, L); },
  },
};
export function stir(S, kind) { for (const k of kind ? [kind] : S.mix(Object.keys(EVENTS)).sort((a, b) => (a === S.lastE) - (b === S.lastE))) { const e = EVENTS[k].make(S); if (!e) continue; S.event = { k, ...e }; S.lastE = k; S.emit('event', { e: S.event, st: 'new' }); if (k === 'raid') S.say('raid'); return S.event; } return null; }
// 見回り。拠点に近づかずに歩いていても敵に出会えるように、静かな時間が続いたら、見えない所から2人が歩いてくる
export function scoutStep(S, dt) {
  const R = ROAM.scout, m = S.me, b = S.scouts; if (b) { b.time -= dt; if (b.time <= 0 || b.left <= 0 || !b.up.size) { b.end = true; S.scouts = null; S.lull = R.gap; return; } if (S.heat <= 0 && (b.turn -= dt) <= 0) { b.turn = 6; Object.assign(b.walk[0], { x: m.x, y: m.y, z: m.z }); } if (!b.told && S.foes(m, 34)) { b.told = true; S.say('scout'); } return; }
  if (S.heat > 0) { S.lull = Math.max(S.lull, R.gap); return; } if (!m.alive || m.hop || S.event || S.boss || S.won || (S.lull -= dt) > 0) return; S.lull = 5;
  const at = pick(S, within(S, [...S.map.open, ...S.map.homes], ...R.from).filter(p => Math.abs(p.y - m.y) < 6 && !S.seen(p) && quiet(S, p, 4))); if (!at || S.actors.filter(a => a.team && a.away).length < R.left) return;
  const q = S.scouts = S.band({ x: at.x, z: at.z, r: 60, left: R.left, posts: S.around(at, R.left, 3), walk: [{ x: m.x, y: m.y, z: m.z }], step: 0, time: R.time, turn: 6 }); S.muster(q);
}
export function eventStep(S, dt) {
  const e = S.event; if (!e) { if (!S.me.alive || (S.evT -= dt) > 0) return; const busy = S.boss || S.core.rider >= 0 || S.won || S.sites.some(s => s.on && s.hot > 0); S.evT = busy || !stir(S) ? 12 : 0; return; } // 拠点で戦っている最中には起こさない
  e.time -= dt; const ok = EVENTS[e.k].step(S, e, dt); if (!ok && e.time > 0) return; S.event = null; const [a, b] = ROAM.event.gap; S.evT = a + S.rand() * (b - a); EVENTS[e.k].end?.(S, e, ok); if (e.band) e.band.end = true; if (ok) { S.save.events++; S.gain(ROAM.xp.event, '乱入'); } S.emit('event', { e, st: ok ? 'done' : 'gone' });
}
