import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { strToU8, zipSync } from 'fflate'
import flowManifest from '../../samples/genui-flow/manifest.json' with { type: 'json' }

function makeGenUiCourseZip() {
  const files: Record<string, Uint8Array> = {
    'manifest.json': strToU8(
      JSON.stringify({
        schemaVersion: 1,
        id: 'genui-suite',
        version: '1.0.0',
        title: '対話ビジュアル教材',
        description: '拡張GenUIの動作確認用教材です。',
        language: 'ja',
        accentColor: '#2e694d',
        worlds: [
          {
            id: 'interactive',
            title: '対話ビジュアル',
            stages: [
              {
                id: 'visuals',
                title: '仕組みを動かして学ぶ',
                estimatedMinutes: 5,
                content: 'textbook/visuals.md',
                checkpoint: 'checkpoints/visuals.json',
              },
            ],
          },
        ],
        exercises: [],
        exams: [],
      }),
    ),
    'textbook/visuals.md': strToU8(
      [
        '複数の対話型UIで仕組みを確かめましょう。',
        '',
        ':::interactive',
        'src: components/formula.json',
        'title: 稼働率シミュレーター',
        ':::',
        '',
        ':::interactive',
        'src: components/stepper.json',
        'title: 探索ステップ',
        ':::',
        '',
        ':::interactive',
        'src: components/logic.json',
        'title: 半加算器',
        ':::',
        '',
        ':::interactive',
        'src: components/diagram.json',
        'title: ネットワーク階層',
        ':::',
        '',
        ':::interactive',
        'src: components/bits.json',
        'title: 8ビット表現',
        ':::',
      ].join('\n'),
    ),
    'checkpoints/visuals.json': strToU8(
      JSON.stringify({
        feedback: 'immediate',
        questions: [
          {
            id: 'q-visual-1',
            stageId: 'visuals',
            type: 'true-false',
            prompt: '並列構成にすると稼働率は単体より高くなる。',
            answer: true,
            explanation: '両方同時に故障する確率のみが停止条件になります。',
          },
        ],
      }),
    ),
    'components/formula.json': strToU8(
      JSON.stringify({
        type: 'formula',
        description: '単体稼働率と構成を切り替えて全体の稼働率を確認します。',
        controls: [
          {
            kind: 'slider',
            id: 'a',
            label: '単体稼働率',
            min: 0.5,
            max: 0.99,
            step: 0.01,
            initial: 0.9,
          },
          {
            kind: 'toggle',
            id: 'parallel',
            label: '並列構成',
            initial: true,
            onLabel: '並列',
            offLabel: '直列',
          },
        ],
        metrics: [
          {
            label: '全体稼働率',
            expr: '(parallel ? 1 - (1 - a) ^ 2 : a ^ 2) * 100',
            unit: '%',
            decimals: 1,
            highlight: true,
          },
        ],
        chart: {
          kind: 'function',
          xVar: 'x',
          xLabel: '単体稼働率',
          yLabel: '全体稼働率',
          xMin: 0.5,
          xMax: 1,
          yMin: 0,
          yMax: 1,
          markerXExpr: 'a',
          series: [
            { label: '並列', expr: '1 - (1 - x) ^ 2' },
            { label: '直列', expr: 'x ^ 2' },
          ],
        },
      }),
    ),
    'components/stepper.json': strToU8(
      JSON.stringify({
        type: 'stepper',
        description: '配列の探索手順を1ステップずつ追います。',
        code: ['i = 0', 'if A[i] == target: return i'],
        steps: [
          {
            title: '開始位置を設定',
            explanation: '先頭インデックス 0 から調べます。',
            highlightLines: [1],
            variables: [{ name: 'i', value: '0', changed: true }],
            array: {
              label: '配列 A',
              values: [4, 7, 9],
              highlights: [0],
              pointers: [{ index: 0, label: 'i' }],
            },
          },
          {
            title: '一致を確認',
            explanation: 'A[1] が目標値 7 と一致しました。',
            highlightLines: [2],
            variables: [{ name: 'i', value: '1', changed: true }],
            array: {
              label: '配列 A',
              values: [4, 7, 9],
              sorted: [1],
              pointers: [{ index: 1, label: '発見' }],
            },
          },
        ],
      }),
    ),
    'components/logic.json': strToU8(
      JSON.stringify({
        type: 'logic',
        description: '入力 A と B を切り替えて和 S と桁上げ C を確認します。',
        inputs: [
          { id: 'a', label: 'A', initial: false },
          { id: 'b', label: 'B', initial: false },
        ],
        gates: [
          { id: 'xor', op: 'XOR', inputs: ['a', 'b'], label: '和' },
          { id: 'and', op: 'AND', inputs: ['a', 'b'], label: '桁上げ' },
        ],
        outputs: [
          { id: 'sum', label: '和 S', source: 'xor' },
          { id: 'carry', label: '桁上げ C', source: 'and' },
        ],
      }),
    ),
    'components/diagram.json': strToU8(
      JSON.stringify({
        type: 'diagram',
        description: '各層をタップして役割を確認します。',
        layout: 'layers',
        nodes: [
          {
            id: 'app',
            label: 'アプリケーション層',
            sublabel: 'HTTP / DNS',
            detail: 'ブラウザやメールなどの通信手順を定めます。',
          },
          {
            id: 'trans',
            label: 'トランスポート層',
            sublabel: 'TCP / UDP',
            detail: 'ポート番号と再送制御で通信の信頼性を担います。',
          },
        ],
        edges: [{ from: 'app', to: 'trans', label: '下位層へ渡す' }],
        initialNode: 'app',
      }),
    ),
    'components/bits.json': strToU8(
      JSON.stringify({
        type: 'bits',
        description: '8ビットの符号なし・2の補数を切り替えて確認します。',
        width: 8,
        initial: 5,
      }),
    ),
  }
  return Buffer.from(zipSync(files, { level: 0 }))
}

