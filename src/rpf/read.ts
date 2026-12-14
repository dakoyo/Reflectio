import type { Binary } from './binary'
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
  if (new Set(values).size !== values.length)
    invalid('DUPLICATE', field, 'ID または参照が重複しています')
}
export function readPackage(bytes: Uint8Array): Book {
  const entries = unpack(bytes),
    used = new Set<string>(),
    decoder = new TextDecoder('utf-8', { fatal: true })
  const file = (name: string, suffix: string) => {
    if (!name.endsWith(suffix))
      invalid('TYPE', name, `${suffix} ファイルが必要です`)
    const data = entries.get(name)
    if (!data) invalid('REFERENCE', name, 'ファイルがありません')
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
      return invalid('JSON', name, 'JSON 構文が不正です')
    }
    const result = schema.safeParse(raw)
    if (!result.success) {
      const issue = result.error.issues[0]
      invalid('SCHEMA', name + ' / ' + issue.path.join('.'), issue.message)
    }
    return result.data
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
  const ids: string[] = []
  const validateQuestions = (
    list: Question[],
    name: string,
    stageId?: string,
  ) => {
    if (ids.length + list.length > 3500)
      invalid('SIZE', name, '合計3500問を超えています')
    for (const q of list) {
      ids.push(q.id)
      const loc = name + ' / ' + q.id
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
      checkMarkdown(q.prompt, loc, image)
      checkMarkdown(q.explanation, loc, image)
    }
  }
  for (const stage of all) {
    const page = readText(stage.content, '.md')
    if (!page.trim()) invalid('TEXT', stage.content, '本文が空です')
    for (const block of blocks(page, stage.content)) {
      if (block.kind === 'markdown')
        checkMarkdown(block.text, stage.content, image)
      else {
        if (!block.src.startsWith('components/'))
          invalid(
            'DIRECTIVE',
            stage.content,
            'components 配下を指定してください',
          )
        const spec = json(block.src, componentSchema)
        if (
          spec.presentation === 'bits' &&
          (spec.base !== 2 || spec.max !== 15)
        )
          invalid(
            'SCHEMA',
            block.src,
            'ビット操作には base: 2 と max: 15 が必要です',
          )
        if (spec.initial > spec.max)
          invalid('SCHEMA', block.src, 'initial が範囲外です')
        book.components[block.src] = spec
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
  unique(ids, 'questions.id')
  unique(
    book.exams.map((e) => e.id),
    'exams.id',
  )
  for (const name of entries.keys())
    if (!used.has(name))
      invalid('UNUSED', name, '未参照または未対応のファイルです')
  return book
}
