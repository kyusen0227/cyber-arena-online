import test from 'node:test';
import assert from 'node:assert/strict';
import { empty, cleanRec, TITLES, cleanTitle, progress, award, tally, count, addMatch, addRange, countRoam, skills } from '../src/records.js';
const me = (o = {}) => ({ cls: 'esper', weapon: 'rifle', kills: 6, deaths: 2, shots: 100, hits: 40, heads: 3, cap: 12.8, best: 3, ...o }), info = (o = {}) => ({ win: true, mode: 'team', stage: 'station', online: false, time: 180.4, ...o });
test('1試合ぶんを足すと、合計と最高と称号が更新される', () => {
  const r = empty(), t = tally(), a = me(); count(t, 'kill', { a, kind: 'rifle' }, a); count(t, 'kill', { a, kind: 'beam' }, a); count(t, 'kill', { a: {}, kind: 'rifle' }, a); count(t, 'board', { a }, a); count(t, 'mechEnd', { why: 'break', by: a }, a); count(t, 'mechEnd', { why: 'time', by: a }, a);
  const fresh = addMatch(r, a, info(), t); assert.deepEqual(fresh, ['rookie', 'winner']); assert.deepEqual([r.matches, r.wins, r.kills, r.cap, r.weapon.rifle, r.skillKills, r.rides, r.breaks, r.cls.esper, r.stage.station], [1, 1, 6, 12, 1, 1, 1, 1, 1, 1]); assert.deepEqual(addMatch(r, me({ kills: 12, best: 5 }), info(), tally()), ['streak', 'ace']);
});
test('連勝は負けると途切れるが、最高は残る', () => { const r = empty(); for (const win of [true, true, false, true]) addMatch(r, me(), info({ win }), tally()); assert.deepEqual([r.run, r.streakWins], [1, 2]); for (let i = 0; i < 2; i++) addMatch(r, me(), info(), tally()); assert.ok(r.got.rush); });
test('射撃練習は自己ベストだけを残す', () => { const r = empty(); assert.deepEqual(addRange(r, 'smg-hard', 1500), { old: 0, up: true, fresh: [] }); assert.equal(addRange(r, 'smg-hard', 900).up, false); assert.equal(r.range['smg-hard'], 1500); assert.deepEqual(addRange(r, 'rifle-easy', 4000).fresh, ['range']); });
test('保存した記録は同じ形で戻り、壊れた値や知らない名前は捨てる', () => {
  const r = empty(); addMatch(r, me(), info(), tally()); addRange(r, 'smg-hard', 1500); r.title = 'winner'; assert.deepEqual(cleanRec(JSON.parse(JSON.stringify(r))), { ...r, stage: { station: 1, sea: 0, shrine: 0 } });
  for (const bad of [null, 5, 'x', [], { kills: -4, wins: 'a', best: NaN, weapon: 3, range: { 'x-y': 9, 'rifle-hard': 1e99 }, got: { nope: 1 }, title: 'constructor' }]) { const q = cleanRec(bad); assert.equal(q.kills, 0); assert.equal(q.title, ''); assert.deepEqual(q.got, {}); assert.ok(!('x-y' in q.range)); } assert.equal(cleanRec({ title: 'ace' }).title, '', '取っていない称号は付けられない');
});
test('どの称号も、条件と進み具合がそろっている', () => { const r = empty(), names = new Set(); for (const k in TITLES) { const T = TITLES[k]; assert.ok(T.label.length <= 6 && T.how && T.n > 0, k); assert.equal(progress(r, k), 0); names.add(T.label); } assert.equal(names.size, Object.keys(TITLES).length); assert.deepEqual(award(r), []); assert.equal(cleanTitle('__proto__'), ''); assert.equal(cleanTitle('ace'), 'ace'); });
test('オープンワールドの出来事を数え、称号を取れる。試合の勝率や命中率には混ぜない', () => {
  const r = empty(), a = me(), go = (k, e) => countRoam(r, k, e, a); for (const id of ['town', 'town', '__proto__', 'nope']) go('area', { id }); assert.deepEqual(r.roam.seen, ['town']);
  for (const id of ['bridge', 'wind', 'port', 'power']) assert.deepEqual(go('take', { S: { id } }), []); assert.deepEqual(go('take', { S: { id: 'shrine' } }), ['freer']); assert.deepEqual(go('take', { S: { id: 'fort' } }), ['fort']);
  for (const [k, e] of [['kill', { a }], ['kill', { a: {} }], ['quest', { st: 'new' }], ['quest', { st: 'done' }], ['event', { st: 'gone' }], ['event', { st: 'done' }], ['rank', { n: 4 }], ['rank', { n: 2 }], ['time', { s: 60.7 }]]) go(k, e);
  assert.deepEqual(r.roam, { time: 60, kills: 1, took: 6, wins: 1, chests: 0, quests: 1, events: 1, rank: 4, seen: ['town'] }); assert.deepEqual([r.matches, r.wins, r.kills, r.shots], [0, 0, 0, 0]); assert.deepEqual(cleanRec(JSON.parse(JSON.stringify(r))).roam, r.roam);
  const t = tally(); t.rides = 3; t.skillKills = 2; skills(r, t); skills(r, t); assert.deepEqual([r.rides, r.skillKills, t.rides], [3, 2, 0], '二重には足さない');
});
test('付けた称号は部屋の名簿に載り、知らない称号は消える', async () => {
  const { HostSession } = await import('../src/session.js'); const h = new HostSession({ code: 'A', name: 'a', kit: { cls: 'tank', weapon: 'smg', title: 'ace' } }); assert.equal(h.info().members[0].title, 'ace'); const sent = [], link = { on: {}, send: s => sent.push(JSON.parse(s)), fast() {}, close() {} }, { PROTO } = await import('../src/protocol.js'); h.accept(link);
  link.on.text(JSON.stringify({ t: 'hello', v: PROTO, name: 'b', title: '<b>x' })); assert.equal(h.info().members[1].title, ''); link.on.text(JSON.stringify({ t: 'kit', cls: 'tank', weapon: 'smg', title: 'storm' })); assert.equal(sent.at(-1).members[1].title, 'storm'); h.close();
});
test('削った相手を味方が倒すとアシスト。古い傷、浅い傷、復帰したあと、自分で倒したときは数えない', () => {
  const m = { team: 0 }, mate = { team: 0 }, foe = { team: 1, mech: 0 }, t = tally(), hit = (v, now, e = foe) => count(t, 'hit', { a: m, e, v }, m, now), die = (a, now) => count(t, 'kill', { a, e: foe }, m, now);
  hit(20, 100); hit(20, 98); assert.equal(die(mate, 96), true); assert.equal(t.assists, 1); assert.equal(die(mate, 95), false);
  hit(40, 90); assert.equal(die(mate, 80), false); hit(10, 70); assert.equal(die(mate, 69), false); hit(40, 60); count(t, 'spawn', { a: foe }, m, 59); assert.equal(die(mate, 58), false); hit(40, 50); assert.equal(die(m, 49), false); hit(40, 40, { ...foe, mech: 9 }); assert.equal(t.assists, 1);
  const r = empty(); addMatch(r, me(), info(), t); assert.equal(r.assists, 1);
});