test('多様な宣言型GenUIを操作し、状態が復元される', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '本棚', exact: true }).click()
  await page.getByLabel('教材ZIPを選択').setInputFiles({
    name: 'genui-suite.zip',
    mimeType: 'application/zip',
    buffer: makeGenUiCourseZip(),
  })
  await page.getByRole('button', { name: '追加して開く' }).click()
  await page.getByRole('button', { name: /仕組みを動かして学ぶ/ }).click()

  // 1. FormulaLab: 初期 99.0% (並列) -> トグルで直列 81.0%
  const formula = page.getByRole('region', { name: '稼働率シミュレーター' })
  await expect(formula).toContainText('99.0')
  await formula.getByRole('switch').click()
  await expect(formula).toContainText('81.0')
  await expect(formula.locator('svg polyline')).toHaveCount(2)

  // 2. StepperView: 次へ -> ステップ 2 / 2
  const stepper = page.getByRole('region', { name: '探索ステップ' })
  await stepper.scrollIntoViewIfNeeded()
  await expect(stepper).toContainText('開始位置を設定')
  await stepper.getByRole('button', { name: '次へ' }).click()
  await expect(stepper).toContainText('一致を確認')
  await expect(stepper).toContainText('2 / 2')

  // 3. LogicLab: A=1, B=1 -> 和 S=0, 桁上げ C=1
  const logic = page.getByRole('region', { name: '半加算器' })
  await logic.scrollIntoViewIfNeeded()
  await logic.getByRole('button', { name: /^A/ }).click()
  await logic.getByRole('button', { name: /^B/ }).click()
  await expect(
    logic.locator('.genui-logic-out', { hasText: '桁上げ C' }),
  ).toContainText('1')
  await expect(
    logic.locator('.genui-logic-out', { hasText: '和 S' }),
  ).toContainText('0')

  // 4. DiagramView: ノード選択と接続先表示
  const diagram = page.getByRole('region', { name: 'ネットワーク階層' })
  await diagram.scrollIntoViewIfNeeded()
  await expect(diagram).toContainText('ブラウザやメールなどの通信手順')
  await diagram.getByRole('button', { name: /^トランスポート層/ }).click()
  await expect(diagram).toContainText('ポート番号と再送制御')

  // 5. MultiBitBoard: 左シフト (5 -> 10) と 2の補数切替
  const bits = page.getByRole('region', { name: '8ビット表現' })
  await bits.scrollIntoViewIfNeeded()
  await bits.getByRole('button', { name: /左シフト/ }).click()
  await expect(bits).toContainText('0x0A')
  await bits.getByRole('button', { name: '2の補数' }).click()
  await expect(bits).toContainText('-128')

  // リロード後も操作状態が復元される
  await page.reload()
  await expect(
    page.getByRole('region', { name: '稼働率シミュレーター' }),
  ).toContainText('81.0')
  await expect(
    page.getByRole('region', { name: '探索ステップ' }),
  ).toContainText('一致を確認')
  await expect(
    page.getByRole('region', { name: '半加算器' }).locator('.genui-logic-out', {
      hasText: '桁上げ C',
    }),
  ).toContainText('1')
  await expect(
    page.getByRole('region', { name: 'ネットワーク階層' }),
  ).toContainText('ポート番号と再送制御')

  // 横はみ出しゼロ
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
})

