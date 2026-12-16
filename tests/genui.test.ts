import { compileScene, compileSpace } from '../src/genui/scene'
import { describe, expect, it } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import {
  collectVariables,
  evaluateExpression,
  formatNumber,
  parseExpression,
} from '../src/genui/expr'
import { readPackage } from '../src/rpf/read'
import { componentStateSchema } from '../src/storage/models'
import speed from '../samples/genui-flow/components/speed.json'
import transmission from '../samples/genui-flow/components/transmission.json'
import position from '../samples/genui-flow/components/position.json'
import formula from '../samples/genui-flow/components/throughput.json'
import diagram from '../samples/genui-flow/components/route.json'

function buildZip(components: Record<string, unknown>, markdown: string) {
  const files: Record<string, Uint8Array> = {
    'manifest.json': strToU8(
      JSON.stringify({
        schemaVersion: 1,
        id: 'genui-demo',
        version: '1.0.0',
        title: 'GenUI 検証',
        language: 'ja',
        accentColor: '#2e694d',
        worlds: [
          {
            id: 'w1',
            title: 'ワールド1',
            stages: [
              {
                id: 's1',
                title: 'ステージ1',
                content: 'textbook/s1.md',
                checkpoint: 'checkpoints/s1.json',
              },
            ],
          },
        ],
        exercises: [],
        exams: [],
      }),
    ),
    'textbook/s1.md': strToU8(markdown),
    'checkpoints/s1.json': strToU8(
      JSON.stringify({
        feedback: 'immediate',
        questions: [
          {
            id: 'q1',
            stageId: 's1',
            type: 'true-false',
            prompt: '確認問題',
            answer: true,
            explanation: '解説',
          },
        ],
      }),
    ),
  }
  for (const [name, spec] of Object.entries(components)) {
    files[name] = strToU8(JSON.stringify(spec))
  }
  return zipSync(files, { level: 0 })
}

describe('safe expression evaluator', () => {
  it('四則・累乗・比較・三項・関数・定数を正しく評価する', () => {
    const ast1 = parseExpression('mtbf / (mtbf + mttr) * 100')
    expect([...collectVariables(ast1)]).toEqual(['mtbf', 'mttr'])
    expect(evaluateExpression(ast1, { mtbf: 90, mttr: 10 })).toBeCloseTo(90)

    const ast2 = parseExpression('2 ^ 3 ^ 2')
    expect(evaluateExpression(ast2, {})).toBe(512)

    const ast3 = parseExpression('parallel ? 1 - (1 - a) ^ 2 : a ^ 2')
    expect(evaluateExpression(ast3, { parallel: 1, a: 0.9 })).toBeCloseTo(0.99)
    expect(evaluateExpression(ast3, { parallel: 0, a: 0.9 })).toBeCloseTo(0.81)

    const ast4 = parseExpression('clamp(log2(n) + abs(-1), 0, 10)')
    expect(evaluateExpression(ast4, { n: 16 })).toBe(5)

    const ast5 = parseExpression('round(PI * 100) / 100')
    expect(evaluateExpression(ast5, {})).toBe(3.14)
  })

  it('0除算はNaNになりformatNumberで安全に表示される', () => {
    const ast = parseExpression('10 / x')
    const val = evaluateExpression(ast, { x: 0 })
    expect(Number.isNaN(val)).toBe(true)
    expect(formatNumber(val, 2)).toBe('—')
  })

  it('未許可の関数や不正文字・インジェクション記法を拒否する', () => {
    expect(() => parseExpression('alert(1)')).toThrow()
    expect(() => parseExpression('constructor(1)')).toThrow()
    expect(() => parseExpression('toString()')).toThrow()
    expect(() => parseExpression('window.location')).toThrow()
    expect(() => parseExpression('1; 2')).toThrow()
    expect(() => parseExpression('min(1)')).toThrow()
  })
})

