// 部屋と試合の進行。通信そのもの(link)は外から渡すので、画面も回線もなしで試せる。
// link = { send(文字列), fast(バイナリ), close(), on: { text, bin, close } }
import { MATCH, DIFFICULTY, cleanMode } from './config.js';
import { cleanStage, nextStage } from './map-data.js';
import { Sim } from './sim.js';
import { RemoteSim } from './remote.js';
import { cleanTitle } from './records.js';
import { PROTO, SEND_HZ, MAX_HUMANS, cleanName, cleanKit, cleanFace, readInputs, packSnap, packEvent } from './protocol.js';

const parse = s => { try { const m = typeof s === 'string' && s.length < 2e5 ? JSON.parse(s) : null; return m && typeof m.t === 'string' ? m : null; } catch { return null; } };
const who = o => ({ ...cleanKit(o), title: cleanTitle(o?.title) }); // 部屋の名簿に載せる装備と称号
const SILENT = 8; // 秒。これだけ音沙汰がなければ切れたとみなす

export class HostSession {
  constructor({ code, random = false, name, kit, face, difficulty = 'normal', stage, mode, onChange = () => {}, now = () => performance.now() / 1000 }) {
    Object.assign(this, { host: true, code, random, difficulty, stage: cleanStage(stage), mode: cleanMode(mode), played: 0, onChange, now, sim: null, acc: 0, events: [], next: 1 });
    this.members = [{ id: 0, name: cleanName(name), ...who(kit), team: 0, slot: -1 }]; this.faces = new Map(); this.setFace(face);
  }
  get you() { return 0; }
  size(t) { return this.members.filter(m => m.team === t).length; }
  accept(link) {
    const m = { id: this.next++, link, team: 0, slot: -1, seen: this.now(), ready: false };
    link.on.text = s => { m.seen = this.now(); const q = parse(s); if (q) this.onText(m, q); };
    link.on.bin = b => { m.seen = this.now(); const a = this.sim?.actors[m.slot]; if (!m.ready || !a?.inq) return; for (const i of readInputs(b)) if (i.s > (a.last || 0) && i.s < (a.last || 0) + 600) { a.last = i.s; a.inq.push(i); } };
    link.on.close = () => this.drop(m);
    m.wait = m.seen; (this.waiting ||= new Set()).add(m);
  }
  onText(m, q) {
    if (!m.ready) {
      if (q.t !== 'hello') return; const no = why => { m.link.send(JSON.stringify({ t: 'no', why })); this.waiting.delete(m); setTimeout(() => m.link.close(), 300); };
      if (q.v !== PROTO) return no('version'); if (this.members.length >= MAX_HUMANS) return no('full');
      Object.assign(m, { ready: true, name: cleanName(q.name), ...who(q), team: this.size(1) < this.size(0) ? 1 : 0 }); this.waiting.delete(m); this.members.push(m);
      if (this.sim && this.sim.phase !== 'end') this.seat(m); this.changed(); if (!this.random) for (const [id, d] of this.faces) m.link.send(JSON.stringify({ t: 'face', id, d })); return;
    }
    if (q.t === 'kit') { Object.assign(m, who(q)); const a = this.sim?.actors[m.slot]; if (a) a.next = cleanKit(q); this.changed(); }
    else if (q.t === 'face') { if ((m.faceN = (m.faceN || 0) + 1) <= 60) this.putFace(m.id, q.d); } else if (q.t === 'team') this.swap(m.id); else if (q.t === 'ping') m.link.send(JSON.stringify({ t: 'pong', at: q.at })); else if (q.t === 'bye') this.drop(m);
  }
  setKit(kit) { Object.assign(this.members[0], who(kit)); this.changed(); }
  // 顔の画像は合言葉の部屋だけで配る。ランダムマッチは知らない人どうしなので扱わない
  setFace(d) { this.putFace(0, d); }
  putFace(id, v) { const d = cleanFace(v); if (this.random || d === (this.faces.get(id) || '')) return; if (d) this.faces.set(id, d); else this.faces.delete(id); for (const m of this.members) if (m.link && m.id !== id) m.link.send(JSON.stringify({ t: 'face', id, d })); this.onChange(); }
  swap(id) { const m = this.members.find(q => q.id === id); if (!m || this.playing || this.size(1 - m.team) >= MATCH.perTeam) return; m.team = 1 - m.team; this.changed(); }
  setDifficulty(d) { if (DIFFICULTY[d]) this.difficulty = d; this.changed(); }
  setStage(s) { if (!this.playing) { this.stage = cleanStage(s); this.changed(); } }
  setMode(m) { if (!this.playing) { this.mode = cleanMode(m); this.changed(); } }
  get playing() { return !!this.sim && this.sim.phase !== 'end'; }
  info() { return { code: this.random ? '' : this.code, random: this.random, stage: this.stage, mode: this.mode, difficulty: this.difficulty, playing: this.playing, members: this.members.map(m => ({ id: m.id, name: m.name, team: m.team, slot: m.slot, cls: m.cls, weapon: m.weapon, title: m.title })) }; }
  changed() { const i = this.info(); for (const m of this.members) m.link?.send(JSON.stringify({ t: 'lobby', you: m.id, ...i })); this.onChange(); }

