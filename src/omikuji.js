// おみくじ。1日に1回引ける。結果はくじの番号(1〜9999)だけから決まるので、保存するのは日付と番号だけでよい。
// 画面や音には触れない
import { CHIPS } from './config.js';
// [呼び名, 出やすさ, ご利益の強さ]
export const LUCK = [['大吉', 12, 3], ['中吉', 18, 2], ['小吉', 22, 2], ['吉', 22, 1], ['末吉', 14, 1], ['凶', 12, 0]];
export const BAD = LUCK.length - 1;
// ご利益。その日の間、強化チップに上乗せされる。xp だけは、もらえる経験値が増える
export const BLESS = { xp: { label: 'もらえる経験値', step: 10, unit: '%' }, ...Object.fromEntries(['plus', 'quick', 'fast', 'wit', 'arm', 'heal'].map(k => [k, CHIPS[k]])) };
const VERSE = [
  ['雲ひらき　朱の門まで　道ひとつ', '朝焼けの　翼に風の　集まりて', '花ふぶき　まとう背中に　敵はなし'],
  ['ゆるやかな　坂の先こそ　見晴らし台', '灯ともして　仲間の待てる　橋のうえ', '川の音に　歩みをそろえ　弾ひとつ'],
  ['小さき灯も　集めて夜の　道しるべ', '寄り道に　光る小箱の　ありにけり', 'ひと休み　してから登る　風の丘'],
  ['いつもどおり　それが一番　遠くまで', '落ち葉ふむ　音を聞かせず　裏手より', '海の風　追えば港に　朝が来る'],
  ['急がずば　霧もいつしか　晴れわたる', 'つぼみとは　これからひらく　花のこと', '半歩引き　見れば抜け道　見えてくる'],
  ['凶のくじ　結べば枝に　花ひらく', '雨の日は　傘を広げて　笑うべし', '転んでも　手には小石の　光りおり'],
];
// 占いの項目。くじの良し悪しで、どちらかの列から選ぶ
const ITEMS = [
  ['待ち人', ['高い所から手を振っている', 'すでに隣を歩いている', '飛び台で降ってくる'], ['装填が長びいている', '道に迷い、農場にいる', '寝坊している']],
  ['失せ物', ['宝箱のそばに出る', '川の浅瀬で見つかる', '懐に入っている'], ['敵が拾って使っている', '海まで流れた', 'はじめから無かった']],
  ['勝負', ['先に撃つほうが勝つ', '横から行けば大勝ち', '頭をよく狙え'], ['壁を味方にせよ', 'まず装填をたしかめよ', '今日は逃げるが勝ち']],
  ['旅', ['北の空がよい', '海へ向かうと吉', '知らない道ほど楽しい'], ['橋の下に気をつけよ', '深い川へ入るな', '近道は遠回り']],
  ['食事', ['らーめんが力になる', '団子を2本まで', '温泉のあとの牛乳'], ['辛いものはほどほどに', '大盛りに注意', '自動販売機が売り切れ']],
];
const CHARM = ['朱色の小銃', '白い手袋', 'もみじの葉', '空の薬きょう', '猫の足あと', '温泉まんじゅう', '赤いちょうちん', '片方だけの靴下', '夜明けの光', 'ひまわりの種'];
const hash = (n, i) => { let h = Math.imul(n * 7919 + i * 104729, 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; return ((h ^ h >>> 13) >>> 0) / 4294967296; }, pick = (L, n, i) => L[Math.floor(hash(n, i) * L.length)];
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const MOST = 9999;
// 番号から、くじの中身をすべて決める
export function read(n) {
  let r = hash(n, 1) * LUCK.reduce((s, l) => s + l[1], 0), v = 0; while (v < BAD && (r -= LUCK[v][1]) >= 0) v++;
  const k = v === BAD ? '' : pick(Object.keys(BLESS), n, 2), from = Math.floor(hash(n, 3) * ITEMS.length), good = i => hash(n, 10 + i) < [1, 0.85, 0.7, 0.6, 0.4, 0.15][v];
  return { n, v, name: LUCK[v][0], k, add: k && BLESS[k].step * LUCK[v][2], verse: pick(VERSE[v], n, 4), items: [0, 1, 2].map(i => { const [t, a, b] = ITEMS[(from + i) % ITEMS.length]; return [t, pick(good(i) ? a : b, n, 20 + i)]; }), charm: pick(CHARM, n, 5) };
}
export const blessText = f => f.k ? `${BLESS[f.k].label} +${f.add}${BLESS[f.k].unit}` : '';
// 保存してある分を読む。壊れていたら、引いていないことにする
export const cleanOmi = o => o && typeof o.day === 'string' && /^\d{4}-\d\d-\d\d$/.test(o.day) && Number.isInteger(o.n) && o.n >= 1 && o.n <= MOST ? { day: o.day, n: o.n, tied: o.tied === true } : null;