describe('extended GenUI RPF validation', () => {
  it('bits / formula / stepper / logic / diagram の全タイプを正常に読み込む', () => {
    const zip = buildZip(
      {
        'components/bits.json': {
          type: 'bits',
          description: '8ビット2の補数を確認します。',
          width: 8,
          initial: 251,
          signed: true,
        },
        'components/formula.json': {
          type: 'formula',
          description: '稼働率を直列と並列で比較します。',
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
            },
          ],
          metrics: [
            {
              label: 'システム稼働率',
              expr: '(parallel ? 1 - (1 - a) ^ 2 : a ^ 2) * 100',
              unit: '%',
              decimals: 2,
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
        },
        'components/stepper.json': {
          type: 'stepper',
          description: '二分探索の流れを確認します。',
          code: ['left = 0', 'mid = (left + right) / 2'],
          diagram: {
            nodes: [
              { id: 'start', label: '開始' },
              { id: 'check', label: '中央を比較' },
            ],
            edges: [{ from: 'start', to: 'check', label: '探索' }],
          },
          steps: [
            {
              title: '初期化',
              explanation: '範囲の端を設定します。',
              highlightLines: [1],
              variables: [{ name: 'left', value: '0', changed: true }],
              array: {
                label: '配列 A',
                values: [2, 5, 8, 12],
                highlights: [0],
                pointers: [{ index: 0, label: 'L' }],
              },
              activeNodes: ['start'],
              activeEdges: [0],
            },
            {
              title: '中央の比較',
              explanation: '中央要素を確認します。',
              highlightLines: [2],
              activeNodes: ['check'],
            },
          ],
        },
        'components/logic.json': {
          type: 'logic',
          description: '半加算器の動作を確かめます。',
          inputs: [
            { id: 'a', label: 'A', initial: true },
            { id: 'b', label: 'B', initial: false },
          ],
          gates: [
            { id: 'g-xor', op: 'XOR', inputs: ['a', 'b'], label: '和' },
            { id: 'g-and', op: 'AND', inputs: ['a', 'b'], label: '桁上げ' },
          ],
          outputs: [
            { id: 's', label: 'S', source: 'g-xor' },
            { id: 'c', label: 'C', source: 'g-and' },
          ],
        },
        'components/diagram.json': {
          type: 'diagram',
          description: '階層構造をタップして確認します。',
          layout: 'layers',
          nodes: [
            {
              id: 'app',
              label: 'アプリケーション層',
              sublabel: 'HTTP / DNS',
              detail: '利用者に近いプロトコルを扱います。',
            },
            {
              id: 'trans',
              label: 'トランスポート層',
              sublabel: 'TCP / UDP',
              detail: '信頼性のある通信やポート番号を扱います。',
            },
          ],
          edges: [{ from: 'app', to: 'trans', label: 'カプセル化' }],
          initialNode: 'app',
        },
      },
      [
        '本文',
        ':::interactive',
        'src: components/bits.json',
        'title: 8ビットボード',
        ':::',
        ':::interactive',
        'src: components/formula.json',
        'title: 稼働率シミュレーター',
        ':::',
        ':::interactive',
        'src: components/stepper.json',
        'title: 二分探索トレース',
        ':::',
        ':::interactive',
        'src: components/logic.json',
        'title: 半加算器',
        ':::',
        ':::interactive',
        'src: components/diagram.json',
        'title: ネットワーク階層',
        ':::',
      ].join('\n'),
    )
    const book = readPackage(zip)
    expect(Object.keys(book.components)).toHaveLength(5)
  })

  it('未定義変数・循環ゲート・範囲外参照を検証で拒否する', () => {
    const md = ':::interactive\nsrc: components/c.json\ntitle: Test\n:::'

    // 未定義変数
    expect(() =>
      readPackage(
        buildZip(
          {
            'components/c.json': {
              type: 'formula',
              description: 'test',
              controls: [
                {
                  kind: 'slider',
                  id: 'a',
                  label: 'A',
                  min: 0,
                  max: 10,
                  step: 1,
                  initial: 5,
                },
              ],
              metrics: [{ label: 'M', expr: 'a + unknownVar' }],
            },
          },
          md,
        ),
      ),
    ).toThrow(/未定義の変数/)

    // 後方参照・循環ゲート
    expect(() =>
      readPackage(
        buildZip(
          {
            'components/c.json': {
              type: 'logic',
              description: 'test',
              inputs: [{ id: 'a', label: 'A' }],
              gates: [
                { id: 'g1', op: 'NOT', inputs: ['g2'] },
                { id: 'g2', op: 'NOT', inputs: ['a'] },
              ],
              outputs: [{ id: 'o', label: 'O', source: 'g1' }],
            },
          },
          md,
        ),
      ),
    ).toThrow(/REFERENCE/)

    // NOTゲートに2入力
    expect(() =>
      readPackage(
        buildZip(
          {
            'components/c.json': {
              type: 'logic',
              description: 'test',
              inputs: [
                { id: 'a', label: 'A' },
                { id: 'b', label: 'B' },
              ],
              gates: [{ id: 'g1', op: 'NOT', inputs: ['a', 'b'] }],
              outputs: [{ id: 'o', label: 'O', source: 'g1' }],
            },
          },
          md,
        ),
      ),
    ).toThrow(/SCHEMA/)

    // bits.initial 範囲外
    expect(() =>
      readPackage(
        buildZip(
          {
            'components/c.json': {
              type: 'bits',
              description: 'test',
              width: 4,
              initial: 16,
            },
          },
          md,
        ),
      ),
    ).toThrow(/initial/)

    // stepper highlightLines 範囲外
    expect(() =>
      readPackage(
        buildZip(
          {
            'components/c.json': {
              type: 'stepper',
              description: 'test',
              code: ['x = 1'],
              steps: [
                { title: '1', explanation: 'a', highlightLines: [2] },
                { title: '2', explanation: 'b' },
              ],
            },
          },
          md,
        ),
      ),
    ).toThrow(/highlightLines/)
  })

  it('componentStateSchema は旧形式と state 付き新形式の両方を受理する', () => {
    expect(
      componentStateSchema.parse({
        packageId: 'demo',
        stageId: 's1',
        src: 'components/radix.json',
        instance: 0,
        value: 10,
      }).value,
    ).toBe(10)

    expect(
      componentStateSchema.parse({
        packageId: 'demo',
        stageId: 's1',
        src: 'components/formula.json',
        instance: 0,
        value: 0,
        state: { a: 0.9, parallel: true },
      }).state,
    ).toEqual({ a: 0.9, parallel: true })
  })
})

