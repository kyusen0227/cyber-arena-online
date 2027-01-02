// ゲームの数値はすべてここに集約する
export const VERSION = 'v7.40';

export const MOVE = {
  walk: 7.2, sprint: 10, adsMul: 0.55, crouchMul: 0.5,
  jump: 6.6, gravity: 18, step: 0.55,
  slideSpeed: 14.5, slideTime: 0.55, slideCd: 1.2,
  radius: 0.4, height: 1.8, crouchHeight: 1.15, slip: [0.08, 0.16, 0.25], // slip=角をかすめたときに横へずらす幅
  eye: 1.6, crouchEye: 1.0, slideEye: 0.9,
};

// fall=[威力が落ち始める距離, 落ち切る距離, 落ち切ったときの倍率]  pref=CPUが保とうとする間合い  aimT=狙いが定まるまでの秒数  adsSens=狙っている間の視点の速さ
// speed=持って走る速さ  settle=撃ち始めのばらつき。撃ち続けると消える  armor=メックの装甲への倍率  hold=CPUが続けて撃つ長さの倍率
const gun = o => ({ pellets: 1, burst: 1, gap: 0, range: 120, fall: null, spreadHip: 0.018, spreadAds: 0.0022, spreadMove: 0.016, spreadAir: 0.03, bloom: 0.0035, bloomMax: 0.022, adsFov: 50, adsSens: 0.62, aimT: 0, speed: 1, settle: 0, armor: 1, hold: 1, kick: 1, pref: [7, 22], ...o });
export const WEAPONS = {
  rifle: gun({ label: 'ライフル', desc: '連射で戦える万能型。中距離から遠距離に強い。', mag: 30, interval: 0.098, reload: 1.9, body: 17, head: 32, kickPitch: 0.0085, kickYaw: 0.0045 }),
  scatter: gun({ label: 'ショットガン', desc: '8発の散弾。近距離なら2発ほどで倒せるが、離れると弱い。', mag: 6, interval: 0.72, reload: 2, pellets: 8, body: 11, head: 14, range: 50, fall: [9, 21, 0.4], spreadHip: 0.055, spreadAds: 0.04, spreadMove: 0.008, spreadAir: 0.015, bloom: 0, bloomMax: 0, kickPitch: 0.04, kickYaw: 0.012, adsFov: 62, kick: 2.6, pref: [3, 8] }),
  smg: gun({ label: 'SMG', desc: '一番速い連射。動きながらでも当てやすく、近距離に強い。', mag: 40, interval: 0.066, reload: 1.6, body: 14, head: 21, fall: [15, 32, 0.6], spreadHip: 0.02, spreadAds: 0.006, spreadMove: 0.007, spreadAir: 0.016, bloom: 0.0026, bloomMax: 0.024, kickPitch: 0.0055, kickYaw: 0.006, adsFov: 58, kick: 0.65, pref: [4, 13] }),
  burst: gun({ label: '3点バースト', desc: '1回で3発。反動が小さく、遠くの頭を狙いやすい。', mag: 24, interval: 0.46, reload: 1.9, burst: 3, gap: 0.062, body: 17, head: 29, spreadHip: 0.02, spreadAds: 0.0012, bloom: 0.002, bloomMax: 0.012, kickPitch: 0.006, kickYaw: 0.0025, adsFov: 40, kick: 0.85, pref: [10, 30] }),
  sniper: gun({ label: 'スナイパー', desc: '頭に当てれば一撃。1発ごとに間が空き、止まってのぞき込まないと当たらない。', mag: 5, interval: 1.3, reload: 2.6, body: 82, head: 200, range: 140, spreadHip: 0.075, spreadAds: 0.0002, spreadMove: 0.12, spreadAir: 0.2, bloom: 0, bloomMax: 0, kickPitch: 0.045, kickYaw: 0.008, adsFov: 17, adsSens: 0.21, aimT: 0.28, speed: 0.95, kick: 2.9, pref: [18, 45] }),
  lmg: gun({ label: 'マシンガン', desc: '80発を撃ち続けられる。撃つほど弾がまとまり、メックに強い。足は遅い。', mag: 80, interval: 0.088, reload: 3.4, body: 14, head: 21, fall: [30, 60, 0.7], spreadHip: 0.022, spreadAds: 0.004, spreadMove: 0.022, spreadAir: 0.04, bloom: 0.0075, bloomMax: 0.026, settle: 0.026, kickPitch: 0.0058, kickYaw: 0.0062, adsFov: 54, speed: 0.87, armor: 1.6, hold: 3, kick: 0.9, pref: [8, 26] }),
};

