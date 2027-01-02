// 通信の試験。遅れ・ばらつき・欠けのある回線を時計ごと再現する
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim.js';
import { HostSession, GuestSession } from '../src/session.js';
import { packInputs, readInputs, packSnap, readSnap, quantInput, cleanName, cleanKit, packEvent } from '../src/protocol.js';
import { WEAPONS, MECH } from '../src/config.js';

const T = 1 / 60;
function world({ guests = 1, lag = 0.05, jitter = 0.015, loss = 0.03, seed = 7 } = {}) {
  let clock = 100, r = seed, order = 0; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, pipe = [], now = () => clock;
  const pair = () => {
    const A = { on: {} }, B = { on: {} }; let open = true;
    const wire = (me, to) => { let last = 0; me.send = s => { if (!open) return; last = Math.max(last, clock + lag + rnd() * jitter); pipe.push({ t: last, n: order++, f: () => to.on.text?.(s) }); }; me.fast = b => { if (open && rnd() >= loss) pipe.push({ t: clock + lag + rnd() * jitter, n: order++, f: () => to.on.bin?.(b) }); }; me.close = () => { if (!open) return; open = false; pipe.push({ t: clock + lag, n: order++, f: () => to.on.close?.() }); }; };
    wire(A, B); wire(B, A); return [A, B];
  };
  const host = new HostSession({ code: 'TEST2', name: 'ホスト', kit: {}, now }), G = [], ev = [];
  const join = (name = 'ゲスト', kit = { cls: 'esper', weapon: 'rifle' }) => { const [A, B] = pair(); host.accept(A); const g = { ev: [], closed: null, err: [] }; g.s = new GuestSession({ link: B, name, kit, now, onClosed: w => { g.closed = w; }, onStart: (mk, late) => { g.late = late; g.sim = mk((k, e) => g.ev.push([k, e])); } }); g.link = B; G.push(g); return g; };
  const run = (sec, f) => { for (let i = 0; i < sec * 60; i++) { clock += T; pipe.sort((a, b) => a.t - b.t || a.n - b.n); while (pipe.length && pipe[0].t <= clock) pipe.shift().f(); f?.(i); host.sim?.step(T); host.frame(T); for (const g of G) if (!g.s.done) { g.sim?.step(T); g.s.frame(); if (g.sim) g.err.push(g.sim.predicted); } } };
  for (let i = 0; i < guests; i++) join('ゲスト' + (i + 1)); run(0.5);
  return { host, G, join, run, ev, start() { const s = host.start((k, e) => ev.push([k, e])); run(0.3); return s; } };
}
const still = s => { for (const a of s.actors) a.brain = null; return s; };