describe('formula と diagram の連動', () => {
  const source = 'components/throughput.json'
  const target = 'components/route.json'
  const embed = (path: string) =>
    `:::interactive\nsrc: ${path}\ntitle: 部品\n:::\n`
  const components = { [source]: formula, [target]: diagram }
  const both = embed(target) + embed(source)

  it('本文で先に置かれた構成図からも同じステージの数式部品を参照できる', () => {
    expect(readPackage(buildZip(components, both)).components[target]).toEqual(
      diagram,
    )
  })

  it('本文にない部品、同じパスの複数配置、formula 以外への参照を拒否する', () => {
    expect(() => readPackage(buildZip(components, embed(target)))).toThrow(
      /同じステージ/,
    )
    expect(() =>
      readPackage(buildZip(components, both + embed(source))),
    ).toThrow(/1回/)
    expect(() =>
      readPackage(
        buildZip(
          { ...components, [source]: { ...diagram, highlightFrom: undefined } },
          both,
        ),
      ),
    ).toThrow(/formula/)
  })

  it('未定義の変数、不正な式、存在しないノードを拒否する', () => {
    for (const [when, node, error] of [
      ['unknown > 10', 'link-a', /未定義の変数/],
      ['a.data', 'link-a', /SCHEMA/],
      ['a > 10', 'missing', /存在しないノード/],
    ] as const) {
      const linked = {
        ...diagram,
        highlightFrom: { source, rules: [{ when, nodes: [node] }] },
      }
      expect(() =>
        readPackage(buildZip({ ...components, [target]: linked }, both)),
      ).toThrow(error)
    }
  })
})

