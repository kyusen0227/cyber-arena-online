// ステージ「雨上がりの駅前」。当たり判定用の箱だけを持つ（見た目は world.js）。
// 180度の点対称なので、両チームの条件は同じになる。
export const BOUNDS = { x: 25, z: 38 };

export function buildMap() {
  const solids = [];
  // y は箱の底面
  const add = (k, w, h, d, x, y, z) =>
    solids.push({ k, w, h, d, x, y: y + h / 2, z,
      x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2 });
  const sym = (k, w, h, d, x, y, z) => { add(k, w, h, d, x, y, z); add(k, w, h, d, -x, y, -z); };

  // 外周
  sym('bound', 2, 40, BOUNDS.z * 2 + 4, BOUNDS.x + 1, 0, 0);
  sym('bound', BOUNDS.x * 2 + 4, 40, 2, 0, 0, BOUNDS.z + 1);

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

  const spawns = [[], []];
  for (const x of [-9, -5.5, -2, 2, 5.5, 9]) {
    spawns[0].push({ x, y: 0, z: 35, yaw: 0 });
    spawns[1].push({ x: -x, y: 0, z: -35, yaw: Math.PI });
  }
  // CPU が見回る地点
  const points = [[0, 3, 3], [0, 3, -3], [22, 3, 0], [-22, 3, 0], [22, 3, 12], [-22, 3, -12],
    [12, 3, 0], [-12, 3, 0], [0, 0, 0], [8, 0, 9], [-8, 0, -9], [-8, 0, 14], [8, 0, -14],
    [17, 0, 17], [-17, 0, -17], [0, 0, 19], [0, 0, -19], [22, 0, 3], [-22, 0, -3]]
    .map(([x, y, z]) => ({ x, y, z }));
  return { solids, spawns, points };
}