function previousFlowZip() {
  const network = flowManifest.worlds[0]
  const manifest = {
    ...flowManifest,
    version: '1.0.0',
    worlds: [{ ...network, stages: [network.stages[0]] }],
  }
  const files: Record<string, Uint8Array> = {
    'manifest.json': strToU8(JSON.stringify(manifest)),
  }
  for (const path of [
    'textbook/bottleneck.md',
    'components/throughput.json',
    'components/route.json',
    'checkpoints/bottleneck.json',
  ])
    files[path] = readFileSync('samples/genui-flow/' + path)
  return Buffer.from(zipSync(files))
}

test('数式のスライダーに構成図が連動し、教材更新とオフライン再開後も入力が復元される', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: '本棚', exact: true }).click()
  await page.getByLabel('教材ZIPを選択').setInputFiles({
    name: 'flow-v1.zip',
    mimeType: 'application/zip',
    buffer: previousFlowZip(),
  })
  await page.getByRole('button', { name: '追加して開く' }).click()
  await page.getByRole('button', { name: /どちらの回線が速度を決める/ }).click()

  const formula = page.getByRole('region', { name: '回線速度を変える' })
  const slider = formula.getByRole('slider', { name: /回線Aの速度/ })
  const diagram = page.getByRole('region', { name: '速度を制限する回線' })
  const status = diagram.getByRole('status')
  const linkB = diagram.getByRole('button', { name: /^回線B/ })
  const metric = formula.locator('output')

  await expect(metric).toHaveText('8 Mbit/s')
  await expect(status).toHaveText('条件に一致: 回線A')
  await linkB.click()
  await expect(linkB).toHaveAttribute('aria-pressed', 'true')
  await expect(status).toHaveText('条件に一致: 回線A')

  await slider.press('ArrowRight')
  await expect(slider).toHaveValue('9')
  await slider.press('ArrowRight')
  await expect(status).toHaveText('条件に一致: 回線A、回線B')
  await slider.press('ArrowRight')
  await expect(slider).toHaveValue('11')
  await expect(metric).toHaveText('10 Mbit/s')
  await expect(status).toHaveText('条件に一致: 回線B')

  await page.getByRole('button', { name: 'ホーム', exact: true }).click()
  await page.getByRole('button', { name: '本棚', exact: true }).click()
  await page.getByLabel('教材ZIPを選択').setInputFiles('public/genui-flow.zip')
  const update = page.getByRole('dialog', { name: '教材の更新を確認' })
  await expect(update).toContainText('stage/packet')
  await expect(update).not.toContainText('stage/bottleneck')
  await update.getByRole('button', { name: '更新する' }).click()
  await expect(
    page.getByRole('button', { name: /パケットが届くまで/ }),
  ).toBeVisible()
  await page
    .getByRole('button', { name: /どちらの回線が速度を決める.*学習中/ })
    .click()
  await expect(slider).toHaveValue('11')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.reload()
  await expect(slider).toHaveValue('11')
  await expect(status).toHaveText('条件に一致: 回線B')
  await formula.getByRole('button', { name: '初期値' }).click()
  await expect(slider).toHaveValue('8')
  await expect(status).toHaveText('条件に一致: 回線A')
  await expect(linkB).toHaveAttribute('aria-pressed', 'true')
})

