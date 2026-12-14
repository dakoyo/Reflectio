# Reflectio Package Format v1

教材ZIPのルートに `manifest.json` を置きます。ディレクトリを1段余分に包まず、UTF-8のJSON・Markdownと参照されたPNGのみを収録します。[サンプルのソース](../samples/information/) と [インポート可能なZIP](../public/information.zip) を参照してください。

## ファイルとID

JSONの必須項目、型、長さ、範囲は [schemas](../schemas/) の Draft 2020-12 JSON Schema に定義されています。未知のキーはエラーです。スキーマの原本は [schema.ts](../src/rpf/schema.ts) です。ファイル間の参照やIDの整合性はCLIも使って確認してください。

| ファイル | 内容 |
| --- | --- |
| `manifest.json` | `schemaVersion: 1`、教材 `id`、3つの非負整数をドットでつないだ `version`、`title`、`language`、`accentColor`（#RRGGBB）、`worlds`、`exercises`、`exams`。任意で `description` と `cover` |
| `textbook/*.md` | ステージ本文。読み順はマニフェストのワールド順・ステージ順 |
| `checkpoints/*.json` | `questions`、任意の `passingScorePercent`（既定80）、任意の `revision`（既定 `initial`） |
| `exercises/*.json` | 演習専用の `questions` |
| `exams/*.json` | 試験 `id`、`title`、`durationMinutes`（1〜1440）、`passingScorePercent`（0〜100）、`shuffleQuestions`、`questions` |
| `components/*.json` | 後述する宣言型GenUI |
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
src: components/radix.json
title: 2進数変換シミュレーター
:::
```

```json
{"type":"radix","base":2,"max":31,"initial":10,"description":"10進数を変えて、対応する2進数を読み取ります。"}
```

v1実装の操作部品は基数変換器です。`base` は2〜16、`max` は1〜65535、`initial` は0〜maxの整数です。`description` は表示するプレーンテキストです。ホストが用意した描画コードを隔離フレームで実行し、パッケージ・ステージ・部品パス・本文内の位置ごとにスライダー値を保存します。宣言に書けるのはスキーマのフィールドだけです。独自HTML/CSS/JS、SVG、任意のiframe、採点メッセージは受理しません。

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

CLIは成功で終了コード0、失敗で1です。主なエラーは `[ZIP]`（構造・容量・パス）、`[SCHEMA]`（フィールド）、`[DUPLICATE]`、`[REFERENCE]`、`[TYPE]`、`[SIZE]`、`[TEXT]`、`[JSON]`、`[MARKDOWN]`、`[DIRECTIVE]`、`[ASSET]`、`[UNUSED]` です。

## 更新

同じ教材IDをインポートすると変更・削除・追加されたIDを表示します。採点に関わる設問、選択肢、正答、許容誤差、配点、所属ステージを利用して習熟度を識別します。解説の訂正だけなら習熟度はそのままです。ステージ攻略を再評価したい場合は、章末ファイルの `revision` を新しい安定IDに変えます。過去の合格記録と受験結果はセッションの固定スナップショットに残ります。


### 基数変換レッスンの拡張

章末問題JSONでは任意の `"feedback": "immediate"` を指定できる。各問で回答を確定して解説を確認し、すべての回答が確定すると結果を表示する。省略した旧教材では提出後に解説を表示する。宣言的な `radix` 部品で `presentation: "bits"`、`base: 2`、`max: 15` を指定すると、4個のビットをタップして合計を確認できる。
