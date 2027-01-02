// オープンワールド。広い土地を歩いて敵の拠点を取り返し、宝箱と依頼で強くなる。時間切れも負けもない。
// 土地は field.js、CPU は roam-bots.js、依頼と乱入は roam-tasks.js。画面には依存しない。
import { Sim, newCmd } from './sim.js';
import { ROAM, CHIPS, CLASSES, WEAPONS, MECH, MOVE, CAR, BOT_NAMES } from './config.js';
import { field, CHEST_IDS, SITES, PLACES, WATER, gap as rim } from './field.js';
import { FieldPhysics, FieldNav } from './terrain.js';
import { GuardBrain, BuddyBrain, LINES } from './roam-bots.js';
import { BAD, MOST, read, today, cleanOmi } from './omikuji.js';
import { makeCars, carStep, rideTick, hurtCar, getOut } from './car.js';
import { drift, ringStep } from './plane.js';
import { Craft } from './craft.js';
import { questStep, questKill, eventStep, scoutStep } from './roam-tasks.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), face = (a, b) => Math.atan2(a.x - b.x, a.z - b.z), OUT = { alive: false, away: true, respawn: Infinity, unit: null, boss: false };
const NONE = [], gap = (p, q) => rim(p, q.x, q.z); // 場所のふちまでの距離

// ---- 進み具合の保存 ----
const KEY = 'ca-next-roam', NUM = ['xp', 'wins', 'took', 'chests', 'quests', 'events', 'kills', 'time', 'chain'];
// 壊れた保存や古い形でも、読める分だけを使う
export function cleanRoam(o) {
  const num = (v, max = 1e7) => Number.isFinite(v) && v > 0 ? Math.min(max, Math.floor(v)) : 0, some = (L, all) => Array.isArray(L) ? [...new Set(L.filter(k => all.includes(k)))] : [], ids = SITES.map(s => s.id); if (!o || typeof o !== 'object') o = {};
  const d = { v: 1, round: Math.max(1, num(o.round, 99)), ...Object.fromEntries(NUM.map(k => [k, num(o[k])])), chips: Object.fromEntries(Object.keys(CHIPS).map(k => [k, num(o.chips?.[k], CHIPS[k].max)])), own: some(o.own, [...ids, 'fort']), open: some(o.open, CHEST_IDS), seen: some(o.seen, Object.keys(PLACES)), at: 'town', air: num(o.air, 9999), day: Number.isFinite(o.day) ? ((o.day % 1) + 1) % 1 : ROAM.dawn, omi: cleanOmi(o.omi) };
  d.chain %= ROAM.quest.chain; if (ids.some(k => !d.own.includes(k))) d.own = d.own.filter(k => k !== 'fort'); if (d.own.includes(o.at) || o.at === 'mine') d.at = o.at; return d; // 5つそろっていないのに砦だけ落ちている、ということはない
}
export const loadRoam = () => { try { return cleanRoam(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return cleanRoam(null); } };
export const saveRoam = d => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* 保存できなくても遊べる */ } };
// 経験値から、いまのランクと、次までの進み具合を出す
export function rankOf(xp) { let n = 1; while (xp >= ROAM.next(n)) xp -= ROAM.next(n++); return { n, have: xp, need: ROAM.next(n) }; }