test('パケットの経過時間と現在地が連動し、オフライン再開から確認問題を解ける', async ({
  page,
  context,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' })
  await page.goto('/')
  await page.getByRole('button', { name: '本棚', exact: true }).click()
  await page.getByLabel('教材ZIPを選択').setInputFiles('public/genui-flow.zip')
  await page.getByRole('button', { name: '追加して開く' }).click()
  await page.getByRole('button', { name: /パケットが届くまで/ }).click()

  const slider = page.getByRole('slider', { name: /回線Aの速度/ })
  const steps = page.getByRole('region', { name: '送信の流れ' })
  const elapsed = steps.getByRole('group', { name: '変数の値' })
  const next = steps.getByRole('button', { name: '次へ' })
  const diagram = page.getByRole('region', { name: 'パケットの位置' })
  const current = diagram.locator('[aria-current="step"]')
  const sender = diagram.getByRole('button', { name: /^送信元/ })

  await expect(elapsed).toContainText('0.00 ms')
  await expect(current).toContainText('送信元')
  await next.click()
  await expect(elapsed).toContainText('1.00 ms')
  await expect(current).toContainText('中継点')
  await slider.press('ArrowRight')
  await expect(elapsed).toContainText('0.80 ms')
  await expect(current).toContainText('中継点')
  await sender.click()
  await expect(sender).toHaveAttribute('aria-pressed', 'true')
  await expect(current).toContainText('中継点')
  await page.screenshot({ path: info.outputPath('packet.png'), fullPage: true })
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)

  await page.getByRole('button', { name: 'ホーム', exact: true }).click()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.reload()
  await page.getByRole('button', { name: '学習を再開' }).click()
  await expect(slider).toHaveValue('10')
  await expect(elapsed).toContainText('0.80 ms')
  await expect(current).toContainText('中継点')
  await expect(sender).toHaveAttribute('aria-pressed', 'true')
  await next.click()
  await expect(elapsed).toContainText('1.60 ms')
  await expect(current).toContainText('受信先')
  await expect(next).toBeDisabled()
  await steps.getByRole('button', { name: '再生' }).click()
  await expect(current).toContainText('送信元')
  await expect(current).toContainText('受信先')
  await expect(steps.getByRole('button', { name: '再生' })).toBeVisible()
  await steps.getByRole('button', { name: '最初' }).click()
  await expect(current).toContainText('送信元')
  await expect(slider).toHaveValue('10')

  await page.getByRole('button', { name: '確認問題に進む' }).click()
  await page.getByLabel('数値で回答').fill('2.8')
  await page.getByRole('button', { name: '回答を確定' }).click()
  await page.getByRole('button', { name: '次の問題' }).click()
  await page.getByLabel('短くなるが、半分にはならない').check()
  await page.getByRole('button', { name: '回答を確定' }).click()
  await page.getByRole('button', { name: '結果を見る' }).click()
  await expect(page.getByText('2 / 2 問正解')).toBeVisible()
})

test('図形の色・座標・表示条件が操作と連動し、オフラインで再開できる', async ({
  page,
  context,
}, info) => {
  await page.goto('/')
  await page.getByRole('button', { name: '本棚', exact: true }).click()
  await page
    .getByLabel('教材ZIPを選択')
    .setInputFiles('public/genui-scenes.zip')
  await page.getByRole('button', { name: '追加して開く' }).click()
  const open = async (title: string) =>
    page.getByRole('button', { name: new RegExp(title) }).click()
  const back = async () =>
    page.getByRole('button', { name: 'ステージマップ', exact: true }).click()
  const capture = async (name: string) => {
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
    await page.screenshot({
      path: info.outputPath(name + '.png'),
      fullPage: true,
      scale: 'css',
    })
  }
  await open('光の三原色')
  const rgb = page.getByRole('img', { name: 'RGBを混ぜる' })
  await expect(rgb.locator('rect').last()).toHaveAttribute(
    'fill',
    'rgb(255, 255, 0)',
  )
  await capture('rgb')
  await page.getByRole('slider', { name: /青/ }).press('End')
  await expect(rgb.locator('rect').last()).toHaveAttribute(
    'fill',
    'rgb(255, 255, 255)',
  )
  await expect(rgb).toContainText('無彩色')
  await back()
  await open('単位円と三角比')
  const dot = page
    .getByRole('img', { name: '点の座標' })
    .locator('circle')
    .last()
  await expect(dot).toBeVisible()
  await capture('angle')
  await page.getByRole('slider', { name: /回転角/ }).press('Home')
  await expect(dot).toHaveAttribute('cx', '160')
  await expect(dot).toHaveAttribute('cy', '90')
  await back()
  await open('スタックと')
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  const stack = page.getByRole('img', { name: 'スタックの中身' })
  await expect(stack.locator('rect')).toHaveCount(1)
  await open('次へ')
  await expect(stack.locator('rect')).toHaveCount(2)
  await open('次へ')
  await expect(stack.locator('rect')).toHaveCount(3)
  await capture('stack')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.reload()
  await expect(stack.locator('rect')).toHaveCount(3)
  await open('次へ')
  await expect(stack.locator('rect')).toHaveCount(2)
  await expect(stack).toContainText('取出 5')
})