export const CLASSES = {
  tank: { label: 'タンク', hp: 130, speed: 0.92, skill: 'メテオロケット', desc: '跳び上がり、狙った場所へ突進して爆発する。' },
  assassin: { label: 'アサシン', hp: 90, speed: 1.14, skill: 'シャドウダイブ', desc: '4.5秒間、姿を消して速く動ける。撃つと解ける。' },
  support: { label: 'サポート', hp: 100, speed: 1, skill: 'サンクチュアリ', desc: '外からの攻撃を防ぐドームを6.5秒張り、中の味方を回復する。' },
  esper: { label: 'エスパー', hp: 100, speed: 1, skill: 'サイコキャノン', desc: '少しためて、壁も貫く太い光線を撃つ。' },
};

// 爆発と光線は味方に当たらない
export const SKILL = {
  perSec: 1.5, perDamage: 0.2,
  meteor: { rise: 0.45, hover: 1.25, speed: 34, time: 0.7, radius: 5, dmg: 80, min: 30 },
  cloak: { time: 4.5, speed: 1.3, near: 3.5 },
  dome: { radius: 4.5, time: 6.5, heal: 18 },
  beam: { charge: 0.45, time: 1.1, tick: 0.18, dmg: 21, radius: 1, range: 70, slow: 0.35 },
};

// 投げて使うグレネード。壁や床で跳ね返り、投げてから fuse 秒で爆発する。爆風は壁で防げて、味方には当たらない
// cd=次の1個が届くまで wind=振りかぶる最短の時間 lift=狙いより上へ投げる角度 run=走る勢いが乗る割合 bounce=跳ね返り slide=床をすべる勢いの残り armor=メックへの倍率 warn=警告を出す距離
export const GRENADE = { label: 'グレネード', cd: 12, wind: 0.2, fuse: 1.4, speed: 18, lift: 0.14, run: 0.4, gravity: 16, r: 0.09, bounce: 0.42, slide: 0.72, radius: 5.6, dmg: 105, min: 35, armor: 1.5, warn: 7 };

// 中央のオーバーコアを取ると乗れる大型機。1試合に同時に1機だけ
export const MECH = {
  first: 40, again: 40, warn: 10, last: 15, boot: 1.4, time: 30, armor: 600, safe: 0.8, eject: 0.7, reward: 40, yield: 8,
  walk: 6.2, run: 8.2, jump: 6.2, radius: 0.62, height: 2.7, eye: 2.35, hitR: 0.72, pref: [4, 15],
  gun: { label: 'メックキャノン', cd: 1.15, dmg: 60, min: 21, radius: 4.5, range: 120 },
  fist: { label: 'パンチ', cd: 2.4, wind: 0.12, range: 3.9, cos: 0.574, dy: 2.3, dmg: 50, push: 23, up: 8.5, stun: 0.45 },
};