export class RoamSim extends Sim {
  constructor(o = {}) {
    super({ ...o, mode: 'team', emit: () => {} }); Object.assign(this, { mode: 'roam', target: Infinity, time: 1e6, phase: 'live', count: 0, emit: o.emit || (() => {}) }); this.core.t = Infinity; this.survey(0);
  }
  setup({ save, human = true, difficulty, date, made }) {
    this.date = date || today; this.luckT = this.luckOn = 0; this.luckHint = false; // date=今日の日付を返す関数
    const F = field(), d = this.save = cleanRoam(save); this.omi = d.omi && d.omi.day === this.date() ? read(d.omi.n) : null; this.map = { ...F, mech: { ...F.mech } }; this.real = human; this.hard = ROAM.hard[difficulty] || 1; this.guns = ROAM.fire[difficulty] || 3; // real=人が遊んでいる。タイトルの背景では仲間だけが街を歩く
    this.cars = makeCars(F.cars); this.car = null; this.useOn = false; this.lap = { n: 0, t: 0, on: false, p: null }; // lap=空の輪。n=くぐった数
    this.chests = [...F.chests, ...F.sites.map(s => ({ ...s.chest, id: s.id + '!', at: s.id, lock: s.id }))]; this.opened = new Set(d.open); this.bands = []; this.turns = new Set(); this.turnT = 0; this.craft = new Craft(this, made); // bands=乱入で来る組 turns=いま撃ってよい敵
    Object.assign(this, { heat: 0, night: 0, main: null, quest: null, event: null, boss: null, coreIn: 0, askT: ROAM.quest.first, evT: ROAM.event.first, lull: ROAM.scout.first, scouts: null, tick4: 0, place: '', sayT: 6, idleT: 40, lockT: 0, padT: 0 }); this.reset();
  }
  reset() { // 拠点と野営地を、いまの周の状態で並べる
    const F = this.map, d = this.save, more = Math.min(4, d.round - 1), squad = o => ({ up: new Set(), on: false, hot: 0, wait: 0, idle: 0, ...o });
    this.sites = F.sites.map(s => squad({ ...s, kind: 'site', own: d.own.includes(s.id) ? 0 : 1, n: s.n + more, left: s.n + more, max: s.max + (d.round > 2 ? 1 : 0) })); this.camps = F.camps.map(c => squad({ ...c, kind: 'camp', r: 9, lv: 0, posts: c.at, rear: c.at, left: c.at.length, max: c.at.length, rest: 0 }));
    this.gate = this.sites.every(s => s.own === 0 || s.id === 'fort'); this.won = d.own.includes('fort'); this.build();
  }
  build() { // 当たり判定と経路。赤の砦のバリアは、門が開くと消える
    const F = this.map; this.phys = new FieldPhysics([...F.solids], F.terrain); this.phys.deep = ROAM.deep; if (this.gate) this.phys.drop(F.solids.filter(b => b.k === 'shield')); this.nav = new FieldNav(this.phys, F.bounds, { water: WATER - 0.25, cap: 2600 }); for (const p of this.craft.list) this.phys.add(p.solids);
  }
  people({ playerName = 'PLAYER', cls = 'esper', weapon = 'rifle' }) {
    const add = (o, Brain) => { const a = { id: this.actors.length, human: false, charge: 0, cmd: newCmd(), kills: 0, deaths: 0, shots: 0, hits: 0, heads: 0, streak: 0, best: 0, cap: 0, x: 0, y: 0, z: 0, yaw: 0, ...o }; this.actors.push(a); if (Brain) a.brain = new Brain(this, a); return a; };
    this.me = add({ team: 0, human: this.real, name: playerName, cls: Object.hasOwn(CLASSES, cls) ? cls : 'esper', weapon: Object.hasOwn(WEAPONS, weapon) ? weapon : 'rifle' }, this.real ? null : BuddyBrain); this.boost();
    const mates = this.me.cls === 'support' ? [['tank', 'scatter'], ['esper', 'rifle']] : [['esper', 'rifle'], ['support', 'rifle']]; for (let i = 0; i < ROAM.allies; i++) add({ team: 0, name: BOT_NAMES[i], cls: mates[i][0], weapon: mates[i][1], base: 1.08, tough: ROAM.mate.tough }, BuddyBrain);
    for (const k of ROAM.crew) { const [c, w] = k.split('-'); add({ team: 1, name: ROAM.names[w], cls: c, weapon: w, wit: ROAM.wit, arm: ROAM.arm, away: true }, GuardBrain); }
  }
  get rank() { return rankOf(this.save.xp); }
  get day() { return (this.save.day + this.clock / ROAM.day) % 1; } // 0=真夜中 0.25=日の出 0.5=正午 0.75=日の入り
  data() { const d = this.save; return { ...d, own: [...d.own], open: [...d.open], seen: [...d.seen], chips: { ...d.chips }, omi: d.omi && { ...d.omi }, day: this.day, time: Math.floor(d.time + this.clock) }; }

