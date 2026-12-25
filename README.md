# Law Type Packing

日本国憲法や民法などの条文を、円の形に組む p5.js スケッチ

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![p5.js](https://img.shields.io/badge/p5.js-1.x-ED225D?logo=p5dotjs&logoColor=white)
![React](https://img.shields.io/badge/React-18-20232A?logo=react)

| 改行                          | パッキング                              |
| ----------------------------- | --------------------------------------- |
| ![改行](docs/lines.jpg)       | ![パッキング](docs/packing.jpg)         |

## 目次

1. [概要](#1-概要)
2. [仕組み](#2-仕組み)
3. [構造](#3-構造)
4. [実行方法](#4-実行方法)
5. [操作](#5-操作)
6. [書き出し](#6-書き出し)

## 1. 概要

プログラムのソースコードを図形の形に改行した T シャツのデザインを、法律の条文で作る

- 改行: 条文を一字も欠かさず、円の輪郭に沿って改行する。横書きと縦書きがある
- パッキング: 条文の順に、大きい文字から円の中へ詰める。「口」の中のように線で閉じた部分 (カウンター) は、初期設定では空けておく
- 色分け: ソースコードの構文の色分けのように、条番号・主体 (国民、国会など)・規範 (してはならない、保障するなど) の色を変える
- 範囲: 憲法は全文、前文、各章から、民法や刑法などは主な条から選べる
- マウス: カーソルの近くの文字が押しのけられ、離れると弾みながら元の位置に戻る。クリックすると、その場所から文字が飛び散る

## 2. 仕組み

- 改行: 全文字がちょうど収まる行数を二分探索で求め、弦の長さに比例して文字を配る。行頭の句読点は禁則処理で避ける
- パッキング: 文字の形を格子に写し、重ならない位置を探す。結果はシード値だけで決まる
- 描画: p5.js 1.x、画面: React / Jotai / Tailwind CSS、動画: WebCodecs + mp4-muxer

条文は [e-Gov 法令検索](https://laws.e-gov.go.jp/) の API から取得し、`src/data/laws.json` に保存している。使う法令と条は `scripts/fetch-law.mjs` の `LAWS` で決め、`pnpm law` で取得し直す

書体は Google Fonts から読み込む Shippori Mincho、Noto Sans JP、Zen Maru Gothic、DotGothic16 で、いずれも [SIL Open Font License 1.1](https://github.com/google/fonts/tree/main/ofl) で配布されている

## 3. 構造

```text
law-type-packing/
├── docs/                       - README の画像
├── output/                     - 書き出したファイルの置き場 (Git 管理外)
├── scripts/
│   └── fetch-law.mjs           - 条文を取得して JSON に変換
└── src/
    ├── constants/
    │   ├── controls.ts         - 操作パネルの項目、範囲、説明
    │   ├── palettes.ts
    │   └── parameters.ts       - 初期値と定数
    ├── core/
    │   ├── lawText.ts          - 条文を役割付きの文字の列にする
    │   ├── lineLayout.ts       - 円に沿った改行
    │   ├── packingLayout.ts    - 文字のパッキング
    │   ├── glyphRasterizer.ts  - 文字の形を格子に写す
    │   ├── glyphRenderer.ts    - 文字とざらつきの描画、SVG
    │   ├── lawSketch.ts        - p5 のインスタンスと時刻の管理
    │   ├── timeline.ts         - 録画フレームと時刻の対応
    │   ├── pointerField.ts     - カーソルとクリックによる文字の動き
    │   ├── palette.ts          - 背景に埋もれない配色
    │   ├── randomizer.ts
    │   ├── history.ts
    │   ├── config.ts           - JSON と書き出しサイズ
    │   ├── fontLoader.ts
    │   └── recorder.ts
    ├── data/                   - 条文
    ├── components/
    ├── hooks/
    ├── state/
    ├── types/
    └── utils/
```

## 4. 実行方法

| コマンド       | 実行内容                       |
| -------------- | ------------------------------ |
| `pnpm install` | パッケージのインストール       |
| `pnpm dev`     | 開発サーバーの起動             |
| `pnpm build`   | 型チェックとビルド             |
| `pnpm test`    | テスト                         |
| `pnpm check`   | 静的解析とフォーマットの確認   |
| `pnpm format`  | フォーマット                   |
| `pnpm knip`    | 未使用コードの検出             |
| `pnpm law`     | 条文を e-Gov から取得し直す    |

## 5. 操作

| キー        | 動作                 |
| ----------- | -------------------- |
| `Space`     | ランダム実行         |
| `H`         | パネルの開閉         |
| `Z` / `Y`   | 元に戻す / やり直す  |
| `R` / `S`   | 録画の開始 / 停止    |
| `P`         | 画像を保存           |
| `D`         | デバッグ表示         |

パネルは 12 秒操作しないと閉じる。画面の左端にカーソルを寄せると開く

## 6. 書き出し

| 形式 | 内容                                                                 |
| ---- | -------------------------------------------------------------------- |
| JPG  | 縦横とも 1980px 以上。同じ名前の JSON も保存する                     |
| MP4  | 60fps。JSON には録画を始めたときの状態を保存する                     |
| SVG  | 文字は文字データのまま。同じ書体のない環境では、別の書体で表示される |
| JSON | 読み込むと同じ絵を再現する                                           |
