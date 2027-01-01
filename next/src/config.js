// ゲームの数値はすべてここに集約する
export const VERSION = 'next-0.1';

export const MOVE = {
  walk: 7.2, sprint: 10, adsMul: 0.55, crouchMul: 0.5,
  jump: 6.6, gravity: 18, step: 0.55,
  slideSpeed: 14.5, slideTime: 0.55, slideCd: 1.2,
  radius: 0.4, height: 1.8, crouchHeight: 1.15,
  eye: 1.6, crouchEye: 1.0, slideEye: 0.9,
};

export const RIFLE = {
  name: 'CR-7 RIFLE', mag: 30, interval: 0.098, reload: 1.9,
  body: 17, head: 32, range: 120,
  spreadHip: 0.018, spreadAds: 0.0022, spreadMove: 0.016, spreadAir: 0.03,
  bloom: 0.0035, bloomMax: 0.022,
  kickPitch: 0.0085, kickYaw: 0.0045, adsFov: 50,
};

export const MATCH = {
  target: 20, time: 300, countdown: 3, respawn: 3, protect: 1.5,
  hp: 100, regenDelay: 4, regenRate: 28, perTeam: 3,
};

// react=発見から撃つまで(秒) err=照準の誤差(rad) turn=振り向き速度(rad/s) burst=連射数
export const DIFFICULTY = {
  easy: { label: 'やさしい', react: 0.65, err: 0.085, turn: 4.0, burst: [2, 4], rest: [0.5, 1.0] },
  normal: { label: 'ふつう', react: 0.38, err: 0.05, turn: 6.5, burst: [3, 6], rest: [0.3, 0.65] },
  hard: { label: 'つよい', react: 0.2, err: 0.026, turn: 10, burst: [5, 9], rest: [0.15, 0.35] },
};

export const TEAM = [
  { name: 'BLUE', color: 0x38d9ff, css: '#5fe0ff' },
  { name: 'RED', color: 0xff5a3c, css: '#ff7a5c' },
];

export const BOT_NAMES = ['カイト', 'ゼロ', 'レイジ', 'ノヴァ', 'ミラ'];
