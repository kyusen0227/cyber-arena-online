// 曲の譜面。高さはMIDI番号(60=まんなかのド)、時間は16分音符。画面にも音の部品にも触らない
const c = (b, ...v) => ({ b, v });
// 和音: b=ベースの音、v=上に重ねる音。隣の和音へ指が近い形にそろえる
export const CHORD = {
  Em: c(28, 59, 64, 67, 71), C: c(36, 60, 64, 67, 71), D: c(38, 57, 62, 66, 69), G: c(31, 59, 62, 67, 71), Am: c(33, 57, 60, 64, 67), B: c(35, 59, 63, 66, 71), Bm: c(35, 59, 62, 66, 69), E: c(28, 59, 64, 68, 71),
  F: c(29, 57, 60, 64, 69), Ga: c(31, 59, 62, 67, 69), Em7: c(28, 59, 62, 64, 67), Am7: c(33, 57, 60, 64, 67), Ca: c(36, 60, 64, 67, 74), Dm: c(38, 57, 60, 62, 65),
  Fa: c(29, 57, 60, 65, 69), E4: c(28, 59, 64, 69, 71), A5: c(33, 57, 64, 69, 76),
};
const V = { X: 1, x: 0.72, o: 0.38 }, hits = s => [...s].flatMap((q, i) => V[q] ? [[i, V[q]]] : []);
// メロディは [開始, 高さ, 長さ] を小節ごとに
const HOOK = [
  [[0, 76, 3], [3, 74, 3], [6, 71, 2], [8, 67, 4], [12, 71, 4]], [[0, 69, 3], [3, 71, 3], [6, 74, 2], [8, 78, 8]],
  [[0, 79, 3], [3, 78, 3], [6, 76, 2], [8, 71, 8]], [[0, 74, 3], [3, 76, 3], [6, 79, 2], [8, 78, 4], [12, 74, 4]],
  [[0, 76, 3], [3, 74, 3], [6, 71, 2], [8, 67, 2], [10, 71, 2], [12, 76, 4]], [[0, 78, 3], [3, 76, 3], [6, 74, 2], [8, 81, 8]],
  [[0, 83, 6], [6, 81, 2], [8, 79, 4], [12, 78, 4]], [[0, 76, 10], [12, 71, 2], [14, 74, 2]],
];
const SAIL = [
  [[0, 81, 6], [6, 79, 2], [8, 76, 4], [12, 72, 4]], [[0, 74, 6], [6, 76, 2], [8, 79, 8]], [[0, 79, 4], [4, 76, 4], [8, 74, 2], [10, 71, 6]], [[0, 72, 4], [4, 74, 4], [8, 76, 8]],
  [[0, 81, 6], [6, 79, 2], [8, 76, 4], [12, 79, 4]], [[0, 83, 6], [6, 81, 2], [8, 79, 8]], [[0, 76, 4], [4, 79, 4], [8, 83, 8]], [[0, 81, 12]],
];
// 神社の曲。ラシドミファを主に使う、和風の節回し
const MATSURI = [
  [[0, 77, 3], [3, 76, 3], [6, 72, 2], [8, 76, 4], [12, 77, 2], [14, 81, 2]], [[0, 83, 6], [6, 81, 2], [8, 79, 4], [12, 76, 4]], [[0, 76, 3], [3, 79, 3], [6, 76, 2], [8, 71, 8]], [[0, 72, 3], [3, 71, 3], [6, 69, 2], [8, 76, 8]],
  [[0, 77, 3], [3, 76, 3], [6, 77, 2], [8, 81, 4], [12, 84, 4]], [[0, 83, 4], [4, 81, 2], [6, 79, 2], [8, 83, 6], [14, 84, 2]], [[0, 88, 6], [6, 84, 2], [8, 83, 4], [12, 81, 4]], [[0, 81, 10], [12, 76, 2], [14, 77, 2]],
];
const YUGURE = [
  [[0, 76, 8], [8, 77, 2], [10, 76, 2], [12, 72, 4]], [[0, 71, 10]], [[0, 69, 4], [4, 71, 4], [8, 72, 6], [14, 76, 2]], [[0, 76, 14]],
  [[0, 81, 8], [8, 77, 4], [12, 76, 4]], [[0, 72, 12]], [[0, 76, 4], [4, 81, 4], [8, 83, 8]], [[0, 83, 8], [8, 81, 2], [10, 83, 2], [12, 88, 4]],
];
const SHAMI = [ // 三味線。[開始, 高さ, 長さ]
  [[0, 57, 2], [2, 57, 1], [3, 57, 1], [4, 64, 2], [6, 65, 1], [7, 64, 1], [8, 60, 2], [10, 59, 2], [12, 57, 2], [14, 59, 1], [15, 60, 1]], [[0, 64, 2], [2, 64, 1], [3, 65, 1], [4, 64, 2], [6, 60, 2], [8, 59, 2], [10, 60, 1], [11, 59, 1], [12, 57, 4]],
  [[0, 65, 2], [2, 65, 1], [3, 65, 1], [4, 69, 2], [6, 69, 1], [7, 65, 1], [8, 64, 2], [10, 65, 2], [12, 60, 4]], [[0, 64, 2], [2, 64, 1], [3, 64, 1], [4, 71, 2], [6, 69, 2], [8, 64, 2], [10, 59, 2], [12, 64, 1], [13, 65, 1], [14, 64, 1], [15, 59, 1]],
];
// 広い世界の曲。歩き出すときの節と、遠くから呼ぶような短い節
const WANDER = [
  [[0, 79, 6], [6, 76, 2], [8, 74, 4], [12, 76, 4]], [[0, 78, 6], [6, 76, 2], [8, 74, 8]], [[0, 71, 4], [4, 74, 4], [8, 79, 8]], [[0, 81, 4], [4, 79, 4], [8, 74, 8]],
  [[0, 79, 6], [6, 81, 2], [8, 83, 4], [12, 79, 4]], [[0, 86, 6], [6, 83, 2], [8, 81, 8]], [[0, 83, 4], [4, 81, 2], [6, 79, 2], [8, 76, 8]], [[0, 79, 10], [12, 74, 2], [14, 76, 2]],
];
const CALL = [[[0, 74, 6], [6, 79, 2], [8, 83, 8]], [], [[0, 81, 6], [6, 78, 2], [8, 74, 8]], [], [[0, 76, 6], [6, 79, 2], [8, 83, 8]], [], [[0, 79, 4], [4, 76, 4], [8, 74, 8]], []];
const DUSKY = [[[0, 71, 8], [8, 74, 2], [10, 76, 6]], [], [[0, 78, 6], [6, 76, 2], [8, 74, 8]], [[12, 71, 2], [14, 74, 2]], [[0, 76, 8], [8, 79, 8]], [], [[0, 81, 6], [6, 78, 2], [8, 74, 8]], []];
const none = [], RUN = [none, none, none, [[8, 76, 2], [10, 79, 2], [12, 81, 2], [14, 83, 2]]];
const SIGN = [[[0, 76, 6], [6, 79, 2], [8, 81, 6]], none, [[0, 79, 6], [6, 76, 2], [8, 74, 6]], none]; // 海の静かな呼びかけ
const RIFF = [[[0, 28, 3], [3, 28, 3], [6, 31, 2], [8, 28, 3], [11, 28, 1], [12, 33, 2], [14, 31, 2]], [[0, 28, 3], [3, 28, 3], [6, 31, 2], [8, 34, 2], [10, 33, 2], [12, 31, 4]]];
RIFF.push(RIFF[0], [[0, 36, 3], [3, 36, 3], [6, 36, 2], [8, 38, 3], [11, 38, 3], [14, 38, 2]]);
// 区切り: ch=小節ごとの和音、bass=ベースの弾き方、stab=和音の刻み、arp=分散和音、lead=メロディ
const ROCK = { k: ['X...X...X...X...', 'X...X...X...X.x.'], s: ['....X.......X...', '....X..o....X..o'], h: ['x.o.x.o.x.o.x.o.'], o: ['..x...x...x...x.'] };
const HALF = { k: ['X.........x.....'], s: ['........X.......'], h: ['x...o...x...o.o.'] };
const DNB = { k: ['X.........X.....', 'X.....x...X.....'], s: ['....X..o.o..X..o', '....X..o.o..X.oo'], h: ['x.o.x.ooo.x.x.oo'], o: ['......x.......x.'] };
const GALLOP = [[0, 0], [2, 0], [3, 0], [4, 0], [6, 12], [7, 0], [8, 0], [10, 0], [11, 0], [12, 0], [14, 12], [15, 0]], DEEP = [[0, 0, 7], [7, 0, 3], [10, 12, 2], [12, 0, 4]], STRIDE = [[0, 0, 3], [3, 0, 1], [4, 12, 2], [6, 0, 2], [8, 0, 3], [11, 0, 1], [12, 7, 2], [14, 12, 2]];
const MIKOSHI = { k: ['X.....x.X.....x.', 'X.....x.X..x..x.'], s: ['....X.......X...', '....X.......X.oo'], h: ['x.o.x.o.x.o.x.oo'], o: ['..x...x...x...x.'] };
const DON = ['X..oX.o.X..oX.oo', 'X..oX.o.XoXo.oXo'], DODON = ['X.......o.o.X...', 'X...o.o.X.o.XoXo'], CHIKI = ['x.oox.oox.oox.oo'];
const MARCH = { k: ['X.....x.X...x...', 'X.....x.X..x....'], s: ['....X.......X...', '....X..o....X..o'], h: ['x.o.x.o.x.o.x.oo'], o: ['..x...x...x...x.'] };
// hush=静かな間は、打楽器を止め、ベースを長く伸ばす
// tai=太鼓、kane=当たり鉦、sham=三味線の節。sound は楽器の置きかえ（神社だけが使う）
// vol=曲ごとの大きさ。試合中は銃声や足音より下げる
export const SONGS = {
  station: {
    bpm: 140, vol: 0.36, form: ['R', 'A', 'C', 'B', 'R', 'C', 'D', 'C'], low: [0, 3, 6, 8, 11, 14], parts: {
      R: { ch: ['Em', 'Em', 'Em', 'C', 'Em', 'Em', 'Em', 'C'], drum: ROCK, riff: RIFF, lead: RUN, leadAt: 2 },
      A: { ch: ['Em', 'Em', 'C', 'D', 'Em', 'Em', 'C', 'Bm'], drum: ROCK, bass: GALLOP, arp: 1, stab: 'x..x..x...x.x...' },
      C: { ch: ['C', 'D', 'Em', 'G', 'C', 'D', 'Em', 'Em'], drum: ROCK, bass: GALLOP, lead: HOOK, pad: 1, arp: 1 },
      B: { ch: ['Am', 'C', 'Em', 'D', 'Am', 'C', 'B', 'B'], drum: ROCK, bass: GALLOP, stab: 'X.....x...x.....', pad: 1, arp: 1, rise: 1 },
      D: { ch: ['C', 'D', 'Em', 'Em', 'Am', 'C', 'B', 'B'], drum: HALF, bass: [[0, 0, 15]], pad: 1, arp: 1, rise: 1 },
    },
  },
  sea: {
    bpm: 172, vol: 0.4, up: 5, form: ['A', 'A', 'C', 'B', 'A', 'C', 'D', 'C'], low: [0, 6, 10], parts: {
      A: { ch: ['Am7', 'Am7', 'F', 'F', 'Ca', 'Ca', 'Ga', 'Ga'], drum: DNB, bass: DEEP, arp: 1, bell: SIGN, stab: 'x.....x.........' },
      B: { ch: ['Dm', 'Em7', 'F', 'Ga', 'Dm', 'Em7', 'F', 'Ga'], drum: DNB, bass: DEEP, pad: 1, arp: 1, stab: 'X..x..X..x..X.x.', rise: 1 },
      C: { ch: ['F', 'Ga', 'Em7', 'Am7', 'F', 'Ga', 'Am7', 'Am7'], drum: DNB, bass: DEEP, lead: SAIL, pad: 1, arp: 1 },
      D: { ch: ['F', 'F', 'Ga', 'Ga', 'Em7', 'Em7', 'Am7', 'Ga'], drum: HALF, bass: [[0, 0, 15]], pad: 1, arp: 1, rise: 1 },
    },
  },
  shrine: {
    bpm: 156, vol: 0.33, up: 5, wa: true, sound: { lead: 'fue', bell: 'fue', pluck: 'koto' }, form: ['I', 'A', 'C', 'B', 'I', 'C', 'D', 'C'], low: [0, 3, 6, 8, 11, 14], parts: {
      I: { ch: ['A5', 'A5', 'Fa', 'E4', 'A5', 'A5', 'Fa', 'E4'], drum: MIKOSHI, tai: DON, kane: CHIKI, sham: SHAMI, bass: [[0, 0, 3], [3, 0, 3], [6, 0, 2], [8, 0, 3], [11, 0, 3], [14, 0, 2]] },
      A: { ch: ['Am', 'Am', 'Fa', 'Ga', 'Am', 'Am', 'Dm', 'E4'], drum: MIKOSHI, tai: DON, bass: GALLOP, arp: 1, stab: 'x..x..x.......x.' },
      C: { ch: ['Fa', 'Ga', 'Em7', 'Am', 'Fa', 'Ga', 'Am', 'Am'], drum: MIKOSHI, tai: DON, kane: CHIKI, bass: GALLOP, lead: MATSURI, pad: 1, arp: 1 },
      B: { ch: ['Dm', 'Em7', 'Fa', 'Ga', 'Dm', 'Em7', 'Fa', 'E4'], drum: MIKOSHI, tai: DON, bass: GALLOP, stab: 'X..x..X..x..X...', pad: 1, arp: 1, rise: 1 },
      D: { ch: ['Am', 'Am', 'Am', 'Am', 'Fa', 'Fa', 'E4', 'E4'], drum: HALF, tai: DODON, bass: [[0, 0, 15]], bell: YUGURE, pad: 1, rise: 1 },
    },
  },
  roam: {
    bpm: 116, vol: 0.42, hush: true, form: ['A', 'C', 'B', 'A', 'D', 'C'], low: [0, 3, 6, 8, 11, 14], parts: {
      A: { ch: ['G', 'G', 'D', 'D', 'Em7', 'Em7', 'Ca', 'Ca'], drum: MARCH, bass: STRIDE, pad: 1, arp: 1, bell: CALL, stab: 'x..x..x...x.....' },
      C: { ch: ['Ca', 'D', 'Em7', 'G', 'Ca', 'D', 'Em7', 'G'], drum: MARCH, bass: STRIDE, pad: 1, arp: 1, lead: WANDER },
      B: { ch: ['Am7', 'Em7', 'Ca', 'G', 'Am7', 'Em7', 'D', 'D'], drum: MARCH, bass: STRIDE, pad: 1, arp: 1, stab: 'X..x..X..x..X.x.', rise: 1 },
      D: { ch: ['Em', 'Em', 'D', 'D', 'Ca', 'Ca', 'D', 'D'], drum: HALF, bass: [[0, 0, 15]], pad: 1, arp: 1, bell: DUSKY, rise: 1 },
    },
  },
  title: {
    bpm: 92, vol: 0.8, calm: true, form: ['P', 'V', 'H', 'V', 'H'], low: [], parts: {
      P: { ch: ['Em', 'C', 'G', 'D', 'Em', 'C', 'Am', 'Bm'], pad: 1, bass: [[0, 0, 15]], arp: 1 },
      V: { ch: ['Em', 'C', 'G', 'D', 'Em', 'C', 'Am', 'Bm'], drum: { k: ['X......o..x.....'], s: ['........x.......'], h: ['o.o.o.o.o.o.o.oo'] }, pad: 1, bass: [[0, 0, 7], [10, 0, 5]], arp: 1 },
      H: { ch: ['C', 'D', 'Em', 'G', 'C', 'D', 'Em', 'Em'], drum: { k: ['X......o..x.....'], s: ['........x.......'], h: ['o.o.o.o.o.o.o.oo'] }, pad: 1, bass: [[0, 0, 7], [10, 0, 5]], bell: HOOK, arp: 1 },
    },
  },
  win: { bpm: 140, vol: 0.6, form: ['W'], next: 'title', low: [], parts: { W: { ch: ['C', 'D', 'E', 'E'], drum: { k: ['X.....X.X.....X.', 'X.....X.X.....X.', 'X...............', '................'], s: ['....X.......X...', '....X.......XxXX', '................'] }, bass: [[0, 0, 6], [6, 0, 2], [8, 0, 8]], stab: 'X.....X.X.......', pad: 1, lead: [[[0, 76, 6], [6, 79, 2], [8, 83, 8]], [[0, 81, 6], [6, 78, 2], [8, 81, 4], [12, 83, 4]], [[0, 80, 14]], none] } } },
  lose: { bpm: 92, vol: 0.8, calm: true, form: ['L'], next: 'title', low: [], parts: { L: { ch: ['C', 'Bm', 'Am', 'Em'], drum: { k: ['X...............'] }, bass: [[0, 0, 15]], pad: 1, bell: [[[0, 79, 6], [6, 76, 2], [8, 71, 8]], [[0, 78, 6], [6, 74, 2], [8, 71, 8]], [[0, 76, 6], [6, 72, 2], [8, 69, 8]], [[0, 71, 14]]] } } },
};
export const BARS = 8, barsOf = s => s.parts[s.form[0]].ch.length, lengthOf = s => s.form.length * barsOf(s), stepSec = s => 15 / s.bpm;
// 1小節ぶんの音を [16分の位置, 楽器, 高さ, 長さ, 強さ] で返す。level=0静か 1戦闘 2最高潮
export function barNotes(name, bar, { level = 1, mech = false, key = 0 } = {}) {
  const S = SONGS[name], n = barsOf(S), i = bar % n, sec = Math.floor(bar / n) % S.form.length, P = S.parts[S.form[sec]], id = S.sound || {}, ch = CHORD[P.ch[i]], out = [], lv = S.calm ? 0 : S.next ? 1 : level, last = i === n - 1, hush = !!S.hush && !lv && !mech, D = !hush && P.drum || {}, cyc = a => a[i % a.length];
  const add = (t, ins, m, l, v) => out.push([t, ins, m == null ? null : m + key, l, v]), fill = last && !S.calm && !S.next && !hush && P.drum;
  if (D.k) for (const [t, v] of hits(cyc(D.k))) if (!(fill && t > 11)) add(t, 'kick', null, 4, v);
  if (D.s) for (const [t, v] of hits(cyc(D.s))) { if (fill && t >= 8) continue; if (lv || v > 0.5) add(t, 'snare', null, 4, v * (lv || S.calm ? 1 : 0.7)); if (lv > 1 && v > 0.5) add(t, 'clap', null, 4, v); }
  if (D.h) for (const [t, v] of hits(cyc(D.h))) add(t, 'hat', null, 1, v * (lv ? 1 : 0.7));
  if (D.o && lv) for (const [t, v] of hits(cyc(D.o))) add(t, 'open', null, 2, v);
  if (lv > 1 && P.drum) for (let t = 0; t < 16; t += 4) add(t, 'ride', null, 4, t ? 0.6 : 0.9);
  if (fill) { for (const t of lv ? [8, 9, 10, 11, 12, 13, 14, 15] : [12, 14]) add(t, t % 4 < 2 ? 'snare' : 'tom', t % 4 < 2 ? null : 50 - t, 2, 0.45 + (t - 8) * 0.07); }
  if (!i && !hush && (!S.calm || S.next) && (bar || S.next)) add(0, 'crash', null, 16, lv ? 1 : 0.6);
  if (P.rise && !hush && i === n - 2) add(0, 'rise', null, 32, 1);
  if (P.tai) for (const [t, v] of hits(cyc(P.tai))) if (lv || v > 0.5) add(t, 'taiko', v > 0.9 ? 36 : v > 0.5 ? 41 : 46, 4, v * (lv ? 1 : 0.75));
  if (P.kane && lv) for (const [t, v] of hits(cyc(P.kane))) add(t, 'kane', null, 2, v);
  if (P.sham) for (const [t, m, l] of cyc(P.sham)) { add(t, 'sham', m, l, t % 4 ? 0.8 : 1); if (lv > 1) add(t, 'gtr', m - 12, l - 0.3, 0.8); }
  if (P.riff) { for (const [t, m, l] of cyc(P.riff)) { add(t, 'bass', m, l, 1); if (lv || mech) add(t, 'gtr', m + 12, l - 0.4, lv > 1 || mech ? 1 : 0.75); } }
  const soft = S.calm || hush || D === HALF; for (const [t, o, l = 0.85] of hush ? [[0, 0, 15]] : P.bass || []) add(t, soft || S === SONGS.sea ? 'reese' : 'bass', ch.b + o, l, o ? 0.8 : 1);
  if (mech && !P.riff) for (const t of S.low) add(t, 'gtr', ch.b + (ch.b < 34 ? 12 : 0), t === S.low.at(-1) ? 16 - t : 2.2, 1);
  if (mech) for (const t of [0, 6, 8, 14]) add(t, 'tom', 36, 4, t % 8 ? 0.8 : 1);
  if (lv > 1 && !mech && !P.riff && !P.lead) for (const t of [0, 8]) add(t, 'gtr', ch.b + (ch.b < 34 ? 12 : 0), 7, 0.7);
  if (P.stab && lv) for (const [t, v] of hits(P.stab)) for (const m of ch.v) add(t, 'saw', m, 1.5, v);
  if (P.pad) for (const m of ch.v) add(0, 'pad', m, 15.5, lv ? 1 : 0.85);
  if (P.arp) { const up = [...ch.v, ch.v[1] + 12, ch.v[2] + 12], w = [0, 2, 4, 1, 3, 5, 2, 4, 1, 3, 5, 2, 4, 3, 2, 1]; for (let t = 0; t < 16; t += S.calm ? 2 : 1) if (S.calm || lv || t % 4 !== 1) add(t, id.pluck || 'pluck', up[w[(t + i * 3) % 16]], 1, (t % 4 ? 0.6 : 0.9) * (lv ? 1 : 0.9)); }
  if (P.lead && lv >= (P.leadAt || 0)) for (const [t, m, l] of cyc(P.lead)) if (lv) { add(t, id.lead || 'lead', m, l, 1); if (lv > 1) add(t, 'lead', m - 12, l, 0.55); } else add(t, 'bell', m, l, 0.7);
  if (P.bell) for (const [t, m, l] of cyc(P.bell)) add(t, id.bell || 'bell', m, l, 1);
  return out;
}
// 戦いの激しさを、曲の段階に直す
export const levelOf = ({ heat, final, mech }) => final || mech ? 2 : heat > 0.68 ? 2 : heat > 0.14 ? 1 : 0;