test('制御点のドラッグ・キーボード・再生と停止を使い、オフラインで途中から再開する', async ({
  page,
  context,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true })
  await button('本棚').click()
  await page
    .getByLabel('教材ZIPを選択')
    .setInputFiles('public/genui-scenes.zip')
  await button('追加して開く').click()
  await page.getByRole('button', { name: /ベジェ曲線/ }).click()
  const handle = page.getByRole('button', { name: /制御点 横/ })
  await expect(handle).toBeEnabled()
  await handle.scrollIntoViewIfNeeded()
  const box = (await handle.boundingBox())!
  await page.mouse.move(box.x + 22, box.y + 22)
  await page.mouse.down()
  await page.mouse.move(box.x + 72, box.y + 60, { steps: 5 })
  await page.mouse.up()
  await expect(handle).not.toHaveAccessibleName(/横 160 /)
  const moved = await handle.getAttribute('aria-label')
  await handle.press('ArrowLeft')
  await expect(handle).not.toHaveAccessibleName(moved!)
  const saved = await handle.getAttribute('aria-label')
  const range = page.getByRole('slider', { name: '再生位置' })
  await expect(range).toHaveValue('0')
  await button('再生').click()
  await expect
    .poll(async () => Number(await range.inputValue()))
    .toBeGreaterThan(80)
  await button('停止').click()
  const time = await range.inputValue()
  await page.screenshot({
    path: info.outputPath('curve.png'),
    fullPage: true,
    scale: 'css',
  })
  await button('ホーム').click()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.reload()
  await button('学習を再開').click()
  await expect(handle).toHaveAccessibleName(saved!)
  await expect(range).toHaveValue(time)
  await button('先頭に戻る').click()
  await button('点を戻す').click()
  await expect(handle).toHaveAccessibleName(/横 160 縦 30/)
  await expect(range).toHaveValue('0')
})

test('3Dのカメラ操作と平面図、時間による分解、オフライン復元', async ({
  page,
  context,
}, info) => {
  await page.goto('/')
  await page.getByRole('button', { name: '本棚', exact: true }).click()
  await page
    .getByLabel('教材ZIPを選択')
    .setInputFiles('public/genui-scenes.zip')
  await page.getByRole('button', { name: '追加して開く' }).click()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.getByRole('button', { name: /立方体の中身/ }).click()
  const range = page.getByRole('slider', { name: '再生位置' })
  await range.scrollIntoViewIfNeeded()
  const canvas = page.locator('canvas[data-ready=true]')
  const flat = page.getByRole('img', { name: /正面図/ })
  await expect(canvas.or(flat)).toBeVisible({ timeout: 10000 })
  if (await canvas.count()) {
    await canvas.scrollIntoViewIfNeeded()
    const rect = (await canvas.boundingBox())!
    await page.mouse.move(rect.x + 110, rect.y + 100)
    await page.mouse.down()
    await page.mouse.move(rect.x + 140, rect.y + 100, { steps: 4 })
    await page.mouse.up()
    const yaw = page.getByRole('slider', { name: '回転' })
    await expect(yaw).not.toHaveValue('32')
    await page.getByRole('button', { name: '視点を戻す' }).click()
    await expect(yaw).toHaveValue('32')
    await page.getByRole('slider', { name: '倍率' }).press('ArrowLeft')
  } else {
    await expect(page.getByText(/この環境では/)).toBeVisible()
  }
  await range.press('End')
  await expect(range).toHaveValue('1000')
  await page.screenshot({
    path: info.outputPath('cube.png'),
    fullPage: true,
    scale: 'css',
  })
  await page.reload()
  await expect(range).toHaveValue('1000')
  await range.scrollIntoViewIfNeeded()
  await expect(canvas.or(flat)).toBeVisible()
  if (await canvas.count())
    await expect(page.getByRole('slider', { name: '倍率' })).toHaveValue('0.9')
  await page.getByRole('button', { name: '平面図' }).click()
  await expect(flat.locator('rect')).toHaveCount(27)
  await expect(flat.locator('rect').first()).toHaveAttribute('x', '-60')
  await page.getByRole('button', { name: '先頭に戻る' }).click()
  await expect(flat.locator('rect').first()).toHaveAttribute('x', '-37')
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
})