  // ---- 出てくる、戻ってくる ----
  get fire() { const d = this.save; return this.guns - (d.round === 1 && !d.own.length ? 1 : 0); } // 同時に撃ってよい敵の数。最初の拠点を取り返すまでは1人少ない
  bases() { return [{ id: 'town', name: PLACES.town.name, ...PLACES.town, back: this.map.homes }, ...this.sites.filter(s => s.own === 0), ...(this.craft.camp() ? [this.craft.camp()] : [])]; }
  get open() { const L = this.craft.list; return L.length ? this.map.open.filter(p => !L.some(q => dist(p, q) < 5)) : this.map.open; } // 何もない開けた所。人が何か建てた所は除く
  foes(p, r) { return this.actors.some(e => e.alive && e.team && dist(e, p) < r); }
  spawn(a) {
    if (a.mech > 0) this.mechEnd(a, 'gone'); if (a.team) { this.appear(a, this.map.homes[0]); Object.assign(a, OUT); return; } // 敵は、近づくまで出さない
    if (a === this.me || !this.real) { const at = this.haven(a); this.appear(a, at); a.protect = ROAM.grace; return; } const by = this.me.alive && !this.me.hop && this.beside(this.me, a); if (!by) { a.respawn = 0.5; return; } this.appear(a, by); if (this.clock > 5) this.say('back', a);
  }
  aimed(p) { const at = { x: p.x, y: p.y + 1.3, z: p.z }; return this.actors.filter(e => e.alive && e.team && !e.away && (dist(e, p) < 16 || dist(e, p) < 52 && this.phys.clear(this.eye(e), at))).length; } // そこを撃てる敵の数
  haven(a) { // 復帰する所。倒れた場所に近くて、敵に狙われていない拠点
    const d = this.save, B = this.bases(), first = a.maxHp === undefined, risk = new Map(B.flatMap(q => q.back.map(p => [p, first ? 0 : this.aimed(p)]))), low = q => Math.min(...q.back.map(p => risk.get(p))), far = q => dist(q, a) + low(q) * 500, b = first ? B.find(q => q.id === d.at) || B[0] : B.filter(q => q.id === 'town' || !this.foes(q, q.r || 30)).reduce((p, q) => far(q) < far(p) ? q : p); if (a === this.me) d.at = b.id; const L = b.back.filter(p => risk.get(p) === low(b)), s = L[(first ? a.id : Math.floor(this.rand() * L.length)) % L.length]; return { ...s, yaw: s.yaw ?? face(s, b) };
  }
  // 人の背中側で、立てて、見通しのよい所。離れた所になければ、すぐそばでもよい。狭くてどこにもなければ null
  beside(m, a) {
    for (let i = 0; i < 60; i++) { const t = m.yaw + (i % 2 ? 1 : -1) * (0.3 + (i % 10) * 0.12), r = i < 30 ? 3.5 + ((i % 5) * 1.5 + Math.floor(i / 10) * 2.5) % 7.5 : 1.5 + (i % 3) * 0.6, x = m.x + Math.sin(t) * r, z = m.z + Math.cos(t) * r, y = this.phys.ground(x, z, m.y + 1); if (Math.abs(y - m.y) > 1.6 || y < WATER - 0.6 || this.phys.blocked(x, z, y) || !this.phys.clear({ x, y: y + 1.2, z }, { x: m.x, y: m.y + 1.4, z: m.z }) || this.mates.some(b => b !== a && b.alive && dist(b, { x, z }) < 1.2)) continue; return { x, y, z, yaw: m.yaw }; }
    return null;
  }
  join(a) { const m = this.me; if (!m.alive || m.ride || a.ride || a.chute || m.hop || m.air || this.seen(a, Math.abs(a.y - m.y) > 3 ? 0 : 12)) return false; const by = this.beside(m, a); if (!by) return false; Object.assign(a, by, { vx: 0, vy: 0, vz: 0, air: false, hop: null, slide: 0 }); a.brain.path = null; a.brain.repathT = 0; return true; }
  seen(a, near = 0) { const m = this.me, d = dist(a, m); return d >= near && d < 70 && Math.cos(face(m, a) - m.yaw) > 0.5 && this.phys.clear(this.eye(m), { x: a.x, y: a.y + 1.2, z: a.z }); } // 人の画面に映っているか
  appear(a, at) { super.appear(a, at); Object.assign(a, { hop: null, chute: null, sink: 0, hang: 0, jam: 0, swim: 0, sx0: at.x, sz0: at.z, wet: false, safe: { x: at.x, y: at.y, z: at.z }, safeT: 0 }); }
  // ---- おみくじ ----
  get lots() { return this.omi || !this.real ? NONE : this.map.luck.map(q => q.box); } // 地図に出す、まだ引いていない所
  fate(dt) { // 台の前に少し立っていると引ける。凶は、結び所に結ぶと強化に変わる
    const m = this.me, L = ROAM.luck, at = k => this.map.luck.find(q => dist(q[k], m) < L.r && Math.abs(q[k].y - m.y) < 1.3), calm = m.alive && !m.ride && !(m.mech > 0) && this.heat <= 0;
    if (!this.luckHint && !this.omi && this.clock > 16 && m.alive && this.place === 'town') { this.luckHint = true; this.say('omi'); }
    const q = calm && (at('box') || at('tie')); if (!q) { this.luckT = 0; this.luckOn = false; return; } if (this.luckOn) return; const box = dist(q.box, m) < L.r, d = this.save, bad = !box && this.omi?.v === BAD && !d.omi.tied; if (!box && !bad) { this.luckOn = true; this.emit('omi', { st: this.omi ? 'fine' : 'none', at: q.tie, f: this.omi }); return; }
    if (this.luckT === 0 && box && this.omi && d.omi.day !== this.date()) { this.omi = null; this.boost(); } if (this.luckT === 0) this.emit('omi', { st: bad ? 'tying' : this.omi ? 'look' : 'shake', at: bad ? q.tie : q.box });
    if ((this.luckT += dt) < (this.omi && box ? 0.3 : L.t)) return; this.luckT = 0; this.luckOn = true;
    if (bad) { d.omi.tied = true; this.emit('omi', { st: 'tied', at: q.tie, f: this.omi }); this.chip('omi'); return; } if (this.omi) { this.emit('omi', { st: 'again', at: q.box, f: this.omi }); return; }
    const n = 1 + Math.floor(this.rand() * MOST); d.omi = { day: this.date(), n, tied: false }; this.omi = read(n); this.boost(); this.emit('omi', { st: 'new', at: q.box, f: this.omi }); if (!this.omi.v) { m.hp = m.maxHp; m.charge = 100; this.chip('omi'); }
  }
  boost() { // 強化チップと、おみくじのご利益を体に反映する
    const m = this.me, c = this.save.chips, f = this.omi, g = n => f?.k === n ? f.add : 0, k = n => (c[n] * CHIPS[n].step + g(n)) / 100; Object.assign(m, { plus: c.plus * CHIPS.plus.step + g('plus'), quick: 1 - k('quick'), base: 1 + k('fast'), wit: 1 + k('wit'), arm: 1 - k('arm'), heal: 1 - k('heal') }); if (!m.maxHp) return; const was = m.maxHp; m.maxHp = CLASSES[m.cls].hp + m.plus; m.hp = Math.max(1, m.hp + m.maxHp - was);
  }
  // 味方の拠点か街にいるときは、装備の変更をその場で反映する
  swap(a) { const n = a.next, k = a.hp / a.maxHp; Object.assign(a, { next: null, cls: n.cls, weapon: n.weapon, ammo: WEAPONS[n.weapon].mag, reload: 0, burstN: 0, aim: 0, bloom: 0, sk: null, cloak: 0, nadeH: 0, skHeld: true }); a.maxHp = CLASSES[a.cls].hp + a.plus; a.hp = Math.max(1, Math.round(a.maxHp * k)); this.emit('kit', { a }); }
  calmly(a = this.me) { return this.heat <= 0 && a.hurtT > 4 && !this.foes(a, 26); }
  home(a = this.me) { return this.bases().find(b => gap(b, a) < 3); }
  // 取り返した拠点へ、地図から移動する
  travel(id) { const m = this.me, b = this.bases().find(q => q.id === id); if (!b || !m.alive || m.ride || m.chute || m.mech > 0 || m.hop || !this.calmly()) return false; const s = b.back[0]; Object.assign(m, { x: s.x, y: s.y, z: s.z, yaw: s.yaw ?? face(s, b), pitch: 0, vx: 0, vy: 0, vz: 0, air: false, slide: 0, protect: 1.5 }); this.save.at = b.id; this.emit('travel', { b }); for (const a of this.mates) if (a.alive) { a.x = s.x; a.z = s.z + 400; this.join(a); } this.survey(0); return true; }
  get mates() { return this.actors.filter(a => !a.team && a !== this.me); }

