// 通算の戦績と称号。この端末だけに保存する。計算だけを持ち、画面と保存は呼ぶ側が行う
import { WEAPONS, CLASSES, RANGE } from './config.js';
import { STAGES } from './map-data.js';
import { PLACES } from './field.js';
const KEY = 'ca-next-rec', int = (v, max = 1e9) => Number.isFinite(v) && v > 0 ? Math.min(max, Math.floor(v)) : 0;
const SUM = ['matches', 'wins', 'kills', 'deaths', 'shots', 'hits', 'heads', 'cap', 'time', 'online', 'zoneWins', 'rides', 'breaks', 'mechKills', 'skillKills', 'nadeKills', 'assists'], TOP = ['best', 'most', 'run'];
const ROAM = ['time', 'kills', 'took', 'wins', 'chests', 'quests', 'events', 'rank']; // オープンワールドの記録。rank だけは最高の値
// run=いま続いている連勝。most=1試合の最多撃破。best=倒されずに続けた最多撃破
export const empty = () => ({ v: 1, ...Object.fromEntries([...SUM, ...TOP, 'streakWins'].map(k => [k, 0])), weapon: Object.fromEntries(Object.keys(WEAPONS).map(k => [k, 0])), cls: Object.fromEntries(Object.keys(CLASSES).map(k => [k, 0])), stage: {}, range: {}, roam: { ...Object.fromEntries(ROAM.map(k => [k, 0])), seen: [] }, got: {}, title: '' });
// 壊れた保存や古い形でも、読める分だけを使う
export function cleanRec(o) {
  const r = empty(); if (!o || typeof o !== 'object') return r; for (const k of [...SUM, ...TOP, 'streakWins']) r[k] = int(o[k]); for (const k in r.weapon) r.weapon[k] = int(o.weapon?.[k]); for (const k in r.cls) r.cls[k] = int(o.cls?.[k]); for (const k in STAGES) r.stage[k] = int(o.stage?.[k]);
  for (const w in WEAPONS) for (const l in RANGE.levels) { const v = int(o.range?.[`${w}-${l}`]); if (v) r.range[`${w}-${l}`] = v; } for (const k of ROAM) r.roam[k] = int(o.roam?.[k]); if (Array.isArray(o.roam?.seen)) r.roam.seen = Object.keys(PLACES).filter(k => o.roam.seen.includes(k)); for (const k in TITLES) if (o.got?.[k]) r.got[k] = 1; r.title = cleanTitle(o.title) && r.got[o.title] ? o.title : ''; return r;
}
const top = r => Math.max(0, ...Object.values(r.range)), N = (n, get, unit = '') => ({ n, get, unit });
// 称号。how=条件の説明、n と get で進み具合を出す
export const TITLES = {
  rookie: { label: '新入り', how: '試合を1回終える', ...N(1, r => r.matches) },
  winner: { label: '初白星', how: '試合に1回勝つ', ...N(1, r => r.wins) },
  hunter: { label: '狩人', how: '通算100人を倒す', ...N(100, r => r.kills) },
  reaper: { label: '百戦錬磨', how: '通算1000人を倒す', ...N(1000, r => r.kills) },
  streak: { label: '止まらない', how: '倒されずに5人を続けて倒す', ...N(5, r => r.best) },
  storm: { label: '嵐', how: '倒されずに8人を続けて倒す', ...N(8, r => r.best) },
  ace: { label: 'エース', how: '1試合で12人を倒す', ...N(12, r => r.most) },
  head: { label: '精密射手', how: 'ヘッドショットを100回当てる', ...N(100, r => r.heads) },
  rush: { label: '連勝中', how: '3試合続けて勝つ', ...N(3, r => r.streakWins) },
  guard: { label: '番人', how: 'エリアを合計300秒守る', ...N(300, r => r.cap, '秒') },
  ruler: { label: '制圧者', how: 'エリア制圧で10回勝つ', ...N(10, r => r.zoneWins) },
  pilot: { label: 'メック乗り', how: 'メックに10回乗る', ...N(10, r => r.rides) },
  breaker: { label: '鉄くず屋', how: '敵のメックを5機壊す', ...N(5, r => r.breaks) },
  caster: { label: '技の使い手', how: 'スキルで30人を倒す', ...N(30, r => r.skillKills) },
  spark: { label: '花火師', how: 'グレネードで15人を倒す', ...N(15, r => r.nadeKills) },
  mate: { label: '名脇役', how: 'アシストを50回する', ...N(50, r => r.assists) },
  arms: { label: '武器庫', how: '4種類の武器で50人ずつ倒す', ...N(4, r => Object.values(r.weapon).filter(v => v >= 50).length) },
  allrole: { label: '何でも屋', how: '4つのクラスすべてで試合を終える', ...N(4, r => Object.values(r.cls).filter(v => v > 0).length) },
  online: { label: '顔なじみ', how: 'オンラインで10試合を終える', ...N(10, r => r.online) },
  range: { label: '的の天敵', how: '射撃練習で4000点を取る', ...N(4000, top, '点') },
  rover: { label: '旅人', how: 'オープンワールドで、すべての場所へ行く', ...N(Object.keys(PLACES).length, r => r.roam.seen.length, 'か所') },
  freer: { label: '解放者', how: 'オープンワールドで拠点を5つ取り返す', ...N(5, r => r.roam.took) },
  fort: { label: '砦落とし', how: '赤の砦を落とす', ...N(1, r => r.roam.wins) },
  seeker: { label: '宝探し', how: '宝箱を40個開ける', ...N(40, r => r.roam.chests) },
  helper: { label: '頼れる人', how: '依頼を20回果たす', ...N(20, r => r.roam.quests) },
  settler: { label: '開拓者', how: 'オープンワールドを3周する', ...N(3, r => r.roam.wins) },
};
export const cleanTitle = t => typeof t === 'string' && Object.hasOwn(TITLES, t) ? t : '';
export const progress = (r, k) => Math.min(TITLES[k].n, Math.floor(TITLES[k].get(r)));
// 条件を満たした称号を付けて、新しく取ったものを返す
export function award(r) { const fresh = Object.keys(TITLES).filter(k => !r.got[k] && TITLES[k].get(r) >= TITLES[k].n); for (const k of fresh) r.got[k] = 1; return fresh; }
// 試合中の出来事から、最後の集計だけでは分からないものを数える
export const tally = () => ({ rides: 0, breaks: 0, mechKills: 0, skillKills: 0, nadeKills: 0, gun: 0, assists: 0, hurt: new Map() });
export const ASSIST_BY = { min: 30, time: 8 }; // これだけ削った相手を、この秒数のうちに味方が倒したらアシスト
// now は試合の残り時間。アシストになったときだけ true を返す
export function count(t, k, e, me, now = 0) {
  if (k === 'hit' && e.a === me && !(e.e.mech > 0)) { const h = t.hurt.get(e.e), old = h && Math.abs(h.t - now) < ASSIST_BY.time ? h.v : 0; t.hurt.set(e.e, { v: old + e.v, t: now }); return false; } if (k === 'spawn') { t.hurt.delete(e.a); return false; }
  if (k === 'kill') { const h = t.hurt.get(e.e); t.hurt.delete(e.e); if (h && e.a !== me && e.a.team === me.team && h.v >= ASSIST_BY.min && Math.abs(h.t - now) < ASSIST_BY.time) { t.assists++; return true; } }
  if (k === 'board' && e.a === me) t.rides++; else if (k === 'mechEnd' && e.why === 'break' && e.by === me) t.breaks++;
  else if (k === 'kill' && e.a === me) { if (['beam', 'meteor'].includes(e.kind)) t.skillKills++; else if (['shell', 'punch'].includes(e.kind)) t.mechKills++; else if (e.kind === 'nade') t.nadeKills++; else if (e.kind !== 'car') t.gun++; }
  return false;
}
// 1試合ぶんを足す
export function addMatch(r, me, { win, mode, stage, online, time }, t) {
  r.matches++; if (win) { r.wins++; r.run++; if (mode === 'zone') r.zoneWins++; } else r.run = 0; r.streakWins = Math.max(r.streakWins, r.run); if (online) r.online++;
  for (const k of ['kills', 'deaths', 'shots', 'hits', 'heads']) r[k] += int(me[k]); r.cap += int(me.cap); r.time += int(time); for (const k of ['rides', 'breaks', 'mechKills', 'skillKills', 'nadeKills', 'assists']) r[k] += t[k];
  r.best = Math.max(r.best, int(me.best)); r.most = Math.max(r.most, int(me.kills)); r.cls[me.cls]++; r.weapon[me.weapon] += t.gun; if (stage) r.stage[stage] = (r.stage[stage] || 0) + 1; return award(r);
}
// 乗る、壊す、スキルや投げ物で倒すといった技の数だけを足す。試合のないオープンワールドで使う
export function skills(r, t) { for (const k of ['rides', 'breaks', 'mechKills', 'skillKills', 'nadeKills', 'assists']) { r[k] += t[k]; t[k] = 0; } }
// オープンワールドの出来事を1つ数え、新しく取った称号を返す。勝率や命中率とは混ぜない
export function countRoam(r, k, e, me) {
  const R = r.roam, add = (q, n = 1) => { R[q] += n; }; if (k === 'time') add('time', int(e.s)); else if (k === 'kill' && e.a === me) add('kills'); else if (k === 'take') { add('took'); if (e.S.id === 'fort') add('wins'); } else if (k === 'chest') add('chests'); else if (k === 'quest' && e.st === 'done') add('quests'); else if (k === 'event' && e.st === 'done') add('events');
  else if (k === 'rank') R.rank = Math.max(R.rank, int(e.n)); else if (k === 'area' && Object.hasOwn(PLACES, e.id) && !R.seen.includes(e.id)) R.seen.push(e.id); else return []; return award(r);
}
// 射撃練習の結果。自己ベストを更新したかどうかを返す
export function addRange(r, key, pts) { const old = r.range[key] || 0, up = pts > old; if (up) r.range[key] = int(pts); return { old, up, fresh: award(r) }; }
export const loadRec = () => { try { return cleanRec(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return empty(); } };
export const saveRec = r => { try { localStorage.setItem(KEY, JSON.stringify(r)); } catch { /* 保存できなくても遊べる */ } };