test('WebGLを使えない環境でも正面図で分解して解答できる', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = new Proxy(original, {
      apply(target, canvas, args) {
        if (String(args[0]).startsWith('webgl')) return null
        return Reflect.apply(target, canvas, args)
      },
    })
  })
  await page.goto('/')
  await page.getByRole('button', { name: '本棚', exact: true }).click()
  await page
    .getByLabel('教材ZIPを選択')
    .setInputFiles('public/genui-scenes.zip')
  await page.getByRole('button', { name: '追加して開く' }).click()
  await page.getByRole('button', { name: /立方体の中身/ }).click()
  const range = page.getByRole('slider', { name: '再生位置' })
  await range.scrollIntoViewIfNeeded()
  await expect(page.getByText(/この環境では/)).toBeVisible()
  await range.press('End')
  await page.getByText('座標（X・Y・Z）').click()
  await expect(page.getByText(/中心\s+0 \/ 0 \/ 0/)).toBeVisible()
  await page.getByRole('button', { name: '確認問題に進む' }).click()
  await page.getByLabel('数値で回答').fill('26')
  await page.getByRole('button', { name: '回答を確定' }).click()
  await expect(
    page.getByRole('heading', { name: '正解', exact: true }),
  ).toBeVisible()
})

test('CPUの部品を選び、ステップと連動する図をオフラインで再開できる', async ({
  page,
  context,
  hasTouch,
}) => {
  await page.goto('/')
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true })
  await button('本棚').click()
  await page
    .getByLabel('教材ZIPを選択')
    .setInputFiles('public/genui-scenes.zip')
  await button('追加して開く').click()
  await page.getByRole('button', { name: /CPUの命令サイクル/ }).click()
  const picker = page.getByRole('combobox', { name: '部品' })
  const canvas = page.locator('canvas[data-ready=true]')
  const fallback = page.getByRole('img', { name: /正面図/ })
  await page.locator('.scene-space').scrollIntoViewIfNeeded()
  await expect(canvas.or(fallback)).toBeVisible()
  if (await canvas.count()) {
    const box = (await canvas.boundingBox())!
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    if (hasTouch) await page.touchscreen.tap(x, y)
    else await page.mouse.click(x, y)
    await expect(picker).toHaveValue('control')
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 30, y, { steps: 4 })
    await page.mouse.up()
    await expect(picker).toHaveValue('control')
    await button('平面図').click()
  }
  await picker.selectOption('alu')
  await expect(page.getByText(/加算や論理演算を行います/)).toBeVisible()
  await expect(fallback.locator('g').nth(0)).toHaveAttribute(
    'fill',
    'rgb(230, 155, 70)',
  )
  await button('次へ').click()
  await expect(fallback.locator('g').nth(1)).toHaveAttribute(
    'fill',
    'rgb(230, 155, 70)',
  )
  await expect(fallback.locator('g').nth(2)).toHaveAttribute(
    'stroke',
    '#e07732',
  )
  await button('ホーム').click()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.reload()
  await button('学習を再開').click()
  await expect(picker).toHaveValue('alu')
  await expect(page.getByText(/制御装置が命令を読み解き/)).toBeVisible()
  await button('確認問題に進む').click()
  await page.getByLabel('制御装置', { exact: true }).check()
  await button('回答を確定').click()
  await expect(
    page.getByRole('heading', { name: '正解', exact: true }),
  ).toBeVisible()
})