  // ---- 敵の組 ----
  strength(lv) { return (ROAM.tough[lv] + ROAM.round * (this.save.round - 1)) * this.hard; }
  deploy(S, at, { post = at, hot = false, kit } = {}) { // 手の空いている敵を1人立たせる
    const free = this.actors.filter(a => a.team && a.away); if (!free.length) return null; const high = post.y - (S.y ?? post.y) > 2.5, want = kit?.split('-')[1] || (high && S.kits.includes('sniper') ? 'sniper' : S.kits[Math.floor(this.rand() * S.kits.length)]), a = free.find(q => q.weapon === want) || free[Math.floor(this.rand() * free.length)];
    Object.assign(a, { away: false, boss: false, name: ROAM.names[a.weapon], tough: this.strength(S.lv), unit: S, next: kit ? { cls: kit.split('-')[0], weapon: want } : null }); this.appear(a, { ...at, yaw: hot ? face(at, this.me) : this.rand() * 6.283 }); if (kit) a.name = ROAM.names[want]; a.protect = 0; a.charge = this.rand() * 40; S.up.add(a); a.brain.join(S, post, hot); return a;
  }
  // いま外に出てよい人数。砦の隊長は、出てくるまで数に入れない
  men(S) { return Math.min(S.max, S.left - (S.id === 'fort' && !S.rose ? 1 : 0)); }
  remove(a) { a.unit?.up.delete(a); if (a === this.boss) { a.unit.rose = false; this.boss = null; } if (a.mech > 0) this.mechEnd(a, 'gone'); Object.assign(a, OUT); this.emit('leave', { a }); }
  mix(L) { const o = [...L]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; }
  muster(S) { S.on = true; S.hot = 0; const P = this.mix(S.posts); for (let i = 0; i < this.men(S); i++) this.deploy(S, P[i % P.length]); if (S.kind !== 'event') this.say('spot'); }
  dismiss(S) { S.on = false; for (const a of [...S.up]) this.remove(a); if (S.kind === 'camp') S.left = S.max; }
  rouse() { // 近い組から順に起こす。使い回す人数が足りなければ、遠くで静かにしている組を片づけて回す
    const m = this.me, L = [...this.sites.filter(S => S.own && (S.id !== 'fort' || this.gate)), ...this.camps.filter(S => S.rest <= 0)].map(S => [S, gap(S, m)]).sort((a, b) => a[1] - b[1]), free = () => this.actors.filter(a => a.team && a.away).length; for (const [S, g] of L) if (S.on && g > ROAM.sleep) this.dismiss(S);
    for (const [S, g] of L) { if (S.on || g > (S.kind === 'camp' ? ROAM.camp.wake : ROAM.wake)) continue; const need = this.men(S); for (let i = L.length - 1; i >= 0 && free() < need; i--) { const [V, d] = L[i]; if (V.on && V.hot <= 0 && d > g + 8) this.dismiss(V); } if (free() >= need) this.muster(S); }
  }
  refill(S, dt) { // 倒された分の援軍を、人から見えない所に出す
    S.hot = Math.max(0, S.hot - dt); if (this.men(S) <= S.up.size || (S.wait -= dt) > 0) return; const m = this.me, R = S.rear.filter(p => dist(p, m) > 13 && !this.phys.clear(this.eye(m), { x: p.x, y: p.y + 1.3, z: p.z })), P = R.length ? R : [S.rear.reduce((a, b) => dist(a, m) > dist(b, m) ? a : b)], at = P[Math.floor(this.rand() * P.length)]; if (this.deploy(S, at, { post: S.posts[Math.floor(this.rand() * S.posts.length)], hot: S.hot > 0 })) S.wait = 1.6 + this.rand() * 1.8;
  }
  seek(S, dt) { // 残りが少なく、しばらく出会わなければ、敵の方から向かってくる。最後の1人を探し回らなくてよい
    S.idle = [...S.up].some(a => a.brain.target) ? 0 : S.idle + dt; if (S.idle < 7 || S.left > 4 || gap(S, this.me) > 12 || !this.me.alive) return; S.idle = 3; for (const a of S.up) a.brain.warn(this.me);
  }
  alarm(b, t) { // 1人が気づくと、同じ組の近くの敵にも伝わる
    const S = b.squad; this.heat = Math.max(this.heat, 7); if (!S) return; const first = S.hot <= 0; S.hot = 14; for (const a of S.up) if (a.brain !== b && dist(a, b.a) < 36) a.brain.warn(t); if (first) { this.emit('alarm', { a: b.a, S }); this.say('alarm'); }
  }
  band(o) { const S = { kind: 'event', r: 12, lv: Math.min(2, this.save.own.length >> 1), up: new Set(), on: true, hot: 0, wait: 0, kits: ['rifle', 'smg', 'burst', 'scatter'], ...o }; S.rear ||= S.posts; S.max ??= S.left; this.bands.push(S); return S; }
  around(at, n, r = 6) { const out = []; for (let i = 0; i < 40 && out.length < n; i++) { const t = this.rand() * 6.283, k = r * (0.4 + 0.6 * this.rand()), q = this.nav.nearest({ x: at.x + Math.sin(t) * k, y: at.y, z: at.z + Math.cos(t) * k }); if (q && Math.abs(q.y - at.y) < 2 && out.every(o => dist(o, q) > 2)) out.push({ x: q.x, y: q.y, z: q.z }); } return out.length ? out : [at]; }