// 試合のルール。target=勝ちに必要な得点
export const MODES = {
  team: { label: 'チーム戦', short: 'チーム', target: 20, goal: '先に20人倒したチームの勝ち' },
  zone: { label: 'エリア制圧', short: 'エリア', target: 100, goal: '光るエリアを守り、先に100点で勝ち' },
};
// 射撃練習。levels は「相手の強さ」で選ぶ（move=横に動く割合 duck=しゃがむ割合 speed=横に動く速さ）
export const RANGE = {
  label: '射撃練習', short: '練習', goal: '60秒間、的を撃つ。頭と速さで加点', time: 60, nade: 4, targets: 3, hp: 100, far: 30, scope: 48, again: 0.9, kill: 100, head: 50, quick: 50, slow: 3,
  levels: { easy: { move: 0.2, duck: 0.2, speed: 0.45 }, normal: { move: 0.55, duck: 0.2, speed: 0.75 }, hard: { move: 0.85, duck: 0.15, speed: 1, jump: true } },
};
// オープンワールド。動きは roam.js、CPU は roam-bots.js、依頼と乱入は roam-tasks.js、土地は field.js
// wake/sleep=拠点のふちからの距離。近づくと敵が立ち、離れると片づける  sight=敵の視力 sneak=しゃがんだ相手に気づく距離 alert=警戒中の視力 leash=持ち場から追いかける距離
// join=仲間が置いていかれたとみなす距離と、道がないときに待つ秒数
// notice=気づいてから撃つまでに、ふだんの敵が余分にかける秒数  calm=見失ってから落ち着くまで  back=仲間が戻るまで  wade=水の中の足の速さ  deep=地面がこれより低い所は深くて入れない  day=1日の長さ(秒)
// fire=同時に撃ってくる敵の数。残りは動いて機会を待つ。最初の拠点を取り返すまでは1人少ない  aim/rest=試合のCPUと比べた、敵の照準の誤差と、撃つ合間の長さ（拠点の強さ順。周が進むと後ろの値へずれる）  grace=復帰した直後に守られる秒数  mate=仲間の体力と与えるダメージの倍率
// tough=敵の体力の倍率（拠点の強さ順） hard=難しさでの倍率 round=1周ごとに足す分  wit/arm=敵のスキルとグレネードのたまりやすさ
export const ROAM = {
  label: 'オープンワールド', short: '探索', name: 'ネオンフロンティア', goal: '敵の拠点を取り返しながら、自由に歩き回る',
  allies: 2, join: { far: 42, wait: 7, lead: 36 }, wake: 58, sleep: 84, sight: 42, sneak: 17, alert: 68, leash: 24, notice: 0.7, calm: 9, back: 7, corpse: 2, wade: 0.72, deep: -1.62, day: 720, dawn: 0.34,
  fire: { easy: 2, normal: 3, hard: 4 }, aim: [2.2, 1.7, 1.5, 1.4], rest: [1.9, 1.6, 1.5, 1.4], grace: 3, mate: { tough: 1.6, dmg: 0.6 },
  tough: [0.7, 0.8, 0.9, 1], hard: { easy: 0.8, normal: 1, hard: 1.12 }, round: 0.14, wit: 0.45, arm: 2.2,
  boss: { name: '隊長ガルム', armor: 900, tough: 2.2, when: 5, core: 9 }, // when=砦の残りが、隊長を入れてこの人数になると出てくる core=そのあとオーバーコアが現れるまで
  hero: [['早撃ちのシズク', 'esper-burst'], ['赤毛のバルド', 'tank-lmg'], ['影走りのヨウ', 'assassin-smg'], ['鉄壁のゴウ', 'tank-scatter'], ['遠目のリン', 'esper-sniper']], heroTough: 2.6, // 賞金首
  crew: ['esper-rifle', 'assassin-smg', 'tank-scatter', 'support-rifle', 'esper-burst', 'assassin-smg', 'esper-sniper', 'tank-lmg', 'esper-rifle', 'assassin-scatter', 'support-lmg', 'esper-burst', 'esper-sniper', 'tank-lmg'], // 敵の顔ぶれ。この人数を使い回す
  names: { rifle: '歩兵', smg: '突撃兵', scatter: '突破兵', burst: '射手', sniper: '狙撃兵', lmg: '機関銃兵' },
  luck: { r: 1.5, t: 0.9 }, // おみくじ。r=引ける距離 t=振っている秒数
  camp: { wake: 46, rest: 240 }, chest: { r: 1.8, t: 0.3 }, pad: 1.15,
  quest: { first: 30, gap: 14, chain: 3, reach: 3 }, event: { first: 90, gap: [95, 150] }, scout: { first: 35, gap: 150, left: 2, from: [30, 58], time: 100 }, // scout=しばらく戦いがないと、見回りの2人が人のいる方へ歩いてくる
  xp: { kill: 10, head: 5, quiet: 5, help: 4, area: 15, chest: 25, full: 60, camp: 40, site: 150, fort: 500, quest: 70, chain: 80, event: 90 }, next: r => 60 + r * 40, // next=そのランクから次へ上がるのに要る量
};
// 車。near=乗れる距離 hop=降りられる速さ soft=この速さまでは、ぶつけても傷まない ram=はねる速さ loud=音の届く距離 idle=乗り捨ててから戻るまで again=壊れてから戻るまで share=乗っている人が受ける傷の割合
// 飛行機。cruise=手を離したときの速さ lift=浮き上がる速さ stall=これより遅いと沈む ceil=上がれる高さ seats=[右, 上, 後ろ]。仲間は下の翼に立つ
export const PLANE = { cruise: 19, top: 26, slow: 12, accel: 8, lift: 13, stall: 11, turn: 0.95, ceil: 72, hp: 220, soft: 7.5, crash: 15, idle: 30, hide: 24, jump: 5, ring: 6.8, lap: 180, first: 300, again: 60, bomb: { radius: 7, dmg: 220, min: 60 }, chute: { wait: 0.45, fall: 5.2, move: 8 }, seats: [[0, 1.34, 0.16], [-1.75, 1.28, -0.75], [1.75, 1.28, -0.75]] };
// 自分で作る遊び。max=置ける数 reach=届く距離 top=高さの限り(m) text=看板の文字数 every=押し続けたときに次を置くまでの秒数
export const CRAFT = { max: 300, reach: 8, top: 60, text: 10, signs: 24, every: 0.22 };
export const CAR = { speed: 19, back: 7, wade: 8, accel: 12, brake: 24, turn: 2.3, r: 0.92, hp: 300, near: 1.7, hop: 5, soft: 6, crash: 8, ram: 6, ramDmg: 7, loud: 30, idle: 60, again: 25, blast: 25, share: 0.35, seats: [[0.42, 0.4, 0.05], [-0.42, 0.74, 1.3], [0.42, 0.74, 1.3], [-0.42, 0.4, 0.05]] };
// 宝箱から出る強化。1枚ごとに step ずつ、max 枚まで。オープンワールドの中だけで効く
export const CHIPS = {
  plus: { label: '体力', step: 6, unit: '', max: 5 }, quick: { label: '装填の速さ', step: 5, unit: '%', max: 5 }, fast: { label: '足の速さ', step: 2, unit: '%', max: 5 },
  wit: { label: 'スキルの充電', step: 8, unit: '%', max: 5 }, arm: { label: 'グレネードの補充', step: 8, unit: '%', max: 5 }, heal: { label: '回復の早さ', step: 8, unit: '%', max: 5 },
};
export const RULES = { ...MODES, range: RANGE, roam: ROAM };
export const cleanMode = m => typeof m === 'string' && Object.hasOwn(MODES, m) ? m : 'team';
// エリア制圧。エリアに片方のチームだけがいる間、1秒ごとに得点が入る
export const ZONE = { stay: 45, first: 10, warn: 8, perSec: 1, up: 1.7 };

