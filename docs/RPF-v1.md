# Reflectio Package Format v1

教材ZIPのルートに `manifest.json` を置きます。ディレクトリを1段余分に包まず、UTF-8のJSON・Markdown・TSXと参照されたPNGのみを収録します。[サンプルのソース](../samples/information/) と [インポート可能なZIP](../public/information.zip) を参照してください。

## ファイルとID

JSONの必須項目、型、長さ、範囲は [schemas](../schemas/) の Draft 2020-12 JSON Schema に定義されています。未知のキーはエラーです。スキーマの原本は [schema.ts](../src/rpf/schema.ts) です。ファイル間の参照やIDの整合性はCLIも使って確認してください。

| ファイル | 内容 |
| --- | --- |
| `manifest.json` | `schemaVersion: 1`、教材 `id`、3つの非負整数をドットでつないだ `version`、`title`、`language`、`accentColor`（#RRGGBB）、`worlds`、`exercises`、`exams`。任意で `description` と `cover` |
| `textbook/*.md` | ステージ本文。読み順はマニフェストのワールド順・ステージ順 |
| `checkpoints/*.json` | `questions`、任意の `passingScorePercent`（既定80）、任意の `revision`（既定 `initial`） |
| `exercises/*.json` | 演習専用の `questions` |
| `exams/*.json` | 試験 `id`、`title`、`durationMinutes`（1〜1440）、`passingScorePercent`（0〜100）、`shuffleQuestions`、`questions` |
| `components/*.tsx` | 新規GenUI。1ファイルにReact部品を1つ収録 |
| `components/*.json` | 読み込み互換用の宣言型GenUIまたは変換済みReact部品 |
| `cover.png`、`assets/**/*.png` | PNG画像。マニフェストまたはMarkdownから参照する |

ワールドには `id`、`title`、空でない `stages` を指定します。ステージには `id`、`title`、`content`、`checkpoint`、任意の `estimatedMinutes` を指定します。演習・試験がない教材はそれぞれ空配列を指定できます。各ステージには1問以上の章末問題が必要です。

IDは `^[a-z][a-z0-9-]{0,63}$` です。各ワールドID、各ステージID、各試験IDはそれぞれ教材内で一意にします。公式問題IDは章末・演習・試験を通して一意です。すべての問題に、教材内に存在する `stageId` を指定します。章末問題は所属ステージと一致させます。更新時は同じ内容に同じIDを使い、廃止したIDを別の学習内容に使い回さないでください。

## 公式問題

共通必須項目は `id`、`stageId`、`type`、Markdownの `prompt` と `explanation`、および `answer` です。`points` は1〜1000の整数（既定1）。任意で `tags` と1〜5の `difficulty` を指定できます。

| type | 固有の形式と採点 |
| --- | --- |
| `single-choice` | `options: [{id,label}, …]` と正答IDの文字列。IDが完全一致すると正解 |
| `multiple-choice` | 同じ選択肢形式と正答IDの配列。重複なしの集合で完全一致 |
| `true-false` | `answer` はJSONの `true` または `false` |
| `numeric` | 有限数の `answer` と0以上の `tolerance`。絶対誤差が許容値以下で正解。入力はNFKC正規化後に10進整数・小数・指数表記として解析 |
| `short-text` | `answer` は受理する文字列の配列。NFKC → 前後空白除去 → 連続空白を半角空白1字に → 小文字化の順で両辺を比較 |

選択肢は2〜32個です。正答が存在する選択肢を参照し、選択肢IDと正答配列のIDは重複させません。未回答は0点、部分点はありません。判定は丸める前の `獲得点 × 100 / 総配点` が合格率以上かどうかです。並べ替え、マッチング、自由記述の意味採点は未対応です。

```json
{
  "id": "practice-bit-capacity",
  "stageId": "binary",
  "type": "numeric",
  "prompt": "3ビットで表せる組み合わせは何通りですか？",
  "answer": 8,
  "tolerance": 0,
  "explanation": "各ビットが2通りなので、$2^3 = 8$ 通りです。"
}
```