  // ---- 動き ----
  tick(a, dt) { if (a.ride) return rideTick(this, a, dt); super.tick(a, dt); }
  move(a, dt) {
    if (a.chute) return drift(this, a, dt); if (a.hop) return this.soar(a, dt); const T = this.map.terrain; a.wet = !a.air && a.y < WATER - 0.3; a.fast = (a.base || 1) * (a.wet ? ROAM.wade : 1); const y = a.y; super.move(a, dt); a.hang = a.air && a.y === y ? a.hang + dt : 0; if (a.hang > 0.1) a.coyote = 0.12; if (a.hang > 1.2) return this.rescue(a); // hang=急な斜面と壁のあいだの溝で、立てもすべれもしない。跳ぶことはできる
    if (a.y < ROAM.deep + 0.6 && T.at(a.x, a.z) < ROAM.deep) { if ((a.sink += dt) > 0.45) this.rescue(a); } else { a.sink = 0; if (!a.air && (a.safeT -= dt) <= 0) { a.safeT = 0.4; if (this.phys.blocked(a.x, a.z, a.y, a.low ? MOVE.crouchHeight : MOVE.height, 0.3) && !(a.mech > 0)) { if (++a.jam > 2) this.rescue(a); } else { a.jam = 0; if (!a.wet) { Object.assign(a.safe, { x: a.x, y: a.y, z: a.z }); a.swim = 0; } else if (!(a.cmd.f || a.cmd.r) || Math.hypot(a.x - a.sx0, a.z - a.sz0) > 1.5) { a.swim = 0; a.sx0 = a.x; a.sz0 = a.z; } else if (++a.swim > 9) this.rescue(a); } } } // jam=何かにめり込んだ swim=がけの下の水辺で進めない。どちらも、少し前に立っていた所へ戻す
  }
  meteor(a, dt) { a.hop = a.chute = null; super.meteor(a, dt); }
  rescue(a) { const from = { x: a.x, y: a.y, z: a.z }; Object.assign(a, { ...a.safe, vx: 0, vy: 0, vz: 0, air: false, sink: 0, hang: 0, jam: 0, swim: 0 }); a.brain?.reset(); this.emit('splash', { a, from, deep: from.y < WATER }); } // 深い水に落ちたら、少し前に立っていた所へ戻る
  // 飛び台。決まった弧で飛ぶので、必ず着地点に届く
  launch(a, p, dx = 0, dz = 0) {
    const g = MOVE.gravity, to = { x: p.to.x + dx, y: p.to.y, z: p.to.z + dz }, rise = to.y - a.y, top = Math.max(0, rise) + p.up, v = Math.sqrt(2 * g * top), T = v / g + Math.sqrt(2 * (top - rise) / g); a.hop = { x: a.x, y: a.y, z: a.z, to, v, T, t: 0 }; Object.assign(a, { air: true, slide: 0, low: false, sprinting: false, vx: (to.x - a.x) / T, vz: (to.z - a.z) / T, vy: v }); this.emit('hop', { a, p });
  }
  soar(a, dt) {
    const h = a.hop, g = MOVE.gravity; h.t = Math.min(h.T, h.t + dt); const k = h.t / h.T; a.x = h.x + (h.to.x - h.x) * k; a.z = h.z + (h.to.z - h.z) * k; a.y = h.y + h.v * h.t - g * h.t * h.t / 2; a.vy = h.v - g * h.t; a.air = true; a.low = a.sprinting = false; a.eyeH += (MOVE.eye - a.eyeH) * Math.min(1, dt * 14);
    if (h.t >= h.T) { a.hop = null; a.y = h.to.y; a.vx *= 0.2; a.vz *= 0.2; Object.assign(a.safe, h.to); if (a === this.me) this.padT = 0.7; }
  }
  pads(dt) {
    const m = this.me; this.padT -= dt; if (m.alive && !m.ride && !m.air && !m.hop && !(m.mech > 0) && !m.sk && this.padT <= 0) for (const p of this.map.pads) if (dist(p.from, m) < ROAM.pad && Math.abs(p.from.y - m.y) < 0.6) {
      this.launch(m, p); let i = 0; for (const a of this.mates) if (a.alive && !(a.mech > 0) && dist(a, m) < 18) a.cue = { p, t: 0.35 * ++i, s: i % 2 ? 1 : -1 }; break; // 近くの仲間も、少し遅れて続く
    }
    for (const a of this.mates) if (a.cue && (a.cue.t -= dt) <= 0) { const { p, s } = a.cue, q = p.from, free = (x, z) => !this.phys.blocked(x, z, p.to.y) && Math.abs(this.phys.ground(x, z, p.to.y) - p.to.y) < 0.3; a.cue = null; if (!a.alive) continue; Object.assign(a, { x: q.x, y: q.y, z: q.z }); const o = [[s * 1.3, 0.8], [s * 1.3, -0.8], [0, 0]].find(([x, z]) => free(p.to.x + x, p.to.z + z)) || [0, 0]; this.launch(a, p, ...o); a.brain.path = null; }
  }
  shoot(a, next) { if (a === this.me) this.heat = Math.max(this.heat, 7); super.shoot(a, next); }