test('入力と状態の詰め替えで値が変わらない', () => {
  const s = new Sim({ seed: 3 }), a = s.actors[0]; Object.assign(a.cmd, { f: 0.5, r: -1, fire: true, skill: true }); a.yaw = 1.234; a.pitch = -0.4;
  const i = quantInput(a, 77, 12.5, 3), [o] = readInputs(packInputs([i])); assert.deepEqual(o, i);
  a.sk = { k: 'beam', phase: 'fire', t: 0.5, tick: 0 }; a.ack = 9; const q = readSnap(packSnap(s, a)); assert.equal(q.actors.length, 6); assert.equal(q.own.ack, 9); assert.equal(q.own.st.sk.k, 'beam'); assert.ok(Math.abs(q.actors[3].x - s.actors[3].x) < 0.01); assert.ok(packSnap(s, a).byteLength < 560);
});
test('壊れた通信や不正な値を受け付けない', () => {
  for (const b of [new ArrayBuffer(0), new ArrayBuffer(3), new Uint8Array([1, 200, 0]).buffer, 'x', null]) { assert.deepEqual(readInputs(b), []); assert.equal(readSnap(b), null); }
  const bad = packInputs([quantInput(new Sim({ seed: 1 }).actors[0], 1, 0, 0)]); new DataView(bad).setFloat32(11, NaN); assert.deepEqual(readInputs(bad), []);
  assert.equal(cleanName('  \u202e長い長い長い長い長い長い長い名前'), '長い長い長い長い長い長い'); assert.equal(cleanName({}), 'PLAYER'); assert.deepEqual(cleanKit({ cls: '__proto__', weapon: 'constructor' }), { cls: 'esper', weapon: 'rifle' });
  const w = world(); for (const m of ['{', '[]', '{"t":1}', '{"t":"kit","cls":{}}', '{"t":"start"}', '{"t":"lobby","members":[],"stage":"__proto__"}']) { w.G[0].link.send(m); w.host.members[1].link.send(m); } w.run(0.3); assert.equal(w.host.members.length, 2);
});
test('部屋: 定員、名前、チームの移動', () => {
  const w = world({ guests: 5 }); assert.equal(w.host.members.length, 6); assert.deepEqual([w.host.size(0), w.host.size(1)], [3, 3]);
  const over = w.join('7人目'); w.run(0.5); assert.equal(over.closed, 'full'); w.G[0].s.close(); w.run(0.5); assert.equal(w.host.members.length, 5);
  const m = w.host.members[1], t = m.team; w.host.swap(m.id); assert.ok(w.host.size(0) <= 3 && w.host.size(1) <= 3); assert.ok(m.team === t || w.host.size(t) < 3); assert.equal(w.G[1].s.lobby.members.length, 5 + 0 * t);
});
test('予測: 遅れのある回線でも、自分の動きはホストの計算と一致する', () => {
  for (const [lag, loss] of [[0.03, 0], [0.08, 0.05], [0.15, 0.1]]) {
    const w = world({ lag, loss, jitter: 0.02 }), s = still(w.start()), g = w.G[0]; w.run(3.5); g.err.length = 0; const me = g.sim.me, ha = s.actors[me.id], x0 = me.x, z0 = me.z; let far = 0;
    w.run(8, i => { const c = me.cmd; c.f = Math.sin(i / 50) > -0.3 ? 1 : -1; c.r = Math.sin(i / 31); c.sprint = i % 200 < 100; c.jump = i % 90 === 0; c.slide = i % 170 === 20; me.yaw += Math.sin(i / 40) * 0.03; far = Math.max(far, Math.hypot(me.x - x0, me.z - z0)); });
    const big = g.err.filter(e => e > 0.02).length / g.err.length; assert.ok(far > 4, '動いていない'); assert.ok(big < (loss > 0.06 ? 0.08 : 0.02), `ずれ ${big} lag ${lag}`);
    me.cmd = { ...me.cmd, f: 0, r: 0, jump: false, slide: false }; w.run(1); assert.ok(Math.hypot(me.x - ha.x, me.y - ha.y, me.z - ha.z) < 0.02, '止まった位置が違う');
  }
});
test('遅れていても、見えている相手を狙えば当たる', () => {
  for (const lag of [0.02, 0.07, 0.13]) {
    const w = world({ lag, loss: 0.02 }), s = still(w.start()), g = w.G[0]; w.run(3.5); const me = g.sim.me, ha = s.actors[me.id], foe = s.actors.find(a => a.team !== ha.team && a.id !== w.host.members[0].slot) || s.actors[0]; for (const a of s.actors) if (a !== ha && a !== foe) Object.assign(a, { x: 20, z: 36 });
    Object.assign(ha, { x: 8, y: 0, z: 34, vx: 0, vz: 0, cls: 'support' }); Object.assign(foe, { x: 8, y: 0, z: 22 }); let t = 0; w.run(1); ha.shots = ha.hits = 0;
    w.run(4, i => { foe.hp = 100; foe.protect = 0; ha.ammo = 30; ha.charge = 0; foe.cmd.r = 0; foe.x = 9 + Math.sin(t += T * 2.2) * 2.6; foe.z = 22; foe.y = 0; const e = g.sim.actors[foe.id]; me.cmd.ads = true; me.cmd.fire = i > 20 && i % 8 < 4; me.yaw = Math.atan2(-(e.x - me.x), -(e.z - me.z)); me.pitch = Math.atan2(e.y + 1 - (me.y + me.eyeH), Math.hypot(e.x - me.x, e.z - me.z)); });
    assert.ok(ha.shots > 15, 'shots ' + ha.shots); assert.ok(ha.hits / ha.shots > 0.85, `命中 ${ha.hits}/${ha.shots} lag ${lag}`); assert.ok(g.ev.filter(e => e[0] === 'hit').length >= ha.hits - 2);
  }
});
test('倒される、復帰する、装備が変わる、の流れが参加者に伝わる', () => {
  const w = world(), s = still(w.start()), g = w.G[0]; w.run(4); const ha = s.actors[g.sim.id], foe = s.actors.find(a => a.team !== ha.team); g.s.setKit({ cls: 'tank', weapon: 'scatter' }); w.run(0.3); ha.protect = 0; s.damage(ha, foe, 999); w.run(0.4); assert.equal(g.sim.me.alive, false); assert.ok(g.ev.some(e => e[0] === 'kill' && e[1].e === g.sim.me));
  w.run(3.3); const me = g.sim.me; assert.ok(me.alive); assert.deepEqual([me.cls, me.weapon, me.maxHp, me.ammo], ['tank', 'scatter', 130, 6]); assert.ok(Math.hypot(me.x - ha.x, me.z - ha.z) < 0.05);
  const x = ha.x, z = ha.z; me.cmd.f = 1; w.run(0.4); assert.ok(Math.hypot(ha.x - x, ha.z - z) > 1.2, '復帰後に動ける ' + JSON.stringify([ha.x - x, ha.z - z, ha.vx, ha.vz, ha.spawnHold, g.sim.gen, ha.inq.length]));
});
test('スキル4つがホストで発動し、参加者に見える', () => {
  for (const [cls, k] of [['tank', 'boom'], ['esper', 'beam'], ['assassin', 'uncloak'], ['support', 'dome']]) {
    const w = world(), s = still(w.start()), g = w.G[0]; w.run(4); const ha = s.actors[g.sim.id], me = g.sim.me; ha.cls = me.cls = cls; ha.charge = 100; w.run(0.2); assert.ok(g.ev.some(e => e[0] === 'skillReady'), 'たまった知らせ'); me.cmd.skill = true; w.run(0.05); me.cmd.skill = false; w.run(5.2);
    assert.ok(g.ev.some(e => e[0] === 'skill' && e[1].k === cls), cls); assert.ok(g.ev.some(e => e[0] === k), cls + ' ' + k); w.run(0.5); assert.ok(Math.hypot(me.x - ha.x, me.y - ha.y, me.z - ha.z) < 0.05, cls + ' の位置');
  }
});
test('途中参加はCPUと交代し、抜けるとCPUが引き継ぐ', () => {
  const w = world(), s = w.start(); w.run(5); const late = w.join('あとから', { cls: 'tank', weapon: 'smg' }); w.run(1); const m = w.host.members.at(-1), a = s.actors[m.slot]; assert.ok(late.sim && a.human && !a.brain); assert.equal(a.name, 'あとから'); assert.equal(late.sim.me.id, a.id); assert.ok(w.G[0].sim.actors[a.id].name === 'あとから');
  late.sim.me.cmd.f = 1; w.run(0.5); assert.ok(Math.hypot(a.vx, a.vz) > 2); late.s.close(); w.run(0.6); assert.ok(a.brain && !a.human); w.run(3); assert.equal(s.phase, 'live');
});
test('ホストが抜けた、回線が黙った、を見分けて終わる', () => {
  let w = world(); w.start(); w.host.close(); w.run(0.5); assert.equal(w.G[0].closed, 'closed');
  w = world(); w.start(); w.G[0].link.send = w.G[0].link.fast = () => {}; w.run(9); assert.equal(w.host.members.length, 1); assert.equal(w.G[0].closed, 'lost');
});
test('時間を早送りしようとしても、実時間より速く動けない', () => {
  const w = world({ lag: 0.01, jitter: 0, loss: 0 }), s = still(w.start()), g = w.G[0]; w.run(4); const a = s.actors[g.sim.id]; let d = 0, px = a.x, pz = a.z;
  w.run(2, () => { g.sim.me.cmd.f = 1; g.sim.step(T * 2); d += Math.hypot(a.x - px, a.z - pz); px = a.x; pz = a.z; }); assert.ok(d < 7.2 * 2 * 1.15, '距離 ' + d);
});
test('ランダムマッチ: 途中参加の知らせと、次の試合でのチーム分け', () => {
  const w = world({ guests: 0 }); w.host.random = true; w.start(); const late = [w.join('A'), w.join('B'), w.join('C')]; w.run(1); for (const g of late) assert.ok(g.sim && g.late); assert.equal(late[0].s.random, true); assert.equal(late[0].s.lobby.code, '');
  w.run(3); for (const m of w.host.members) m.team = 0; w.host.sim.time = 0; w.run(0.5); assert.ok(late.every(g => g.sim.phase === 'end')); const old = late[0].sim; w.host.start(() => {}); w.run(0.5); assert.deepEqual([w.host.size(0), w.host.size(1)], [2, 2]); assert.equal(w.host.sim.stage, 'sea'); assert.ok(late.every(g => g.sim.stage === 'sea' && g.sim.map.bounds.x === 28)); assert.ok(late[0].sim !== old && !late[0].late);
});
test('人とCPUが混ざった試合が最後まで進み、全員の得点が一致する', () => {
  const w = world({ guests: 3, lag: 0.06, loss: 0.04 }), s = w.start(); let n = 0; for (const g of w.G) g.sim.me.cmd.f = 1;
  w.run(310, () => { if (s.phase !== 'end' && ++n % 30 === 0) for (const g of w.G) { const me = g.sim.me; me.yaw += Math.sin(n) * 0.8; me.cmd.fire = n % 60 === 0; me.cmd.skill = n % 90 === 0; } });
  assert.equal(s.phase, 'end'); for (const g of w.G) { assert.equal(g.sim.phase, 'end'); assert.deepEqual(g.sim.score, s.score); const a = g.err.filter(e => e > 0.3).length / g.err.length; assert.ok(a < 0.03, '大きな修正 ' + a); } 
});
test('メック: 参加者の手元の動きと発射がホストと一致し、乗り降りが全員に見える', () => {
  for (const [lag, loss] of [[0.03, 0], [0.1, 0.05]]) {
    const w = world({ guests: 2, lag, loss }), s = still(w.start()), g = w.G[0], o = w.G[1]; w.run(3.6); const me = g.sim.me, ha = s.actors[me.id], foe = s.actors.find(a => a.team !== ha.team && a.id !== o.sim.id && a.id !== 0) || s.actors[0];
    for (const a of s.actors) if (a !== ha && a !== foe) Object.assign(a, { x: -18 + a.id, y: 0, z: -34 }); Object.assign(ha, { x: 8, y: 0, z: 34 }); s.core.on = true; s.core.t = 0; w.run(0.4); assert.equal(g.sim.core.on, true); s.board(ha); w.run(0.4);
    assert.ok(me.mech > 0 && me.armor === MECH.armor); assert.equal(g.sim.core.rider, me.id); assert.ok(o.sim.actors[me.id].mech > 0); assert.ok(g.ev.some(e => e[0] === 'board') && o.ev.some(e => e[0] === 'board')); w.run(MECH.boot); g.err.length = 0; let far = 0;
    w.run(5, i => { const c = me.cmd; c.f = Math.sin(i / 50) > -0.2 ? 1 : -1; c.r = Math.sin(i / 31); c.sprint = i % 200 < 100; c.jump = i % 90 === 0; me.yaw += Math.sin(i / 40) * 0.03; far = Math.max(far, Math.hypot(me.x - 8, me.z - 34)); }); assert.ok(far > 4); const bad = g.err.filter(e => e > 0.02).length / g.err.length; assert.ok(bad < (loss ? 0.08 : 0.02), 'ずれ ' + bad);
    Object.assign(me.cmd, { f: 0, r: 0, jump: false, sprint: false }); w.run(1); assert.ok(Math.hypot(me.x - ha.x, me.y - ha.y, me.z - ha.z) < 0.02);
    // 撃つ: 手元で1回だけ鳴り、当たりはホストが決める
    Object.assign(ha, { x: 8, y: 0, z: 34, vx: 0, vz: 0 }); Object.assign(foe, { x: 8, y: 0, z: 26, hp: 100, protect: 0 }); w.run(0.6); g.ev.length = o.ev.length = 0; me.yaw = 0; me.pitch = Math.atan2(1 - MECH.eye, 8); me.cmd.fire = true; w.run(0.2); me.cmd.fire = false; w.run(0.7); assert.equal(foe.hp, 100 - MECH.gun.dmg); assert.equal(g.ev.filter(e => e[0] === 'shell').length, 1); const sh = o.ev.filter(e => e[0] === 'shell'); assert.equal(sh.length, 1); assert.ok(Math.hypot(sh[0][1].to.x - foe.x, sh[0][1].to.z - foe.z) < 1);
    me.cmd.reload = true; w.run(MECH.eject + 0.6); assert.ok(!(ha.mech > 0) && !(me.mech > 0) && !(o.sim.actors[me.id].mech > 0)); assert.equal(g.ev.filter(e => e[0] === 'mechEnd').length, 1); me.cmd.reload = false; w.run(1); assert.ok(Math.hypot(me.x - ha.x, me.y - ha.y, me.z - ha.z) < 0.02);
  }
});
test('メックに乗った人が抜けても、メックが残らない', () => { const w = world(), s = w.start(); w.run(4); const g = w.G[0], a = s.actors[g.sim.id]; s.board(a); w.run(0.3); g.s.close(); w.run(0.6); assert.equal(s.core.rider, -1); assert.ok(!(a.mech > 0)); assert.ok(a.brain); });
test('グレネード: 遅れのある回線でも、投げるのは1個だけで、手元とホストで同じ所に落ち、全員に見える', () => {
  for (const [lag, loss] of [[0.03, 0], [0.09, 0.05], [0.14, 0.1]]) {
    const w = world({ guests: 2, lag, loss, jitter: 0.02 }), s = still(w.start()), g = w.G[0], o = w.G[1]; w.run(3.5); const me = g.sim.me, ha = s.actors[me.id]; for (const a of s.actors) if (a !== ha && a.team !== ha.team) a.protect = 0; let mine = [], host = [], seen = [], far = 0, end = null;
    w.run(4.5, i => {
      const c = me.cmd; c.f = 1; c.nade = i > 30 && i < 60; me.pitch = 0.3; const q = g.sim.nades[0], h = s.nades.find(n => n.a === ha), v = o.sim.nades.find(n => n.a.id === me.id); far = Math.max(far, g.sim.nades.length);
      if (q) mine.push([q.x, q.y, q.z]); if (h) { host.push([h.x, h.y, h.z]); end = h; } if (v) seen.push([v.x, v.y, v.z]);
    });
    const d = (a, b) => Math.hypot(...a.at(-1).map((v, k) => v - b.at(-1)[k])); assert.equal(far, 1, `手元の数 ${far}`); assert.ok(end && mine.length && seen.length, '見えていない'); assert.ok(d(mine, host) < 0.6, `手元とのずれ ${d(mine, host)} lag ${lag}`); assert.ok(d(seen, host) < 0.6, `ほかの人とのずれ ${d(seen, host)}`);
    assert.ok(mine.length / 60 < 1.4 + lag * 2 + 0.25, `残りすぎ ${mine.length}`); assert.equal(g.sim.nades.length + o.sim.nades.length + s.nades.length, 0); assert.ok(Math.abs(me.nadeCd - ha.nadeCd) < 0.5, `補充 ${me.nadeCd} ${ha.nadeCd}`);
  }
});
