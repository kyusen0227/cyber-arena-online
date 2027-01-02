// ゲームの数値はすべてここに集約する
export const VERSION = 'v6.31';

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
export const RULES = { ...MODES, range: RANGE };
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