describe('数式、ステップ、構成図の連動', () => {
  const input = 'components/speed.json'
  const trace = 'components/transmission.json'
  const map = 'components/position.json'
  const components = { [input]: speed, [trace]: transmission, [map]: position }
  const embed = (src: string) =>
    `:::interactive\nsrc: ${src}\ntitle: 部品\n:::\n`
  const page = embed(map) + embed(trace) + embed(input)
  const read = (overrides = {}, body = page) =>
    readPackage(buildZip({ ...components, ...overrides }, body))

  it('参照先を後に配置でき、固定値と式を同じステップに置ける', () => {
    const mixed = {
      ...transmission,
      steps: [
        ...transmission.steps,
        {
          title: '比較',
          explanation: '計算',
          variables: [
            { name: '初期値', value: '0 ms' },
            { name: '経過', expr: '8 / a', unit: 'ms' },
          ],
        },
      ],
    }
    expect(read({ [trace]: mixed }).components[trace]).toEqual(mixed)
  })

  it('未配置や複数配置、ステップ間の循環参照を拒否する', () => {
    expect(() => read({}, embed(trace) + embed(map))).toThrow(/valuesFrom/)
    expect(() => read({}, page + embed(input))).toThrow(/valuesFrom/)
    expect(() => read({}, page + embed(trace))).toThrow(/highlightFrom/)
    expect(() =>
      read({ [input]: { ...transmission, valuesFrom: trace } }),
    ).toThrow(/valuesFrom/)
    expect(() =>
      read({ [trace]: { ...transmission, valuesFrom: undefined } }),
    ).toThrow(/valuesFrom/)
  })

  it('式と固定値の併記、参照元にない変数、未登録の関数を拒否する', () => {
    for (const [variable, error] of [
      [{ value: '1', expr: 'a' }, /SCHEMA/],
      [{ expr: 'step' }, /未定義の変数/],
      [{ expr: 'constructor(1)' }, /未対応の関数/],
      [{ expr: 'a', decimals: 7 }, /SCHEMA/],
    ] as const) {
      const steps = [
        transmission.steps[0],
        {
          title: '計算',
          explanation: '計算',
          variables: [{ name: '時間', ...variable }],
        },
      ]
      expect(() => read({ [trace]: { ...transmission, steps } })).toThrow(error)
    }
    const highlightFrom = {
      source: trace,
      rules: [{ when: 'a == 1', nodes: ['relay'] }],
    }
    expect(() => read({ [map]: { ...position, highlightFrom } })).toThrow(
      /未定義の変数/,
    )
  })
})

describe('宣言型の2D図', () => {
  const src = 'components/scene.json'
  const body = ':::interactive\nsrc: components/scene.json\ntitle: 図\n:::'
  function load(layers: unknown[], valuesFrom?: string) {
    const scene = { type: 'scene', description: '図', layers, valuesFrom }
    return readPackage(buildZip({ [src]: scene }, body)).components[src]
  }
  const dot = { kind: 'circle', x: 10, y: 10, radius: 2 }
  it('外部参照・コード・過大なレイヤー数を拒否する', () => {
    for (const bad of [
      { ...dot, color: 'url(https://example.com)' },
      { ...dot, onClick: 'alert(1)' },
      { ...dot, kind: 'image' },
      { ...dot, x: 'window.x' },
      { ...dot, when: 'constructor(1)' },
    ])
      expect(() => load([bad])).toThrow(/SCHEMA/)
    expect(() => load(Array(49).fill(dot))).toThrow(/SCHEMA/)
  })
  it('図自身や未配置の入力、未宣言の変数を拒否する', () => {
    for (const path of [src, 'components/missing.json'])
      expect(() => load([dot], path)).toThrow(/REFERENCE/)
    for (const bad of [
      { radius: 'size' },
      { color: ['r', 0, 1] },
      { when: 'step' },
    ])
      expect(() => load([{ ...dot, ...bad }])).toThrow(/未定義の変数/)
  })
  it('未定義の座標や偽の条件を描画せず、RGBを丸めて範囲内に収める', () => {
    const spec = load([
      { ...dot, x: '1/0' },
      { ...dot, when: '0' },
      { ...dot, color: [-2, '36/5', 280] },
      { kind: 'text', x: 1, y: 1, text: '値', value: '1/0' },
    ])
    if (spec.type !== 'scene') throw Error()
    expect(compileScene(spec)({})).toMatchObject([
      null,
      null,
      { color: 'rgb(0, 7, 255)' },
      { text: '値 —' },
    ])
  })
})

