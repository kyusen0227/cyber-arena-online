# CYBER ARENA NEXT

CYBER ARENA ONLINE の新版（開発中）。現行版とは独立していて、ビルドなしでそのまま動きます。

- 遊べる内容: ステージ1つ「雨上がりの駅前」、武器4つ、スキルの違うクラス4つ、CPU との3対3
- まだないもの: オンライン対戦、メック、ほかのステージ

## 動かし方

キャラクターは1つ上の `models.js` を読み込むので、リポジトリの一番上でサーバーを立てます。

    python3 -m http.server 8000

`http://localhost:8000/next/` を開きます。`?debug` を付けると、コンソールの `__ca` から試合の状態を見られます。

## テスト

    cd next && npm test

地形、移動、武器、スキルと、CPU だけの試合が最後まで進むことを画面なしで確かめます。

## ファイルの役割

| ファイル | 役割 |
|---|---|
| `src/config.js` | 速さ、武器、クラス、スキル、勝利条件、CPU の強さなどの数値 |
| `src/map-data.js` | ステージの当たり判定と湧き地点 |
| `src/sim.js` `physics.js` `nav.js` `bots.js` | 試合の計算。画面や音に依存しない |
| `src/world.js` `textures.js` | ステージの見た目 |
| `src/weapon.js` `characters.js` `fx.js` `post.js` | 銃、キャラクター、効果、画質 |
| `src/audio.js` `input.js` `hud.js` `main.js` | 音、操作、画面表示、全体のまとめ |

`sim.js` は入力を受けて計算し、結果を `emit()` で知らせるだけです。オンライン対戦では、これをホスト側で動かす想定です。