export const MATCH = {
  time: 300, countdown: 3, respawn: 3, protect: 1.5,
  regenDelay: 4, regenRate: 28, perTeam: 3,
};

// react=発見から撃つまで(秒) err=照準の誤差(rad) turn=振り向き速度(rad/s) burst=連射数 core=オーバーコアを取りに行く割合
// nade=投げる機会があったときに、グレネードを投げる割合 wary=近くに落ちたグレネードに気づく割合
// scope=CPU がのぞき込む銃で狙いを定めてから撃つまでの秒数。狙われた側が気づいて隠れる間になる
export const DIFFICULTY = {
  easy: { label: 'やさしい', react: 0.65, scope: 1.2, err: 0.085, turn: 4.0, burst: [2, 4], rest: [0.5, 1.0], nade: 0.15, wary: 0.25, core: 0.4 },
  normal: { label: 'ふつう', react: 0.38, scope: 0.8, err: 0.05, turn: 6.5, burst: [3, 6], rest: [0.3, 0.65], nade: 0.35, wary: 0.45, core: 0.75 },
  hard: { label: 'つよい', react: 0.2, scope: 0.5, err: 0.026, turn: 10, burst: [5, 9], rest: [0.15, 0.35], nade: 0.6, wary: 0.7, core: 1 },
};

// CPU が持つ銃。試合ごとに、クラスに合う中から選ぶ
export const BOT_GUNS = { esper: ['rifle', 'burst', 'sniper'], support: ['rifle', 'lmg'], assassin: ['smg', 'smg', 'scatter'], tank: ['scatter', 'lmg'] };

export const TEAM = [
  { name: 'BLUE', color: 0x38d9ff, css: '#5fe0ff' },
  { name: 'RED', color: 0xff5a3c, css: '#ff7a5c' },
];

export const BOT_NAMES = ['カイト', 'ゼロ', 'レイジ', 'ノヴァ', 'ミラ'];
