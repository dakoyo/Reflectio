import { CompilerRequired, type Compiler } from './compiler'
import type { Binary } from './binary'
import { jsonProblem } from './json-problem'
import { z } from 'zod'
import { readPng } from './png'
import { unpack, invalid } from './archive'
import {
  manifestSchema,
  checkpointSchema,
  exerciseSchema,
  examSchema,
  componentSchema,
  type Manifest,
  type ComponentSpec,
  type Question,
  type Exam,
  type Checkpoint,
} from './schema'
import { blocks, checkMarkdown } from './markdown'
import { sceneExpressions } from '../genui/scene'
import { sourcePath, sourceVariables } from './links'
import { collectVariables, parseExpression } from '../genui/expr'

function validateExpression(source: string, allowed: ReadonlySet<string>, file: string) {
  let ast
  try {
    ast = parseExpression(source)
  } catch (error) {
    invalid('SCHEMA', file, error instanceof Error ? error.message : '数式が不正です')
  }
  for (const name of collectVariables(ast)) {
    if (!allowed.has(name)) invalid('REFERENCE', file, `未定義の変数です: ${name}`)
  }
}

function validateComponent(spec: ComponentSpec, file: string) {
  switch (spec.type) {
    case 'scene3d':
      unique(spec.objects.flatMap(object => object.id ? [object.id] : []), file + '.objects')
      if (spec.objects.some(object => object.detail && !object.id))
        invalid('REFERENCE', file, '解説を持つ3D部品には id が必要です')
      return
    case 'radix':
      if (spec.presentation === 'bits' && (spec.base !== 2 || spec.max !== 15))
        invalid('SCHEMA', file, 'ビット操作には base: 2 と max: 15 が必要です')
      if (spec.initial > spec.max)
        invalid('SCHEMA', file, 'initial が範囲外です')
      return

    case 'bits': {
      const max = (1 << spec.width) - 1
      if (spec.initial > max)
        invalid('SCHEMA', file, `initial は 0〜${max} の範囲で指定してください`)
      return
    }

    case 'formula': {
      const ids = spec.controls.map((c) => c.id)
      unique(ids, file + '.controls')
      const allowed = new Set(ids)
      for (const control of spec.controls) {
        if (control.kind === 'slider') {
          if (control.min >= control.max)
            invalid('SCHEMA', file, `${control.id} の min は max より小さくしてください`)
          if (control.initial < control.min || control.initial > control.max)
            invalid('SCHEMA', file, `${control.id} の initial が範囲外です`)
        } else if (control.kind === 'choice') {
          if (!control.options.some((o) => o.value === control.initial))
            invalid('SCHEMA', file, `${control.id} の initial が選択肢にありません`)
        }
      }
      const checkExpr = (source: string, extraVar?: string) =>
        validateExpression(source, extraVar ? new Set([...allowed, extraVar]) : allowed, file)
      for (const metric of spec.metrics) checkExpr(metric.expr)
      if (spec.chart) {
        if (spec.chart.kind === 'function') {
          const xVar = spec.chart.xVar ?? 'x'
          if (spec.chart.xMin >= spec.chart.xMax)
            invalid('SCHEMA', file, 'chart の xMin は xMax より小さくしてください')
          if (
            spec.chart.yMin !== undefined &&
            spec.chart.yMax !== undefined &&
            spec.chart.yMin >= spec.chart.yMax
          )
            invalid('SCHEMA', file, 'chart の yMin は yMax より小さくしてください')
          if (spec.chart.markerXExpr) checkExpr(spec.chart.markerXExpr)
          for (const s of spec.chart.series) checkExpr(s.expr, xVar)
        } else {
          if (spec.chart.maxExpr) checkExpr(spec.chart.maxExpr)
          for (const item of spec.chart.items) checkExpr(item.expr)
        }
      }
      return
    }

    case 'stepper': {
      const nodeIds = new Set(spec.diagram?.nodes.map((n) => n.id) ?? [])
      if (spec.diagram) {
        unique(
          spec.diagram.nodes.map((n) => n.id),
          file + '.diagram.nodes',
        )
        for (const edge of spec.diagram.edges) {
          if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to))
            invalid('REFERENCE', file, 'diagram の接続先ノードが存在しません')
        }
      }
      const lineCount = spec.code?.length ?? 0
      const edgeCount = spec.diagram?.edges.length ?? 0
      for (const step of spec.steps) {
        if (step.highlightLines?.some((n) => n > lineCount))
          invalid('REFERENCE', file, 'highlightLines が code の行数を超えています')
        if (step.array) {
          const len = step.array.values.length
          if (step.array.highlights?.some((i) => i >= len))
            invalid('REFERENCE', file, 'array.highlights が範囲外です')
          if (step.array.sorted?.some((i) => i >= len))
            invalid('REFERENCE', file, 'array.sorted が範囲外です')
          if (step.array.pointers?.some((p) => p.index >= len))
            invalid('REFERENCE', file, 'array.pointers が範囲外です')
        }
        if (step.activeNodes?.some((n) => !nodeIds.has(n)))
          invalid('REFERENCE', file, 'activeNodes に存在しないノードがあります')
        if (step.activeEdges?.some((i) => i >= edgeCount))
          invalid('REFERENCE', file, 'activeEdges が範囲外です')
      }
      return
    }

    case 'logic': {
      const defined = new Set<string>()
      for (const input of spec.inputs) {
        if (defined.has(input.id))
          invalid('DUPLICATE', file + '.inputs', '入力IDが重複しています')
        defined.add(input.id)
      }
      for (const gate of spec.gates) {
        if (defined.has(gate.id))
          invalid('DUPLICATE', file + '.gates', 'ゲートIDが重複しています')
        const expected = gate.op === 'NOT' ? 1 : 2
        if (gate.inputs.length !== expected)
          invalid(
            'SCHEMA',
            file,
            `${gate.op} ゲートには入力が ${expected} 個必要です`,
          )
        for (const ref of gate.inputs) {
          if (!defined.has(ref))
            invalid(
              'REFERENCE',
              file,
              `ゲート ${gate.id} が未定義または後方のノード ${ref} を参照しています`,
            )
        }
        defined.add(gate.id)
      }
      unique(
        spec.outputs.map((o) => o.id),
        file + '.outputs',
      )
      for (const out of spec.outputs) {
        if (!defined.has(out.source))
          invalid('REFERENCE', file, `出力 ${out.id} の参照先 ${out.source} がありません`)
      }
      return
    }

    case 'diagram': {
      const nodeIds = new Set(spec.nodes.map((n) => n.id))
      unique(
        spec.nodes.map((n) => n.id),
        file + '.nodes',
      )
      for (const edge of spec.edges ?? []) {
        if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to))
          invalid('REFERENCE', file, 'edge の参照先ノードが存在しません')
      }
      if (spec.initialNode && !nodeIds.has(spec.initialNode))
        invalid('REFERENCE', file, 'initialNode が存在しません')
      return
    }
  }
}