## Markdown・画像・GenUI

段落、見出し、強調、リスト、引用、コードブロック、GFMテーブル、打ち消し線、画像、KaTeX数式を使えます。数式は `$…$`、別行の `$$` で囲むブロックに対応します。KaTeXはtrustを無効にし、展開回数とサイズを制限します。HTML、リンク、脚注、参照リンク、外部画像は検証エラーです。URLの自動リンク化にも注意してください。画像は `![代替テキスト](assets/figure.png)` のように教材ルート相対で指定します。

GenUIは本文中の行頭に、次の4行をこの順序で書きます。コードフェンス内は通常の例示テキストです。タイトルは180文字までです。

```text
:::interactive
src: components/binary.tsx
title: 8ビット変換器
:::
```

### React部品の制作

[サンプル](../samples/genui-react/) のように、教材内の `components/binary.tsx` に操作説明とReactコンポーネントを記述します。本文の `src` は同じ `components/binary.tsx` にします。TSXをそのままZIPに入れて、本棚の「教材を追加」から読み込めます。同じパスの拡張子だけを変えたJSONは同梱できません。

```tsx
// @description スライダーで10進数を変えて、各桁の変化を確かめましょう。
import { Playground, Slider, BitBoard, useLearningState } from '@reflectio/ui'

export default function BinaryLab() {
  const [value, setValue] = useLearningState('value', 10)
  return (
    <Playground>
      <BitBoard value={value} />
      <Slider label="10進数" min={0} max={255} value={value} onChange={setValue} />
    </Playground>
  )
}
```

CLIでZIPを作る場合はリポジトリのルートで次のコマンドを実行します。出力先は教材ディレクトリの外に置きます。

```sh
npm run pack:course -- samples/genui-react public/genui-react.zip
npm run validate -- public/genui-react.zip
```