  balance() { // ランダムマッチでは、始める前に人数の差を1人以内にそろえる
    for (let t = this.size(0) > this.size(1) ? 0 : 1; this.size(t) - this.size(1 - t) > 1;) this.members.filter(m => m.team === t).at(-1).team = 1 - t;
  }
  start(emit) {
    if (this.random) { this.balance(); if (this.played) this.stage = nextStage(this.stage); this.mode = Math.floor(this.played++ / 2) % 2 ? 'zone' : 'team'; } // ランダムマッチは1試合ごとにステージ、2試合ごとにルールが変わる
    const roster = Array(MATCH.perTeam * 2).fill(null); for (const m of this.members) { m.slot = roster.findIndex((r, i) => !r && (i < MATCH.perTeam ? 0 : 1) === m.team); roster[m.slot] = { name: m.name, cls: m.cls, weapon: m.weapon }; }
    this.events = []; this.acc = 0;
    let sim = null; const out = (k, e) => { if (!sim) return; if (this.sim === sim) { const q = packEvent(sim, k, e); if (q) this.events.push(q); } emit(k, e); };
    sim = this.sim = new Sim({ stage: this.stage, mode: this.mode, difficulty: this.difficulty, roster, emit: out }); sim.keepPast = true;
    for (const m of this.members) if (m.link) { Object.assign(sim.actors[m.slot], { inq: [], tb: 0, dry: 0, ack: 0, last: 0 }); this.tell(m); }
    this.changed(); return sim;
  }
  tell(m, late = false) { const s = this.sim; m.link.send(JSON.stringify({ t: 'start', stage: s.stage, mode: s.mode, late, id: m.slot, gen: s.actors[m.slot].gen || 0, actors: s.actors.map(a => ({ name: a.name, cls: a.cls, weapon: a.weapon, human: a.human })) })); }
  seat(m) { // 試合中の参加。CPUの席をもらう
    const s = this.sim, free = t => s.actors.find(a => a.team === t && !a.human), a = free(m.team) || free(1 - m.team); if (!a) return; m.team = a.team; m.slot = a.id; a.last = 0; s.takeSeat(a, m); this.flush(); this.tell(m, true);
  }
  drop(m) {
    this.waiting?.delete(m); if (!this.members.includes(m)) { m.link.close(); return; } this.members = this.members.filter(q => q !== m); this.faces.delete(m.id); m.link.close();
    const a = this.sim?.actors[m.slot]; if (a && this.playing && a.inq) this.sim.leaveSeat(a); m.slot = -1; this.changed();
  }
  flush() { if (!this.events.length) return; const s = JSON.stringify({ t: 'ev', e: this.events }); this.events = []; for (const m of this.members) if (m.link && m.slot >= 0) m.link.send(s); }
  frame(dt) { // 試合の計算を進めたあとに毎回呼ぶ
    const t = this.now(); for (const m of [...this.members]) if (m.link && t - m.seen > SILENT) this.drop(m); for (const m of [...(this.waiting || [])]) if (t - m.wait > SILENT) this.drop(m);
    if (!this.sim) return; this.acc += dt; if (this.sim.phase === 'end') this.flush(); if (this.acc < 1 / SEND_HZ - 1e-4) return; this.acc = Math.min(this.acc - 1 / SEND_HZ, 1 / SEND_HZ); this.flush();
    for (const m of this.members) if (m.link && m.slot >= 0) m.link.fast(packSnap(this.sim, this.sim.actors[m.slot]));
  }
  toLobby() { this.sim = null; this.events = []; for (const m of this.members) m.slot = -1; this.changed(); }
  close() { for (const m of this.members) if (m.link) { m.link.send(JSON.stringify({ t: 'bye' })); setTimeout(() => m.link.close(), 200); } this.members = this.members.slice(0, 1); this.sim = null; }
}

