export function buildCoursePrompt({
  topic,
  instructions,
}: {
  topic: string
  instructions?: string
}): string {
  const cleanTopic = topic.trim()
  const cleanInstructions = instructions?.trim()

  const lines = [
    'Reflectio（RPF v1）形式の学習教材ZIPを作成してください。',
    '',
    '## 教材の内容',
    cleanTopic,
  ]

  if (cleanInstructions) {
    lines.push('', '## 追加の指示', cleanInstructions)
  }

  lines.push(
    '',
    '## パッケージ仕様（RPF v1）',
    '- ZIPのルート直下に `manifest.json` を置く（余分な親ディレクトリを作らない・未参照ファイルやOSメタデータを含めない）。',
    '- UTF-8、ローカルヘッダにCRCとサイズを明示する ZIP32（Store/Deflate）で作成する（暗号化・ZIP64・Data Descriptor（フラグbit 3）・シンボリックリンクは不可）。',
    '- すべてのファイルパスは小文字ASCII英数字・ハイフン・アンダースコアと拡張子1つのみ、200文字以内（例: `textbook/stage1.md`。大文字や `v1.0.json` のような複数ドットは不可）。',
    '- `content` / `checkpoint` / `exercises` / `exams` に指定するファイルパスは教材全体で重複させない。',
    '- すべてのID（コース・ワールド・ステージ・試験・問題・`revision`・選択肢 `options[].id`）は `^[a-z][a-z0-9-]{0,63}$` を満たす（`"A"` などの大文字や `"1"` などの数字始まりは不可。選択肢IDは `"a"`, `"b"`, `"c"`, `"d"` 等を使う）。未知のキーは厳禁。',
    '- `worlds[].id`・`stages[].id`（全ワールド横断）・`exams[].id`・`questions[].id`（章末・演習・試験すべて横断）・問題内の `options[].id` と `multiple-choice` の `answer` はそれぞれ重複不可。',
    '- 文字数上限: 各種 `title`・`options[].label`・`tags` 要素・`component.description`・`short-text` 要素は 1〜180文字、`manifest.description` は 1200文字以内、`prompt` / `explanation` は 1〜12,000文字。',
    '- サイズ・件数上限: ZIP 16 MiB / 展開合計 48 MiB / 1ファイル 4 MiB / 展開倍率 200倍（最小1024B） / エントリ 1024 / 1 Markdown 64 KiB（空不可） / 1 JSON 1 MiB / `worlds` 1〜32 / 各 `stages` 1〜100（合計 300以下） / `exercises`・`exams` 各100ファイル以下 / 各ファイルの `questions` 1〜500問（合計 3,500問以下）。',
    '',
    '### manifest.json',
    '- 必須: `schemaVersion`: `1`、`id`、`version`（`"1.0.0"` のような3つの非負整数）、`title`、`language`: `"ja"`、`accentColor`: `"#RRGGBB"`',
    '- 任意: `description`（1200文字以内）、`cover`（`"cover.png"` または `"assets/...png"`）',
    '- `worlds`: `[{ "id", "title", "stages": [{ "id", "title", "content": "textbook/...", "checkpoint": "checkpoints/...", "estimatedMinutes": 5 }] }]`（`estimatedMinutes` は任意・1〜1440の整数）',
    '- `exercises`: 演習JSONのパス配列（例: `["exercises/practice.json"]`。確認問題とは別枠の演習問題を含める）',
    '- `exams`: 試験JSONのパス配列（不要なら `[]`）',
    '',
    '### 本文・Markdown（textbook/*.md、および問題の prompt / explanation）',
    '- Markdown（見出し・箇条書き・表・コードブロック・KaTeX数式 `$...$` / `$$...$$` 可、入れ子深さ32以内）。',
    '- 本文だけでなく問題の `prompt` と `explanation` も検証対象。HTMLタグ（`<br>` 等も不可）、リンク記法、URL直書き、メールアドレス（自動リンク化されるため）、参照リンク・脚注・外部画像は禁止（URLやメールの例はバッククォートで囲む）。',
    '- KaTeXは厳格モード（`strict: "error"`）のため、数式内（`$...$` / `$$...$$`）には日本語などの非ASCII文字を入れない。',
    '',
    '### GenUI（React）',
    '概念を操作して確かめる場面に、本文の行頭で次の4行を置く。',
    ':::interactive',
    'src: components/example.tsx',
    'title: 操作の目的',
    ':::',
    '対応する単一のTSXをそのままZIPに入れる（各128 KiB、合計2 MiBまで）。先頭に // @description 操作説明（180文字以内）、React部品をdefault export。importはreactと@reflectio/uiのみ。ビルド不要。外部通信、個人情報の入力、採点は禁止。スマホ対応。本文だけでも学べるようにする。',
    '共通部品は @reflectio/ui から名前付きimport。Playground、Slider(label,min,max,value,onChange)、BitBoard(value)、BitLab(width=4/8/16,initial,signed)、LogicGate(op="XOR"等)、Hint、useLearningState("value", 0) で数値を保存。PointGraph(label,points) と BarChart(items) は {label,value} の配列。StepPlayer(steps) は {title,body}、ChoiceLab(label,options) は {label,body} の配列。bodyはJSX可。必要ならSVGやCanvasも使える。',
    '',
    '### 画像（PNG・任意）',
    '- 使える画像は `cover.png` または `assets/**/*.png` のみ（JPG/SVG/WebP不可）。Markdownからは `![代替テキスト](assets/figure.png)` で参照する。',
    '- 非インターレース静止PNG・各辺 2048px 以下・教材全体で 16 メガピクセル以下。許可チャンクは `IHDR, PLTE, tRNS, IDAT, IEND, sRGB, gAMA, pHYs, cHRM` のみ（`tEXt` や `iCCP` 等があるとエラーになるため、不要なら画像を使わず表・数式・コードブロック・GenUIで表現する）。',
    '',
    '### 問題作成の方針',
    '- スマホでの解きやすさを優先し、4択（`single-choice`）を中心に構成する（全体の7〜8割を目安）。',
    '- 必要に応じて正誤（`true-false`）や、計算結果のみを問う数値入力（`numeric`）を混ぜてよいが、入力負担や表記揺れのある `short-text` は原則使わない。',
    '- ステージ本文直後の確認問題（`checkpoints/*.json`）とは別枠で、`exercises/*.json` にも繰り返し解ける演習問題を十分に用意する。',
    '',
    '### 問題（checkpoints/*.json, exercises/*.json, exams/*.json）',
    '- `checkpoints/*.json`: `{ "feedback": "immediate", "passingScorePercent": 80, "questions": [...] }`（各ステージ1問以上。`feedback`・`passingScorePercent`（0〜100）・`revision`（ID形式）は任意。全問題の `stageId` は所属ステージの `id` と一致必須）。',
    '- `exercises/*.json`: `{ "questions": [...] }`（登録したファイルは1問以上必須、空配列不可）。',
    '- `exams/*.json`: `{ "id", "title", "durationMinutes", "passingScorePercent", "shuffleQuestions", "questions": [...] }`（`durationMinutes`: 1〜1440の整数、`passingScorePercent`: 0〜100、`shuffleQuestions`: boolean、`questions`: 1問以上）。',
    '- 各問題の必須項目: `id`（教材全体で一意）, `stageId`（教材内に実在するステージID）, `type`, `prompt`, `answer`, `explanation`（任意で `points`: 1〜1000の整数, `tags`: 180文字以下の配列・最大20個, `difficulty`: 1〜5の整数）。',
    '- 対応する `type`:',
    '  - `single-choice`: `options: [{ "id", "label" }, ...]`（2〜32個、IDは小文字始まり）と正答ID文字列',
    '  - `multiple-choice`: `options` と正答IDの配列（1〜32個、重複不可）',
    '  - `true-false`: `answer` は `true` または `false`',
    '  - `numeric`: 有限数値 `answer` と非負数 `tolerance`（省略不可）',
    '  - `short-text`: 受理する文字列の配列 `answer`（1〜32個、各1〜180文字）',
  )

  return lines.join('\n')
}