export interface Book {
  manifest: Manifest
  pages: Record<string, string>
  checkpoints: Record<string, Checkpoint>
  practice: Question[]
  exams: Exam[]
  components: Record<string, ComponentSpec>
  images: Record<string, Binary>
}
export const stages = (book: Book) =>
  book.manifest.worlds.flatMap((world) => world.stages)
function unique(values: string[], field: string) {
  const seen = new Set<string>()
  for (const value of values) {
    if (seen.has(value)) invalid('DUPLICATE', field, '「' + value + '」が重複しています')
    seen.add(value)
  }
}
export function readPackage(bytes: Uint8Array, compile?: Compiler): Book {
  const entries = unpack(bytes),
    used = new Set<string>(),
    decoder = new TextDecoder('utf-8', { fatal: true })
  const file = (name: string, suffix: string) => {
    if (!name.endsWith(suffix))
      invalid('TYPE', name, `${suffix} ファイルが必要です`)
    const data = entries.get(name)
    if (!data) invalid('REFERENCE', name, name === 'manifest.json' ? 'ZIPの直下に manifest.json がありません' : 'ファイルがありません')
    used.add(name)
    return data
  }
  const readText = (name: string, suffix: string) => {
    const data = file(name, suffix)
    if (data.length > (suffix === '.md' ? 65536 : 1024 * 1024))
      invalid('SIZE', name, 'テキストが大きすぎます')
    try {
      return decoder.decode(data)
    } catch {
      return invalid('TEXT', name, 'UTF-8 が必要です')
    }
  }
  const json = <T>(name: string, schema: z.ZodType<T>): T => {
    const content = readText(name, '.json')
    let raw: unknown
    try {
      raw = JSON.parse(content)
    } catch {
      throw jsonProblem(name, content)
    }
    const result = schema.safeParse(raw,{error:z.locales.ja().localeError})
    if (!result.success) {
      const issue = result.error.issues[0]
      const field=issue.path.join('.')
      const location=field?name+' / '+field:name
      const more=result.error.issues.slice(1,8).map(i=>i.path.join('.')+' '+i.message)
      const reason=issue.code==='invalid_format' && issue.format==='regex' && issue.path.at(-1)==='id'
        ? 'IDは小文字の英字で始め、半角小文字・数字・ハイフンで64文字以内にしてください'
        : issue.message
      invalid('SCHEMA',location,reason,more.join('\n'))
    }
    return result.data
  }
  let sourceBytes = 0
  const component = (name:string):ComponentSpec => {
    if (!name.endsWith('.tsx')) return json(name, componentSchema)
    if (entries.has(name.slice(0,-4)+'.json'))
      invalid('DUPLICATE',name,'同名の部品JSONがあります')
    const data=file(name,'.tsx')
    sourceBytes+=data.length
    if(data.length>128*1024 || sourceBytes>2*1024*1024)
      invalid('SIZE',name,'TSXは各128 KiB、合計2 MiBまでです')
    const source=readText(name,'.tsx')
    if(!compile) throw new CompilerRequired()
    const parsed=componentSchema.safeParse(compile(source,name))
    if(!parsed.success) invalid('SCHEMA',name,'操作説明または変換後のコードが上限を超えています')
    return parsed.data
  }
  const manifest = json('manifest.json', manifestSchema)
  const book: Book = {
    manifest,
    pages: {},
    checkpoints: {},
    components: {},
    images: {},
    exams: [],
    practice: [],
  }
  const all = stages(book),
    stageIds = new Set(all.map((s) => s.id))
  if (all.length > 300)
    invalid('SIZE', 'manifest.worlds', '300 ステージを超えています')
  unique(
    manifest.worlds.map((w) => w.id),
    'manifest.worlds',
  )
  unique(
    all.map((s) => s.id),
    'manifest.stages',
  )
  unique(
    [
      ...all.flatMap((s) => [s.content, s.checkpoint]),
      ...manifest.exercises,
      ...manifest.exams,
    ],
    'manifest.paths',
  )
  let pixels = 0
  const image = (src: string) => {
    if (!/^(?:assets\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*|cover)\.png$/.test(src))
      invalid('ASSET', src, '教材ルート相対のPNGを指定してください')
    if (Object.hasOwn(book.images, src)) return
    const bytes = file(src, '.png')
    if (bytes.length < 24) invalid('ASSET', src, 'PNGが破損しています')
    const dimensions = new DataView(
      bytes.buffer,
      bytes.byteOffset,
      bytes.byteLength,
    )
    pixels += dimensions.getUint32(16) * dimensions.getUint32(20)
    if (pixels > 16 * 1024 ** 2)
      invalid('ASSET', src, '教材全体の画像が16メガピクセルを超えています')
    book.images[src] = readPng(bytes, src)
  }
  if (manifest.cover) image(manifest.cover)
  const ids = new Map<string, string>()
  const validateQuestions = (
    list: Question[],
    name: string,
    stageId?: string,
  ) => {
    if (ids.size + list.length > 3500)
      invalid('SIZE', name, '合計3500問を超えています')
    for (const q of list) {
      const loc = name + ' / ' + q.id
      const previous = ids.get(q.id)
      if (previous) invalid('DUPLICATE', loc, previous + ' と問題IDが重複しています')
      ids.set(q.id, name)
      if (!stageIds.has(q.stageId) || (stageId && q.stageId !== stageId))
        invalid('REFERENCE', loc, 'stageId が一致しません')
      if ('options' in q) {
        const opts = q.options.map((o) => o.id)
        unique(opts, loc + '.options')
        const answers = Array.isArray(q.answer) ? q.answer : [q.answer]
        unique(answers, loc + '.answer')
        if (answers.some((a) => !opts.includes(a)))
          invalid('REFERENCE', loc + '.answer', '選択肢にありません')
      }
      checkMarkdown(q.prompt, loc + ".prompt", image)
      checkMarkdown(q.explanation, loc + ".explanation", image)
    }
  }
  for (const stage of all) {
    const page = readText(stage.content, '.md')
    if (!page.trim()) invalid('TEXT', stage.content, '本文が空です')
    const placements = new Map<string, number>()
    for (const block of blocks(page, stage.content)) {
      if (block.kind === 'markdown')
        checkMarkdown(block.text, stage.content, image, block.line - 1)
      else {
        if (!block.src.startsWith('components/'))
          invalid(
            'DIRECTIVE',
            stage.content,
            'components 配下を指定してください',
          )
        if(!entries.has(block.src)) invalid('REFERENCE',stage.content+' · '+block.line+'行目',block.src+' が見つかりません')
        const spec = book.components[block.src] ?? component(block.src)
        validateComponent(spec, block.src)
        book.components[block.src] = spec
        placements.set(block.src, (placements.get(block.src) ?? 0) + 1)
      }
    }
    for (const file of placements.keys()) {
      const spec = book.components[file]
      const path = sourcePath(spec)
      const source = path && placements.get(path) === 1 ? book.components[path] : undefined
      if (spec.type === 'scene' || spec.type === 'scene3d') {
        const linked = source?.type === 'formula' || source?.type === 'stepper' ? source : undefined
        if (path && !linked)
          invalid('REFERENCE', file, 'valuesFrom は同じステージに1回配置した formula または stepper を指定してください')
        const variables = linked ? sourceVariables(linked) : new Set<string>()
        const reserve = (name: string) => {
          if (variables.has(name)) invalid('DUPLICATE', file, '入力IDと図の変数が重複しています: ' + name)
          variables.add(name)
        }
        if (spec.timeline) reserve('t')
        if (spec.type === 'scene' && spec.handle) {
          reserve('dragX')
          reserve('dragY')
        }
        for (const expression of sceneExpressions(spec))
          validateExpression(expression, variables, file)
      }
      if (spec.type === 'stepper') {
        if (path && source?.type !== 'formula')
          invalid('REFERENCE', file, 'valuesFrom は同じステージに1回配置した formula を指定してください')
        const variables = source?.type === 'formula' ? sourceVariables(source) : undefined
        for (const step of spec.steps) {
          for (const variable of step.variables ?? []) {
            if (!('expr' in variable)) continue
            if (!variables)
              invalid('REFERENCE', file, '変数の expr には valuesFrom が必要です')
            validateExpression(variable.expr, variables, file)
          }
        }
      }
      if (spec.type !== 'diagram' || !spec.highlightFrom) continue
      if (source?.type !== 'formula' && source?.type !== 'stepper')
        invalid('REFERENCE', file, 'highlightFrom.source は同じステージに1回配置した formula または stepper を指定してください')
      const variables = sourceVariables(source)
      const nodes = new Set(spec.nodes.map(node => node.id))
      for (const rule of spec.highlightFrom.rules) {
        validateExpression(rule.when, variables, file)
        unique(rule.nodes, file + '.highlightFrom.rules.nodes')
        if (rule.nodes.some(node => !nodes.has(node)))
          invalid('REFERENCE', file, 'highlightFrom.rules.nodes に存在しないノードがあります')
      }
    }
    book.pages[stage.content] = page
    const checkpoint = json(stage.checkpoint, checkpointSchema)
    validateQuestions(checkpoint.questions, stage.checkpoint, stage.id)
    book.checkpoints[stage.checkpoint] = checkpoint
  }
  for (const name of manifest.exercises) {
    const { questions } = json(name, exerciseSchema)
    validateQuestions(questions, name)
    book.practice.push(...questions)
  }
  for (const name of manifest.exams) {
    const exam = json(name, examSchema)
    validateQuestions(exam.questions, name)
    book.exams.push(exam)
  }
  unique(
    book.exams.map((e) => e.id),
    'exams.id',
  )
  for (const name of entries.keys())
    if (!used.has(name))
      invalid('UNUSED', name, '未参照または未対応のファイルです')
  return book
}