export class GuestSession {
  constructor({ link, name, kit, face, onChange = () => {}, onStart = () => {}, onClosed = () => {}, now = () => performance.now() / 1000 }) {
    Object.assign(this, { host: false, link, onChange, onStart, onClosed, now, lobby: null, sim: null, seen: now(), pingT: 0, rtt: null, done: false, faces: new Map(), face: cleanFace(face), faceSent: '' });
    link.on.text = s => { this.seen = now(); const q = parse(s); if (q) this.onText(q); }; link.on.bin = b => { this.seen = now(); this.sim?.onSnap(b); }; link.on.close = () => this.end('lost');
    link.send(JSON.stringify({ t: 'hello', v: PROTO, name: cleanName(name), ...who(kit) }));
  }
  get you() { return this.lobby?.you; } get playing() { return !!this.lobby?.playing; }
  get random() { return !!this.lobby?.random; }
  info() { return this.lobby; }
  onText(q) {
    if (q.t === 'lobby' && Array.isArray(q.members)) { q.members = q.members.slice(0, MAX_HUMANS).map(m => ({ id: m.id, name: cleanName(m.name), team: m.team ? 1 : 0, slot: Number.isInteger(m.slot) ? m.slot : -1, ...who(m) })); q.random = !!q.random; q.stage = cleanStage(q.stage); q.mode = cleanMode(q.mode); this.lobby = q; for (const id of this.faces.keys()) if (!q.members.some(m => m.id === id)) this.faces.delete(id); this.sendFace(); this.onChange(); }
    else if (q.t === 'face') { if (!this.lobby || this.random || !this.lobby.members.some(m => m.id === q.id)) return; const d = cleanFace(q.d); if (d) this.faces.set(q.id, d); else this.faces.delete(q.id); this.onChange(); }
    else if (q.t === 'no') this.end(q.why === 'full' ? 'full' : 'version'); else if (q.t === 'bye') this.end('closed');
    else if (q.t === 'pong' && Number.isFinite(q.at)) { const r = this.now() - q.at; this.rtt = this.rtt === null ? r : this.rtt * 0.7 + r * 0.3; }
    else if (q.t === 'ev' && Array.isArray(q.e)) this.sim?.onEvents(q.e);
    else if (q.t === 'start' && Array.isArray(q.actors) && q.actors.length === MATCH.perTeam * 2 && Number.isInteger(q.id) && q.id >= 0 && q.id < q.actors.length) {
      const actors = q.actors.map(a => ({ name: cleanName(a?.name), ...cleanKit(a), human: !!a?.human }));
      this.onStart(emit => this.sim = new RemoteSim({ stage: cleanStage(q.stage), mode: cleanMode(q.mode), id: q.id, gen: q.gen | 0, actors, emit, now: this.now, send: b => this.link.fast(b) }), !!q.late);
    }
  }
  setKit(kit) { this.link.send(JSON.stringify({ t: 'kit', ...who(kit) })); } swap() { this.link.send(JSON.stringify({ t: 'team' })); }
  setFace(d) { this.face = cleanFace(d); this.sendFace(); }
  sendFace() { if (!this.lobby || this.random || this.face === this.faceSent) return; this.faceSent = this.face; this.link.send(JSON.stringify({ t: 'face', d: this.face })); }
  frame() { const t = this.now(); if (this.done) return; if (t - this.pingT > 1) { this.pingT = t; this.link.send(JSON.stringify({ t: 'ping', at: t })); } if (t - this.seen > SILENT) this.end('lost'); }
  toLobby() { this.sim = null; }
  end(why) { if (this.done) return; this.done = true; this.sim = null; this.link.close(); this.onClosed(why); }
  close() { if (this.done) return; this.link.send(JSON.stringify({ t: 'bye' })); this.done = true; this.sim = null; setTimeout(() => this.link.close(), 200); }
}