  // ---- 倒す、倒される ----
  damage(e, a, v, o = {}) {
    if (e.ride && e.alive && !(e.protect > 0)) { const c = e.ride; hurtCar(this, c, v * (1 - CAR.share)); v = Math.max(1, Math.round(v * CAR.share)); } const was = e.alive, quiet = !!e.team && !e.brain.spotted && !(e.mech > 0); super.damage(e, a, a.team || a === this.me ? v : Math.ceil(v * ROAM.mate.dmg), o); if (e === this.me || a === this.me) this.heat = Math.max(this.heat, 7); if (was && !e.alive) { e.chute = null; if (e.ride) { const r = e.ride; getOut(this, e, 'down'); if (e === this.me) r.brakeOn = false; } this.fell(e, a, { ...o, quiet }); }
  }
  fell(e, a, { head = false, kind = a.weapon, quiet = false }) {
    if (!e.team) { if (e !== this.me) { e.respawn = ROAM.back; this.say('down', e); } return; }
    const S = e.unit, X = ROAM.xp, mine = a === this.me; Object.assign(e, { respawn: Infinity, fade: ROAM.corpse, unit: null }); if (mine) { this.save.kills++; this.gain(X.kill + (head ? X.head : 0) + (quiet ? X.quiet : 0), quiet ? '不意打ち' : head ? 'ヘッドショット' : '撃破'); } else if (!a.team) this.gain(X.help, '仲間の撃破'); questKill(this, { e, a, head, kind, quiet, mine });
    if (e === this.boss) this.boss = null; if (!S) return; S.up.delete(e); S.left--; S.hot = Math.max(S.hot, 10); S.wait = Math.max(S.wait, 1.2); if (S.kind === 'event') S.fell?.(e); if (S.left > 0) return;
    if (S.kind === 'camp') { S.rest = ROAM.camp.rest; S.on = false; this.gain(X.camp, S.name); this.emit('camp', { S }); } else if (S.kind === 'site') this.take(S);
  }
  // オーバーコアに乗れるのは人だけ。砦の隊長のメックは別に数える
  coreFor() { return false; }
  coreStep(dt) { const C = this.core, M = this.map.mech, m = this.me; if (C.rider >= 0 || C.t === Infinity && !C.on) return; if (!C.on) return super.coreStep(dt); C.age += dt; if (m.alive && !m.ride && !m.sk && !m.hop && !(m.mech > 0) && Math.abs(m.y - M.y) < 1.3 && dist(m, M) < M.r) this.board(m); }
  summon(at) { this.map.mech = { x: at.x, y: at.y, z: at.z, r: 2.2, top: at.y + 3.3 }; Object.assign(this.core, { on: false, rider: -1, t: MECH.warn + 0.001 }); }
  mechEnd(a, why, by) { const other = this.core.rider !== a.id && { ...this.core }; super.mechEnd(a, why, by); Object.assign(this.core, other || { t: Infinity }); if (!other && this.boss?.mech > 0) this.coreIn = MECH.again; }