describe('操作点・時間・立体の検証', () => {
  const src = 'components/motion.json'
  const body = ':::interactive\nsrc: components/motion.json\ntitle: 図\n:::'
  const handle = { label: '点', x: 140, y: 100 }
  const timeline = { seconds: 5, loop: true }
  const scene = {
    type: 'scene',
    description: '移動',
    handle,
    timeline,
    layers: [{ kind: 'circle', x: 'dragX*t', y: 'dragY', radius: 8 }],
  }
  const ball = {
    kind: 'sphere',
    label: '球',
    x: '40*cos(t*PI)',
    y: 0,
    z: '40*sin(t*PI)',
    radius: 5,
    color: ['t*255', 80, 0],
  }
  const space = {
    type: 'scene3d',
    description: '立体',
    timeline,
    objects: [ball],
  }
  const read = (value: unknown) =>
    readPackage(buildZip({ [src]: value }, body)).components[src]
  it('時刻と操作位置から座標を計算する', () => {
    const spec = read(scene)
    if (spec.type !== 'scene') throw Error()
    expect(compileScene(spec)({ dragX: 200, dragY: 30, t: 0.5 })).toMatchObject(
      [{ x: 100, y: 30 }],
    )
    const orbit = read(space)
    if (orbit.type !== 'scene3d') throw Error()
    const result = compileSpace(orbit)({ t: 0.5 })[0]!
    expect(result.position[0]).toBeCloseTo(0)
    expect(result.position[2]).toBeCloseTo(40)
    expect(result.size).toEqual([10, 10, 10])
    expect(result.color).toBe('rgb(128, 80, 0)')
  })
  it('宣言のない変数、範囲外、外部モデル、未許可の式を拒否する', () => {
    for (const invalid of [
      { ...scene, handle: undefined },
      { ...space, timeline: undefined },
      { ...scene, handle: { ...handle, x: 500 } },
      { ...space, timeline: { seconds: 0 } },
      { ...space, objects: Array(33).fill(ball) },
      ...[
        { kind: 'model', url: 'https://example.com' },
        { z: 'dragX' },
        { radius: 'window.x' },
        { color: [1, 2, 'other'] },
      ].map((extra) => ({ ...space, objects: [{ ...ball, ...extra }] })),
    ])
      expect(() => read(invalid)).toThrow(/SCHEMA|REFERENCE/)
  })
  it('既存の入力名を上書きしない', () => {
    const path = 'components/input.json'
    const source = {
      type: 'formula',
      description: '入力',
      controls: [{ kind: 'toggle', label: 'T', id: 't', initial: false }],
      metrics: [{ label: 'T', expr: 't' }],
    }
    const load = (animated: boolean) =>
      readPackage(
        buildZip(
          {
            [src]: {
              ...space,
              valuesFrom: path,
              timeline: animated ? timeline : undefined,
            },
            [path]: source,
          },
          body + '\n:::interactive\nsrc: ' + path + '\ntitle: 入力\n:::',
        ),
      )
    expect(() => load(true)).toThrow(/DUPLICATE/)
    expect(() => load(false)).not.toThrow()
  })
})

it('3D部品の解説に一意のIDを求め、従来の図も読み込む', () => {
  const src = 'components/view.json'
  const body = ':::interactive\nsrc: components/view.json\ntitle: 図\n:::'
  const base = {
    kind: 'sphere',
    label: '球',
    x: 0,
    y: 0,
    z: 0,
    radius: 5,
    color: '#307758',
  }
  const load = (objects: unknown[]) =>
    readPackage(
      buildZip(
        { [src]: { type: 'scene3d', description: '球の図', objects } },
        body,
      ),
    )
  expect(() => load([base])).not.toThrow()
  const part = { ...base, id: 'core', detail: '中心の部品です。' }
  expect(() => load([part, part])).toThrow(/重複/)
  expect(() => load([{ ...base, detail: part.detail }])).toThrow(/id が必要/)
})