- 1部品につき1つのTSXを使用し、既定エクスポートでReactコンポーネントを返します。利用できるモジュールは `react`、`react/jsx-runtime`、`@reflectio/ui` です。相対import、動的import、require、独自JSX設定には対応しません。先頭に `// @description` と1〜180文字の操作説明を書きます。
- TSXは各128 KiB、教材全体で2 MiBまでです。端末の検証WorkerでTypeScriptをCommonJSへ変換し、変換後のコードも131072 UTF-16コード単位以内に制限します。構文と参照は検証しますが、型の整合性や動作、安全性は保証しません。生のJSやHTMLファイルは取り込めません。
- 以前の `src: components/binary.json` を参照する制作ディレクトリは、従来どおりCLIで変換済みJSONにできます。旧ZIPもそのまま利用できます。変換済みReactからTSXに移す場合は、拡張子以外の部品パス・本文内の位置・保存キーを保つと状態を引き継げます。
- `BitBoard` は符号なし8ビットの表示用です。`Slider` は整数を返します。`useLearningState(key, initial)` は有限の数値とその設定関数を返します。キーは `^[a-z][a-z0-9_-]{0,47}$`、1配置につき最大32項目です。複数の値には別々のキーを使います。再開時の復元には教材・ステージID、参照先、本文内の配置とキーを維持してください。
- 本文を開くとすべての部品が自動起動します。実行に失敗した部品だけに「再試行」が表示されます。外部通信、個人情報の入力、採点、他の部品との直接通信は行わず、部品を起動しない場合も理解できる説明を本文に置いてください。隔離の限界は[仕様書の24.1節](SPECIFICATION.md#241-コンテンツセキュリティ)を参照してください。

### 少ないコードで操作を作る

以下はすべて `@reflectio/ui` から名前付きで読み込みます。Reactの状態管理やSVGの描画を教材ごとに書く必要はありません。

| 部品 | 渡すデータ | 学習者の操作 |
|---|---|---|
| [PointGraph](../samples/genui-react/components/growth.tsx) | `label` と `points`。各点は `{label, value}`。有限の数値を2〜100個、等間隔で表示 | グラフをタップ、スライダーをドラッグ、矢印キーで点を選択 |
| [StepPlayer](../samples/genui-react/components/double.tsx) | `steps` に `{title, body}` の配列 | 「前へ」「次へ」で処理を追う |
| [ChoiceLab](../samples/genui-react/components/ranges.tsx) | `label` と `options`。各選択肢は `{label, body}` | 条件ごとの説明や図を切り替える。採点は行わない |
| BarChart | `items` に `{label, value}` の配列。非負の値と任意の単位 `unit` | 棒の長さと数値で比較。複数の図を比較する場合は各図に全データの最大値以上の同じ `max` を渡す |
| BitLab | `<BitLab width={4} initial={3} signed />`。幅は4・8・16。保存キーの既定値は `bits` | ビットの切り替え、左右の論理シフト、反転、初期値に戻す操作。2・10・16進表示 |
| LogicGate | `<LogicGate op="XOR" />`。AND、OR、NOT、NAND、NOR、XOR、XNORに対応。保存キーの既定値は `gate` | 入力を切り替えて出力を確認 |
| Hint | 子要素に補足説明。任意の `label` | 必要なときに開閉 |

`body` には文字列や別のReact部品を渡せます。PointGraph、StepPlayer、ChoiceLabは0始まりの選択位置を自動保存します。初期位置は `initial` で指定できます。保存キー `id` の既定値は順に `point`、`step`、`choice` です。同じTSXで複数使うときは、手動の保存キーも含めて重複しないようにします。更新時も順番を維持してください。

以下の例では、点を選ぶとグラフ下の説明も変わります。

```tsx
// @description 点を選び、秒数と距離の関係を調べましょう。
import { PointGraph } from '@reflectio/ui'

export default function Distance() {
  const points = [0, 1, 2, 3].map(t => ({ label: t + '秒', value: 5 * t }))
  return <PointGraph label="進んだ距離（m）" points={points}>
    {({ value }, t) => <p>秒速5 m × {t}秒 = {value} m</p>}
  </PointGraph>
}
```

### 宣言型JSON部品（旧教材の読み込み互換用）

新規制作には上記のReact部品を使います。以下は旧教材の例です。

```json
{"type":"radix","base":2,"max":31,"initial":10,"description":"10進数を変えて、対応する2進数を読み取ります。"}
```


以下の部品は登録済みのホスト実装を使います。宣言に書けるのはスキーマのフィールドだけです。独自HTML/CSS/JS、SVG、任意のiframe、採点メッセージは受理しません。操作状態はパッケージ・ステージ・部品パス・本文内の位置ごとに保存されます。

- `radix`: 基数変換器。`base` は2〜16、`max` は1〜65535、`initial` は0〜maxの整数。`presentation: "bits"`（`base: 2`, `max: 15` 必須）で4ビットタップ表示。
- `bits`: 4/8/16ビット対話ボード（符号なし／2の補数切替、10進・2進・16進・8進同時表示、シフト・反転）。
- `formula`: 多変数シミュレーター＆SVGグラフ（`slider` / `toggle` / `choice` の操作に連動する安全な数式評価カードと、関数曲線 `function` または比較棒グラフ `bars`）。
- `stepper`: ステップ実行ビジュアライザー（コード行ハイライト、変数トレース、配列・ポインタ可視化、ノードフロー図、コマ送り／再生）。
- `logic`: 論理回路＆連動真理値表（入力0/1タップ、DAG制約付き論理ゲート評価、SVG配線ハイライト、行クリック対応の真理値表）。
- `scene3d`: 球・直方体を3D空間に配置します。回転・拡大・時間変化と平面図に対応します。
- `scene`: 円・長方形・線・矢印・文字を重ねる2D図。数式やステップで形や色を変えられます。
- `diagram`: 対話型構成図（`flow` / `layers` / `grid` レイアウト、ノード選択で詳細解説と接続ハイライト）。

### 数式と構成図を連動させる

`diagram` に `highlightFrom` を追加すると、同じステージにある `formula` の入力でノードを強調できます。端末で保持する共通の操作値は `formula` の入力です。構成図では強調表示中も各ノードの解説を開けます。

```json
{
  "source": "components/throughput.json",
  "rules": [
    { "when": "a <= 10", "nodes": ["link-a"] },
    { "when": "a >= 10", "nodes": ["link-b"] }
  ]
}
```

`source` は同じステージの本文内に1回だけ配置した `formula` または `stepper` のパスです。配置順は任意です。`formula` を参照するとき、条件式には元の部品の `controls[].id` と既存の数式演算を使い、`toggle` は1または0として扱います。各ステージで参照先、入力変数、ノードIDを検証します。条件が有限の非ゼロ値になったルールすべてが適用されます。入力が両条件を満たすと両ノードが強調されます。ルールは1〜16件、各ルールのノードは1〜16個です。

### 数式、ステップ、構成図を連動させる

「パケットが届くまで」では、回線の速度を変えると、選択中のステップの経過時間が変わります。再生やコマ送りで現在地が動きます。

1. [回線の設定](../samples/genui-flow/components/speed.json) の `formula` にスライダー `a` を置きます。
2. [送信の流れ](../samples/genui-flow/components/transmission.json) の `stepper` で `"valuesFrom": "components/speed.json"` を指定すると、各ステップの `variables` でこの入力を使えます。たとえば次の設定は中継点までの送信時間を表示します。

```json
{ "name": "経過時間", "expr": "8 / a", "unit": "ms", "decimals": 2, "changed": true }
```

各変数には従来の文字列 `value` か数式 `expr` の一方だけを指定します。`expr` には同じステージに1回だけ配置した `formula` への `valuesFrom` が必要です。式では入力変数と既存の数式演算を使えます。単位 `unit` と小数点以下の桁数 `decimals`（0〜6）は数式の場合のみ任意指定できます。有限数にならない結果は「—」で表示します。

3. [パケットの位置](../samples/genui-flow/components/position.json) の `diagram.highlightFrom` に次のように指定します。

```json
{
  "source": "components/transmission.json",
  "rules": [
    { "when": "step == 1", "nodes": ["sender"] },
    { "when": "step == 2", "nodes": ["relay"] },
    { "when": "step == 3", "nodes": ["receiver"] }
  ]
}
```

`stepper` から参照できる変数は画面と同じ1始まりの `step` だけです。現在地の解説は自動で切り替わります。利用者が地点を選んだ後は、その解説を開いたまま現在地だけが移ります。入力値、ステップ位置、手動で選んだ地点は個別に保存し、再開時に計算結果と強調表示を復元します。

サンプルの [教材ソース](../samples/genui-flow/) は、「本棚」の「教材を追加」から [genui-flow.zip](../public/genui-flow.zip) を読み込むと試せます。

### 自由に配置する2D図

`scene` は左上を原点に右へ320、下へ180の座標系を使います。`layers` は1〜48個で、配列の後ろほど手前に描きます。次は `a` が0〜100のスライダーで、円の位置と色が変わる例です。

```json
{
  "type": "scene",
  "description": "値を大きくすると円が右に動き、青から赤に変わります。",
  "valuesFrom": "components/input.json",
  "layers": [
    { "kind": "line", "x": 30, "y": 80, "toX": 290, "toY": 80, "arrow": true },
    { "kind": "circle", "x": "30 + 2.6*a", "y": 80, "radius": 16, "color": ["2.55*a", 0, "255-2.55*a"] },
    { "kind": "text", "x": 160, "y": 130, "text": "位置", "value": "a" },
    { "kind": "text", "x": 160, "y": 154, "text": "折り返し地点", "when": "a == 50" }
  ]
}
```

`valuesFrom` は同じステージに1回置いた `formula`（入力ID）または `stepper`（1始まりの `step`）を参照します。省略すると変数を使わない図になります。参照元の入力値は読み取り専用です。図の操作点や再生位置は別に記録します。

| kind | x, y の意味 | 追加項目 |
| --- | --- | --- |
| circle | 中心 | 半径 `radius` |
| rect | 左上 | `width`, `height`、任意の角半径 `corner`（0〜32） |
| line | 始点 | 終点 `toX`, `toY`、任意の線幅 `stroke`（1〜12）と終点の矢印 `arrow`（真偽値） |
| text | 文字の基準点 | `text`（60字以内）。任意で `value`（末尾に表示する数式）、`decimals`（0〜6）、`size`（12〜32）、`align`（start / middle / end、既定 middle） |

- 座標・半径・幅・高さは数値または数式文字列です。描画時に座標を±4096、寸法を0〜4096に制限します。有限数にならない図形は省き、文字の計算結果が有限数にならない場合は「—」を表示します。
- 全層で任意の `when` に式を書けます。結果が有限かつ非ゼロのときだけ表示します。
- `color` はテーマ色（ink / accent / muted / soft / paper / on-accent）、#RRGGBB、または数値・式3個のRGB配列です。RGBは各成分を0〜255の整数に丸めます。
- 色や位置だけに依存せず、`description` と `text` で図の意味や現在の値を伝えてください。表示中の文字は読み上げにも使います。独自のSVGやスクリプトは使用できません。

[光の三原色・単位円・スタックのソース](../samples/genui-scenes/) と [教材ZIP](../public/genui-scenes.zip) を参照してください。

### ドラッグと連続再生

`scene` には操作点 `handle` を1個追加できます。次の例では点を動かすと線の終点が移り、再生すると小さな円が線をたどります。

```json
{
  "type": "scene",
  "description": "緑の点を動かして、再生時の軌道を変えます。",
  "handle": { "label": "終点", "x": 250, "y": 40, "axis": "xy" },
  "timeline": { "seconds": 4, "loop": true },
  "layers": [
    { "kind": "line", "x": 20, "y": 90, "toX": "dragX", "toY": "dragY" },
    { "kind": "circle", "x": "20+(dragX-20)*t", "y": "90+(dragY-90)*t", "radius": 6, "color": "#E07732" }
  ]
}
```

- 操作点は自動で描かれます。初期値と移動範囲は `x` が12〜308、`y` が12〜168です。軸は `x`、`y`、`xy`（既定）から選びます。矢印キーで1、Shiftを押しながらで10ずつ動かせます。
- `scene` と `scene3d` は任意の `timeline` に対応します。`seconds` は1〜120秒、`loop` は既定で false です。変数 `t` は開始時0、終了時1を表します。繰り返し時は末尾から先頭へ戻ります。
- 再生は利用者が開始します。スライダーだけでも各時点を確認できます。画面外やバックグラウンドでは再生を止め、再開時は停止状態で表示します。入力と連動させる際は、有効な `dragX`、`dragY`、`t` と同名の入力を避けてください。

### 3D図

`scene3d` には1〜32個の物体を置けます。以下は直方体の上で球が水平に往復する例です。

```json
{
  "type": "scene3d",
  "description": "球が左右に動きます。左右にドラッグして別の角度から見てみましょう。",
  "timeline": { "seconds": 6, "loop": true },
  "objects": [
    { "kind": "box", "label": "台", "x": 0, "y": -15, "z": 0, "width": 150, "height": 10, "depth": 60, "color": "#548974" },
    { "kind": "sphere", "label": "球", "x": "55*sin(2*PI*t)", "y": 0, "z": 0, "radius": 10, "color": "#E28A3D" }
  ]
}
```

中心を原点に、正面から見て右がX、上がY、手前がZの正方向です。物体ごとに `label`、中心の `x,y,z`、`color`（#RRGGBB またはRGB配列）と形状に応じた寸法を指定します。`wireframe: true` でワイヤーフレームにできます。座標・寸法・RGB成分は数値または式です。描画時に中心座標を±100、各辺と直径を最大200に制限します。寸法が0以下、または計算結果が有限数にならない物体は表示しません。`valuesFrom` の参照規則は2D図と共通です。

3Dでは左右のドラッグと回転・高さ・倍率のスライダーで視点を調整できます。WebGLが使えない場合は正面図に切り替わります。奥行き方向に重なる物体がある場合は、座標一覧や本文からも課題を解けるようにします。外部モデル、画像、シェーダーや実行コードは指定できません。

3D物体に同じシーン内で一意の `id` を付けると、3D図のタップや「部品」リストから選べます。解説を書きたい場合は `id` と `detail`（1〜600字）を指定します。選択した部品は輪郭で示し、平面図でもリストで解説を開けます。選択はIDで保存するので、教材の更新で物体を並べ替えても同じIDで再開できます。

[サンプル教材 v1.2.0](../public/genui-scenes.zip) では、処理を担当する部品を調べる [CPUの命令サイクル](../samples/genui-scenes/components/cpu-space.json) を試せます。

## ZIP検証と上限

すべてのパス要素は小文字ASCII英数字、ハイフン、アンダースコアで構成し、ファイルの末尾に拡張子を1つ付けます。パス全体は200文字以内です。絶対パス、ドライブ名、バックスラッシュ、空要素、ドット要素、別名・大小文字違いによる正規化の曖昧さを排除します。ディレクトリ項目を含むZIP32のStore、Deflateに対応します。ローカルヘッダにサイズとCRCが必要です。暗号化、ZIP64、分割、後置データ記述子、シンボリックリンクは対象外です。OSのメタデータや未参照のファイルを同梱しないでください。

| 検査項目 | 上限 |
| --- | --- |
| ZIPサイズ / 展開合計 / 1エントリ | 16 MiB / 48 MiB / 4 MiB |
| エントリ数 / パッケージ内のステージ / 公式問題 | 1024 / 300 / 3500 |
| 1ファイルの展開量 | 圧縮サイズの200倍と1024バイトの大きい方まで |
| 1つのMarkdown本文 / JSON | 64 KiB / 1 MiB |
| PNG | 幅・高さ各2048px、教材合計16 Miピクセルまで。非インターレースの静止PNGの必須チャンクと PLTE、tRNS、sRGB、gAMA、pHYs、cHRM を許可 |
| ブラウザの検証時間 | 1回30秒 |

検証はディレクトリ、ローカルヘッダ、格納範囲、CRC、宣言サイズ、実際の展開量を照合します。続いて全参照、JSON Schema相当の制約、問題ID、Markdown、メディアを確認します。プレビューの承認まで教材を保存しません。

本棚で検証に失敗すると、最初に検出した問題のファイルや項目、特定できる場合は行・列を表示します。「修正プロンプトをコピー」で、診断と修正条件をコピーできます。教材ZIPや学習履歴は自動送信されません。本文を開いた後でReact部品の実行に失敗した場合も、対象のファイル名を含む修正プロンプトを利用できます。

CLIは成功で終了コード0、失敗で1です。主なエラーは `[ZIP]`（構造・容量・パス）、`[SCHEMA]`（フィールド）、`[DUPLICATE]`、`[REFERENCE]`、`[TYPE]`、`[SIZE]`、`[TEXT]`、`[JSON]`、`[MARKDOWN]`、`[TSX]`、`[DIRECTIVE]`、`[ASSET]`、`[UNUSED]` です。

## 更新

同じ教材IDをインポートすると変更・削除・追加されたIDを表示します。採点に関わる設問、選択肢、正答、許容誤差、配点、所属ステージを利用して習熟度を識別します。解説の訂正だけなら習熟度はそのままです。ステージ攻略を再評価したい場合は、章末ファイルの `revision` を新しい安定IDに変えます。過去の合格記録と受験結果はセッションの固定スナップショットに残ります。


### 基数変換レッスンの拡張

章末問題JSONでは任意の `"feedback": "immediate"` を指定できる。各問で回答を確定して解説を確認し、すべての回答が確定すると結果を表示する。省略した旧教材では提出後に解説を表示する。宣言的な `radix` 部品で `presentation: "bits"`、`base: 2`、`max: 15` を指定すると、4個のビットをタップして合計を確認できる。