  // ---- 取り返す、奪われる ----
  take(S) {
    const d = this.save, fort = S.id === 'fort'; Object.assign(S, { own: 0, on: false, hot: 0, storm: null }); if (!d.own.includes(S.id)) d.own.push(S.id); d.took++; d.at = S.id; this.gain(fort ? ROAM.xp.fort : ROAM.xp.site, fort ? '赤の砦' : '拠点'); this.emit('take', { S }); if (this.me.alive) this.me.hp = this.me.maxHp; if (fort) { d.wins++; this.won = true; this.emit('clear', { round: d.round }); this.say('clear'); } else this.say('take');
    if (!this.gate && this.sites.every(s => s.own === 0 || s.id === 'fort')) { this.gate = true; this.phys.drop(this.map.solids.filter(b => b.k === 'shield')); this.nav = new FieldNav(this.phys, this.map.bounds, { water: WATER - 0.25, cap: 2600 }); this.emit('gate', {}); this.say('gate'); } this.survey(0);
  }
  lose(S, L) { // 襲撃を追い払えなければ、残った敵がそのまま居座る。砦の門は、一度開いたら閉じない
    const d = this.save; d.own = d.own.filter(k => k !== S.id); if (d.at === S.id) d.at = 'town'; Object.assign(S, { own: 1, on: true, left: L.length + 1, hot: 10, wait: 4 }); for (const a of L) { a.unit = S; S.up.add(a); a.brain.join(S, S.posts[a.id % S.posts.length], false); } this.emit('lost', { S });
  }
  rise(S) { // 砦の隊長。大きなメックに乗って出てくる
    const B = ROAM.boss, a = this.deploy(S, S.boss, { hot: true, kit: 'tank-lmg' }); if (!a) return; S.rose = true; this.boss = a; Object.assign(a, { name: B.name, boss: true, maxHp: Math.round(CLASSES.tank.hp * B.tough), mech: 1e6, armor: B.armor + 120 * (this.save.round - 1), boot: MECH.boot }); a.full = a.armor; a.hp = a.maxHp; this.fit(a); this.coreIn = B.core; this.emit('boss', { a }); this.emit('board', { a }); this.say('boss');
  }
  again() { const d = this.save; Object.assign(d, { round: Math.min(99, d.round + 1), own: [], open: [], at: 'town' }); this.opened.clear(); for (const S of [...this.sites, ...this.camps]) this.dismiss(S); this.quest = null; this.reset(); this.emit('round', { n: d.round }); this.survey(0); }

  // ---- 宝箱、強化、経験値 ----
  gain(n, why) { const d = this.save, m = this.me, was = this.rank.n; if (this.omi?.k === 'xp') n = Math.round(n * (1 + this.omi.add / 100)); d.xp += n; this.emit('xp', { n, why }); const now = this.rank.n; if (now === was) return; if (m.alive) { m.hp = m.maxHp; m.charge = 100; m.nadeCd = 0; } this.emit('rank', { n: now }); } // ランクが上がると、体力もスキルもすぐ満タンになる
  chip(why) { const c = this.save.chips, L = Object.keys(CHIPS).filter(k => c[k] < CHIPS[k].max); if (!L.length) { this.gain(ROAM.xp.full, '強化はすべて最大'); return null; } const k = L[Math.floor(this.rand() * L.length)]; c[k]++; this.boost(); this.emit('chip', { k, n: c[k], why }); return k; }
  lids(dt) {
    const m = this.me, C = ROAM.chest; this.lockT -= dt; if (!m.alive || m.ride) return; let at = null; for (const c of this.chests) if (!this.opened.has(c.id) && Math.abs(c.x - m.x) < C.r && dist(c, m) < C.r && Math.abs(c.y - m.y) < 1.3) { at = c; break; }
    if (!at) { this.lidT = 0; return; } const S = at.lock && this.sites.find(s => s.id === at.lock); if (S && S.own) { if (this.lockT <= 0) this.emit('locked', { c: at, S }); this.lockT = 3; return; }
    if ((this.lidT = (this.lidT || 0) + dt) < C.t) return; this.lidT = 0; this.opened.add(at.id); this.save.open.push(at.id); this.save.chests++; this.emit('chest', { c: at }); this.gain(ROAM.xp.chest, '宝箱'); this.chip('chest'); this.say('chest');
  }

  // 一度に撃ってくる敵の数を絞り、順番に撃たせる。すぐそばの敵と、砦の隊長は、いつでも撃てる
  order() {
    const m = this.me, L = this.actors.filter(a => a.alive && a.team && a.brain.target); for (const a of this.turns) if (!L.includes(a)) this.turns.delete(a); if ((this.turnT -= 0.25) <= 0) { this.turnT = 1.6; if (L.length > this.fire && this.turns.size) this.turns.delete([...this.turns][0]); }
    for (const a of L) if (a.mech > 0 || dist(a, m) < 9) this.turns.add(a); const rest = L.filter(a => !this.turns.has(a)).sort((a, b) => dist(a, m) * (0.6 + this.rand()) - dist(b, m) * (0.6 + this.rand())); while (this.turns.size < this.fire && rest.length) this.turns.add(rest.shift());
  }

