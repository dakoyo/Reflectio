import { uuid } from '../domain/uuid'
import { correct, gradingKey } from '../domain/learning'
import { byteLength } from '../rpf/binary'
import { z } from 'zod'
import { unpack } from '../rpf/archive'
import type { Compiler } from '../rpf/compiler'
import { readPackage } from '../rpf/read'
import { checkMarkdown } from '../rpf/markdown'
import type { StoredBook } from './db'
import {
  progressSchema,
  sessionSchema,
  attemptSchema,
  componentStateSchema,
} from './models'
export const backupBounds = {
  archive: 64 * 1024 ** 2,
  total: 64 * 1024 ** 2,
  file: 16 * 1024 ** 2,
  entries: 513,
  ratio: 200,
}
const schema = z.strictObject({
  backupVersion: z.literal(1),
  progress: z.array(progressSchema),
  sessions: z.array(sessionSchema),
  attempts: z.array(attemptSchema),
  components: z.array(componentStateSchema),
})
type History = z.infer<typeof schema>
export type Restore = { history: History; books: StoredBook[]; ids: string[] }
export function readBackup(bytes: Uint8Array, compile?:Compiler): Restore {
  const parts = unpack(bytes, backupBounds),
    data = parts.get('learning.json')
  if (!data) throw Error('learning.json がありません。')
  const history = schema.parse(
    JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data)),
  )
  const books: StoredBook[] = []
  let expanded = 0
  for (const [name, entry] of parts) {
    if (name === 'learning.json') continue
    const book = readPackage(entry,compile),
      id = book.manifest.id
    if (name !== 'packages/' + id + '.zip')
      throw Error('教材IDとファイル名が一致しません。')
    expanded +=
      Object.values(book.images).reduce((n, b) => n + byteLength(b), 0) +
      JSON.stringify({ ...book, images: {} }).length * 2
    if (expanded > 128 * 1024 ** 2)
      throw Error('教材の合計展開サイズが上限を超えました。')
    books.push({
      ...book,
      id,
      archive: new Uint8Array(entry).buffer,
      generation: uuid(),
      imported: Date.now(),
    })
  }
  for (const s of history.sessions)
    for (const q of s.questions) {
      for (const md of [q.prompt, q.explanation])
        checkMarkdown(md, 'session/' + s.id, (src) => {
          if (!/^(?:assets\/[a-z0-9_/-]+|cover)\.png$/.test(src))
            throw Error('画像参照が不正です')
        })
    }
  const sessions = new Map(history.sessions.map((s) => [s.id, s]))
  for (const s of history.sessions) {
    if (
      (s.kind === 'exam') !== (s.deadline !== null) ||
      (s.deadline !== null &&
        (s.deadline <= s.created || s.deadline - s.created > 86400000))
    )
      throw Error('試験期限が不正です。')
    if (s.feedback && s.kind !== 'checkpoint')
      throw Error('確認問題の種別が不正です。')
    if (
      (s.kind === 'practice' || s.feedback === 'immediate') &&
      s.finished !== null &&
      !s.confirmed.every(Boolean)
    )
      throw Error('演習の回答状態が不正です。')
    if (new Set(s.questions.map((q) => q.id)).size !== s.questions.length)
      throw Error('セッションの問題IDが重複しています。')
  }
  const recorded = new Set<string>()
  for (const a of history.attempts) {
    const s = sessions.get(a.sessionId)
    if (
      !s ||
      s.packageId !== a.packageId ||
      s.kind !== a.kind ||
      s.questions[a.index]?.id !== a.questionId
    )
      throw Error('回答履歴の参照が不正です。')
    const question = s.questions[a.index]
    if (
      a.rule !== gradingKey(question) ||
      a.ok !== correct(question, a.answer) ||
      JSON.stringify(a.answer) !== JSON.stringify(s.answers[a.index])
    )
      throw Error('回答履歴の採点条件が一致しません。')
    recorded.add(a.sessionId + '/' + a.index)
  }
  for (const s of history.sessions)
    for (let i = 0; i < s.questions.length; i++) {
      if (
        recorded.has(s.id + '/' + i) !==
        (s.kind === 'practice' ? s.confirmed[i] : s.finished !== null)
      )
        throw Error('確定済み回答の履歴が一致しません。')
    }
  const unique = (keys: string[]) => {
    if (keys.length !== new Set(keys).size)
      throw Error('バックアップ内で記録が重複しています。')
  }
  unique(history.sessions.map((s) => s.id))
  unique(history.attempts.map((a) => a.sessionId + '/' + a.index))
  unique(history.progress.map((p) => p.packageId + '/' + p.stageId))
  unique(
    history.components.map((c) =>
      [c.packageId, c.stageId, c.src, c.instance].join('|'),
    ),
  )
  const ids = [
    ...new Set([
      ...books.map((b) => b.id),
      ...history.progress.map((p) => p.packageId),
      ...history.sessions.map((s) => s.packageId),
      ...history.components.map((c) => c.packageId),
    ]),
  ]
  return { history, books, ids }
}
