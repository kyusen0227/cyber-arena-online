// ステージの形。当たり判定用の箱だけを持つ（見た目は world.js と stage-sea.js）。
// どのステージも180度の点対称なので、両チームの条件は同じになる。
export const STAGES = {
  station: { label: '雨上がりの駅前', short: '駅前', bounds: { x: 25, z: 38 }, build: station },
  sea: { label: '真昼の海上基地', short: '海上基地', bounds: { x: 28, z: 33 }, build: sea },
};
export const cleanStage = s => typeof s === 'string' && Object.hasOwn(STAGES, s) ? s : 'station';
export const nextStage = s => { const k = Object.keys(STAGES); return k[(k.indexOf(s) + 1) % k.length]; };

export function buildMap(id) {
  const stage = cleanStage(id), { bounds, build } = STAGES[stage], solids = [];
  // y は箱の底面
  const add = (k, w, h, d, x, y, z) =>
    solids.push({ k, w, h, d, x, y: y + h / 2, z,
      x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2 });
  const sym = (k, w, h, d, x, y, z) => { add(k, w, h, d, x, y, z); add(k, w, h, d, -x, y, -z); };

  // 外周
  sym('bound', 2, 40, bounds.z * 2 + 4, bounds.x + 1, 0, 0);
  sym('bound', bounds.x * 2 + 4, 40, 2, 0, 0, bounds.z + 1);

  const { starts, lineZ, points, mech, zones } = build(add, sym, solids), spawns = [[], []], line = [[], []];
  for (const [x, z, yaw] of starts) {
    spawns[0].push({ x, y: 0, z, yaw });
    spawns[1].push({ x: -x, y: 0, z: -z, yaw: yaw + Math.PI });
  }
  for (const x of [-9, -5.5, 5.5, 9]) { line[0].push({ x, y: 0, z: lineZ, yaw: 0 }); line[1].push({ x: -x, y: 0, z: -lineZ, yaw: Math.PI }); } // 試合の始まりに並ぶ、見晴らしのよい列
  return { stage, bounds, solids, spawns, line, mech, zones: zones.map(([x, y, z, r]) => ({ x, y, z, r })), points: points.map(([x, y, z]) => ({ x, y, z })) };
}

// 長い通りと、中央の高台、左右の歩道橋
function station(add, sym) {
  // 中央の高台。下はトンネルとして通り抜けできる
  sym('plinth', 12, 2.6, 3, 0, 0, 3.5);
  add('slab', 12, 0.4, 10, 0, 2.6, 0);
  add('core', 1.8, 1.1, 1.8, 0, 3, 0);
  for (let i = 0; i < 6; i++) sym('stair', 4, 0.5 * (i + 1), 1, -3, 0, 10.5 - i);
  sym('rail', 5, 1, 0.14, 3, 3, 4.9);

  // 左右の歩道橋と、中央へ渡る橋
  for (const s of [-1, 1]) {
    add('slab', 6, 0.4, 32, s * 22, 2.6, 0);
    add('slab', 13, 0.4, 4, s * 12.5, 2.6, 0);
    for (const z of [-15, -5, 5, 15]) add('post', 0.6, 2.6, 0.6, s * 19.5, 0, z);
    for (const z of [-1.93, 1.93]) add('rail', 8, 1, 0.14, s * 12.5, 3, z);
    for (const z of [-11.5, 11.5]) add('rail', 0.14, 1, 8, s * 19.07, 3, z);
    for (const e of [-1, 1])
      for (let i = 0; i < 6; i++) add('stair', 4, 0.5 * (i + 1), 1, s * 22, 0, e * (21.5 - i));
  }
  sym('crateS', 1.2, 1.2, 1.2, 23.6, 3, 7);
  sym('crateS', 1.2, 1.2, 1.2, 20.6, 3, -8);

  // 地上の遮蔽物
  sym('vending', 2.6, 2.1, 0.9, -12, 0, 9);
  sym('crate', 2.2, 2.2, 2.2, 11, 0, 12);
  sym('crateS', 1.2, 1.2, 1.2, 12.8, 0, 12.4);
  sym('container', 6.4, 2.7, 2.6, -12, 0, 20);
  sym('containerZ', 2.6, 2.7, 6.4, 13, 0, 23);
  sym('barrier', 4, 1.1, 0.6, 3, 0, 16);
  sym('barrier', 4, 1.1, 0.6, -4, 0, 25);
  sym('car', 4.6, 1.35, 2, 4, 0, 21);
  sym('planter', 3, 0.9, 3, 13, 0, 5.5);
  sym('kiosk', 3, 2.8, 2.4, -14, 0, 28);
  sym('wall', 9, 2.8, 0.6, 0, 0, 31.5);
  sym('wall', 0.6, 2.8, 4, 17, 0, 30);

  // starts: 復帰の場所 [x, z, 向き]。相手から見えにくい物かげだけを使う
  // points は CPU が見回る地点
  // zones: エリア制圧の範囲 [x, 床, z, 半径]。この順に移る。両チームからの距離がほぼ同じ場所だけを使う
  // mech: オーバーコアの場所。y=床 r=届く距離 top=浮かぶ高さ
  return { lineZ: 35, starts: [[-14.5, 34.5, -0.5], [-11, 33.5, -0.25], [-1.8, 35, 0.85], [1.8, 35, -0.85], [14.5, 34.5, 0.35], [14.5, 31, 0.35]], mech: { x: 0, y: 3, z: 0, r: 2.1, top: 6.1 }, zones: [[0, 3, 0, 4.6], [14, 0, 0, 4.2], [-22, 3, 0, 4.2], [22, 3, 0, 4.2], [-14, 0, 0, 4.2]], points: [[0, 3, 3], [0, 3, -3], [22, 3, 0], [-22, 3, 0], [22, 3, 12], [-22, 3, -12],
    [12, 3, 0], [-12, 3, 0], [0, 0, 0], [8, 0, 9], [-8, 0, -9], [-8, 0, 14], [8, 0, -14],
    [17, 0, 17], [-17, 0, -17], [0, 0, 19], [0, 0, -19], [22, 0, 3], [-22, 0, -3]] };
}