  // ---- 毎回の進行 ----
  step(dt) {
    super.step(dt); if (!this.real) return; const m = this.me; this.heat = Math.max(0, this.heat - dt); this.sayT -= dt; if (!this.hi && this.clock > 3.2) { this.hi = true; this.sayT = 0; this.say('start'); } for (const a of this.actors) if (a.fade > 0 && (a.fade -= dt) <= 0) Object.assign(a, OUT);
    this.pads(dt); this.lids(dt); this.fate(dt); carStep(this, dt); ringStep(this, dt); if (this.coreIn > 0 && (this.coreIn -= dt) <= 0 && this.boss && this.core.rider < 0 && !this.core.on) this.summon(field().mech);
    questStep(this, dt); eventStep(this, dt); scoutStep(this, dt); this.nav.warm(m, 62, 24); if ((this.tick4 += dt) >= 0.25) { this.survey(this.tick4); this.tick4 = 0; }
  }
  survey(dt) { // 0.25秒に1回の見回り。近くの拠点を起こし、遠くの拠点を眠らせる
    const m = this.me, h = (this.day - 0.5) * 2, was = this.night; this.night = clamp((Math.abs(h) - 0.46) / 0.12, 0, 1); if (!this.real) return; this.order(); if (was < 0.5 && this.night >= 0.5) this.say('night'); else if (was >= 0.5 && this.night < 0.5) this.say('dawn');
    for (const S of this.camps) { S.hot = Math.max(0, S.hot - dt); if (S.rest > 0 && (S.rest -= dt) <= 0) S.left = S.max; } this.rouse();
    for (const S of this.sites) if (S.on) { if (S.id === 'fort' && !S.rose && S.left <= ROAM.boss.when) this.rise(S); this.refill(S, dt); this.seek(S, dt); }
    for (const S of this.bands) { if (S.end) for (const a of [...S.up]) if (!this.seen(a) && dist(a, m) > 26) this.remove(a); if (!S.end) this.refill(S, dt); } this.bands = this.bands.filter(S => !S.end || S.up.size);
    this.main = this.aimFor(); this.where(); if (m.next && m.alive && !m.ride && !(m.mech > 0) && !m.hop && this.home() && this.calmly()) this.swap(m);
    if (this.won && m.alive && dist(m, this.map.things.find(t => t.k === 'holo')) < 9 && this.calmly()) this.again(); if (this.heat > 0 || this.event) this.idleT = Math.max(this.idleT, 25); else if ((this.idleT -= dt) <= 0) { this.idleT = 50 + this.rand() * 50; this.say('idle'); }
  }
  get here() { const p = PLACES[this.place]; return !p ? '' : gap(p, this.me) < 14 ? p.name : '野山'; } // 画面に出す、いまいる場所の名前
  where() { // いまいる場所。初めて来た所は経験値になる
    const m = this.me, id = Object.keys(PLACES).find(k => gap(PLACES[k], m) < 2 && Math.abs(m.y - PLACES[k].y) < 30); if (!id || id === this.place) return; const d = this.save, first = !d.seen.includes(id); this.place = id; if (first) d.seen.push(id); this.emit('area', { id, name: PLACES[id].name, first }); if (first && id !== 'town') this.gain(ROAM.xp.area, '新しい場所');
  }
  aimFor() { // 次にすること。一番近くて、強すぎない拠点をすすめる
    const m = this.me, L = this.sites.filter(s => s.own && s.id !== 'fort'), F = this.sites.at(-1), of = this.sites.length - 1; if (this.won) { const h = this.map.things.find(t => t.k === 'holo'); return { text: '街の広場へ戻ると、次の周が始まる', name: PLACES.town.name, at: { x: h.x, y: PLACES.town.y, z: h.z } }; }
    if (F.own && this.gate && (F.on && gap(F, m) < 12 || !L.length)) return { text: '赤の砦を落とす', name: F.name, at: F.flag, S: F, n: F.n - F.left, of: F.n, near: gap(F, m) < 6 }; const old = this.main?.S, cost = s => gap(s, m) + s.lv * 45 - (s === old ? 25 : 0), S = L.find(s => gap(s, m) < 6) || L.reduce((a, b) => cost(b) < cost(a) ? b : a);
    return { text: '拠点を取り返す', name: S.name, at: S.flag, S, n: of - L.length, of, near: gap(S, m) < 6 };
  }
  say(k, who) { // 仲間のひとこと。続けては言わない
    const L = this.mates.filter(a => a.alive || a === who), must = ['take', 'gate', 'boss', 'clear'].includes(k); if (!this.real || !L.length || this.sayT > 0 && !must) return; const a = who || L[Math.floor(this.rand() * L.length)], T = LINES[k][a.id % 2]; this.sayT = 9; this.emit('say', { a, text: T[Math.floor(this.rand() * T.length)], k });
  }
}