// 広いヘリポートを、室内のある制御棟とコンテナ置き場で挟む
function sea(add, sym, solids) {
  for (const b of solids) b.air = true; // 外周の先は海。弾の跡を付けない

  // ヘリポートと、中央の塔
  add('pad', 16, 1, 16, 0, 0, 0);
  for (const s of [-1, 1]) { add('step', 16, 0.5, 1, 0, 0, s * 8.5); add('step', 1, 0.5, 16, s * 8.5, 0, 0); }
  add('tower', 3.2, 3.4, 3.2, 0, 1, 0);
  sym('cover', 3.2, 1.1, 0.7, 3.4, 1, 5.6);

  // 制御棟。1階は部屋、屋上は橋でヘリポートにつながる
  sym('hwall', 6.5, 3, 0.4, -24.75, 0, 13.8); sym('hwall', 2.5, 3, 0.4, -17.25, 0, 13.8);
  sym('hwall', 2, 3, 0.4, -27, 0, 2.2); sym('hwall', 7, 3, 0.4, -19.5, 0, 2.2);
  sym('hwall', 0.4, 3, 4.1, -16.2, 0, 4.45); sym('hwall', 0.4, 3, 4.1, -16.2, 0, 11.55);
  sym('sill', 0.4, 1, 11.2, -27.8, 0, 8);
  sym('roof', 12, 0.4, 12, -22, 3, 8);
  sym('hwall', 0.4, 3, 3.4, -21, 0, 9.9);
  sym('desk', 2.6, 1.1, 1.1, -22.6, 0, 6.2);
  sym('crateS', 1.2, 1.2, 1.2, -18, 0, 11.6);
  for (let i = 0; i < 7; i++) sym('stair', 3, 3.4 * (i + 1) / 7, 1, -26.5, 0, 20.5 - i);
  sym('lowwall', 8, 0.9, 0.3, -21, 3.4, 2.15);
  sym('lowwall', 0.3, 0.9, 4.6, -16.15, 3.4, 11);
  sym('ac', 2.6, 1.4, 1.8, -21.5, 3.4, 8.6);
  sym('bridge', 11, 0.4, 3, -10.5, 3, 6.5);
  sym('rail', 11, 1, 0.14, -10.5, 3.4, 7.93);
  sym('rail', 8, 1, 0.14, -12, 3.4, 5.07);
  sym('post', 0.5, 3, 0.5, -12, 0, 7.6);
  for (let i = 0; i < 4; i++) sym('pstair', 3, 0.48 * (i + 1), 1, -6.5, 1, 1.5 + i);

  // コンテナ置き場
  sym('container', 6.4, 2.7, 2.6, 20.5, 0, 5);
  sym('containerZ', 2.6, 2.7, 6.4, 13.6, 0, 10.5);
  sym('container', 6.4, 2.7, 2.6, 20.5, 0, 12.5);
  sym('container', 6.4, 2.7, 2.6, 20.5, 2.7, 12.5);
  sym('containerZ', 2.6, 2.7, 6.4, 25.6, 0, 19);
  sym('crate', 2.2, 2.2, 2.2, 24.6, 0, 8.8);
  sym('crateS', 1.2, 1.2, 1.2, 17.6, 0, 8.6);
  sym('crate', 2.2, 2.2, 2.2, 17.4, 0, 18.2);

  // 出撃地点とヘリポートの間
  sym('tank', 3.2, 2.6, 3.2, -18.5, 0, 19);
  sym('barrier', 4, 1.1, 0.6, -11.5, 0, 14);
  sym('solar', 5, 1.3, 1.6, -3.5, 0, 14.5);
  sym('barrier', 4, 1.1, 0.6, 5.5, 0, 13);
  sym('boat', 5.4, 1.5, 2.2, 9, 0, 19.5);
  sym('planter', 3, 0.9, 1.6, -9.5, 0, 20.5);
  sym('wall', 8, 2.7, 0.6, -0.5, 0, 24.5);
  sym('wall', 0.6, 2.7, 4, -14, 0, 26);
  sym('wall', 0.6, 2.7, 4, 15, 0, 26);

  return { lineZ: 30.5, starts: [[-24.5, 25.5, -0.2], [-2.8, 27.6, 0.75], [-0.5, 30, 0.8], [2, 27.6, -0.75], [20.5, 27.5, 0.3], [24, 25, 0.25]], mech: { x: 0, y: 1, z: 0, r: 3, top: 6.3 }, zones: [[0, 1, 0, 5.4], [-18, 0, -1, 4], [18, 0, 1, 4]], points: [[0, 1, 4], [0, 1, -4], [4, 1, 0], [-4, 1, 0], [-23.5, 0, 4], [23.5, 0, -4], [-19, 0, 8], [19, 0, -8],
    [-19, 3.4, 5], [19, 3.4, -5], [-25, 3.4, 11], [25, 3.4, -11], [-10, 3.4, 6.5], [10, 3.4, -6.5], [17, 0, 15], [-17, 0, -15], [10.5, 0, 4], [-10.5, 0, -4],
    [22, 0, 8.6], [-22, 0, -8.6], [0, 0, 18], [0, 0, -18], [-22.5, 0, 17], [22.5, 0, -17], [26.5, 0, 2], [-26.5, 0, -2]] };
}
