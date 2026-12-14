import { uuid } from '../domain/uuid'
import type { Binary } from '../rpf/binary'
import Dexie, { type Table } from 'dexie'
import { type Book, stages } from '../rpf/read'
import {
  correct,
  dayKey,
  expired,
  gradingKey,
  nextReview,
  score,
  type Review,
  type Answer,
} from '../domain/learning'
import type { Progress, Session, Attempt, ComponentState } from './models'
import type { Question } from '../rpf/schema'

interface Mastery extends Review {
  packageId: string
  kind: Session['kind']
  questionId: string
  rule: string
}
export interface StoredBook extends Book {
  id: string
  generation: string
  archive: Binary
  imported: number
}
class Library extends Dexie {
  books!: Table<StoredBook, string>
  progress!: Table<Progress, [string, string]>
  sessions!: Table<Session, string>
  attempts!: Table<Attempt, [string, number]>
  components!: Table<ComponentState, [string, string, string, number]>
  mastery!: Table<Mastery, [string, string, string, string]>
  constructor() {
    super('reflectio')
    this.version(1).stores({
      books: 'id,imported',
      progress: '[packageId+stageId],packageId',
      sessions: 'id,packageId,[packageId+kind]',
      attempts: '[sessionId+index],packageId,day',
      components: '[packageId+stageId+src+instance],packageId',
    })
    this.version(2)
      .stores({ mastery: '[packageId+kind+questionId+rule],[packageId+kind]' })
      .upgrade(async (tx) => {
        const attempts = await tx.table<Attempt>('attempts').toArray()
        const mastery = tx.table<Mastery, [string, string, string, string]>(
          'mastery',
        )
        for (const a of attempts.sort((a, b) => a.at - b.at))
          await accumulate(mastery, a)
      })
  }
}
export const db = new Library()
export function differences(before: Book, after: Book) {
  function entries(b: Book) {
    const map = new Map<string, string>()
    for (const s of stages(b)) {
      const c = b.checkpoints[s.checkpoint]
      map.set(
        'stage/' + s.id,
        JSON.stringify([
          s,
          b.pages[s.content],
          c.revision,
          c.passingScorePercent,
        ]),
      )
      for (const q of c.questions) map.set('checkpoint/' + q.id, gradingKey(q))
    }
    for (const q of b.practice) map.set('practice/' + q.id, gradingKey(q))
    for (const e of b.exams) {
      map.set(
        'exam/' + e.id,
        JSON.stringify([
          e.title,
          e.durationMinutes,
          e.passingScorePercent,
          e.shuffleQuestions,
          e.questions.map((q) => q.id),
        ]),
      )
      for (const q of e.questions)
        map.set('exam-question/' + q.id, gradingKey(q))
    }
    return map
  }
  const old = entries(before),
    next = entries(after)
  return {
    removed: [...old.keys()].filter((k) => !next.has(k)),
    changed: [...next.keys()].filter(
      (k) => old.has(k) && next.get(k) !== old.get(k),
    ),
    added: [...next.keys()].filter((k) => !old.has(k)),
  }
}
export async function commitBook(
  book: Book,
  archive: Blob,
  expected: string | null,
) {
  const id = book.manifest.id,
    bytes = await archive.arrayBuffer()
  await db.transaction('rw', db.books, async () => {
    if (((await db.books.get(id))?.generation ?? null) !== expected)
      throw Error('教材が別の画面で変更されました。再度確認してください。')
    await db.books.put({
      ...book,
      id,
      archive: bytes,
      imported: Date.now(),
      generation: uuid(),
    })
  })
}
export function cleared(book: Book, stageId: string, p?: Progress) {
  const s = stages(book).find((s) => s.id === stageId)
  return Boolean(
    s &&
    p?.clearedAt != null &&
    p.revision === (book.checkpoints[s.checkpoint].revision ?? 'initial'),
  )
}
export async function savePosition(
  packageId: string,
  stageId: string,
  scroll?: number,
) {
  await db.transaction('rw', db.progress, async () => {
    const old = await db.progress.get([packageId, stageId])
    await db.progress.put({
      packageId,
      stageId,
      clearedAt: null,
      revision: 'initial',
      ...old,
      viewedAt: Date.now(),
      scroll: scroll ?? old?.scroll ?? 0,
    })
  })
}
async function accumulate(
  table: Table<Mastery, [string, string, string, string]>,
  a: Attempt,
) {
  const { packageId, kind, questionId, rule } = a
  const old = await table.get([packageId, kind, questionId, rule])
  await table.put({
    packageId,
    kind,
    questionId,
    rule,
    ...nextReview(old, a.ok, a.at),
  })
}
export async function restoreMastery(history: Attempt[]) {
  for (const a of [...history].sort((a, b) => a.at - b.at))
    await accumulate(db.mastery, a)
}
export async function practiceReviews(
  packageId: string,
  questions: Question[],
) {
  const rules = new Map(questions.map((q) => [q.id, gradingKey(q)]))
  const rows = await db.mastery
    .where('[packageId+kind]')
    .equals([packageId, 'practice'])
    .toArray()
  return new Map(
    rows
      .filter((r) => r.rule === rules.get(r.questionId))
      .map((r) => [r.questionId, r]),
  )
}
type Start = Pick<
  Session,
  | 'kind'
  | 'target'
  | 'title'
  | 'questions'
  | 'passing'
  | 'practiceOptions'
  | 'feedback'
> & { minutes?: number; revision?: string }
export async function startSession(book: StoredBook, config: Start) {
  return db.transaction('rw', db.books, db.sessions, async () => {
    if ((await db.books.get(book.id))?.generation !== book.generation)
      throw Error('教材が更新されました。もう一度開いてください。')
    const existing = await db.sessions
      .where('[packageId+kind]')
      .equals([book.id, config.kind])
      .filter((s) => s.target === config.target && s.finished === null)
      .first()
    if (existing) return existing.id
    const now = Date.now(),
      empty = config.questions.map(() => false)
    const session: Session = {
      id: uuid(),
      packageId: book.id,
      version: book.manifest.version,
      kind: config.kind,
      target: config.target,
      title: config.title,
      revision: config.revision ?? 'initial',
      questions: config.questions,
      practiceOptions: config.practiceOptions,
      passing: config.passing,
      feedback: config.feedback,
      index: 0,
      answers: empty.map(() => null),
      flags: empty,
      confirmed: empty,
      created: now,
      finished: null,
      deadline: config.minutes ? now + config.minutes * 60000 : null,
    }
    if (!session.questions.length) throw Error('出題できる問題がありません。')
    await db.sessions.add(session)
    return session.id
  })
}
async function record(s: Session, i: number, at: number) {
  const q = s.questions[i],
    answer = s.answers[i]
  const attempt: Attempt = {
    sessionId: s.id,
    index: i,
    packageId: s.packageId,
    kind: s.kind,
    questionId: q.id,
    rule: gradingKey(q),
    answer,
    ok: correct(q, answer),
    at,
    day: dayKey(new Date(at)),
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }
  await db.attempts.add(attempt)
  await accumulate(db.mastery, attempt)
}
async function finalize(s: Session, at: number) {
  if (
    (s.kind === 'practice' || s.feedback === 'immediate') &&
    s.confirmed.some((c) => !c)
  )
    throw Error('すべての問題を回答してください。')
  if (s.kind !== 'practice')
    for (let i = 0; i < s.questions.length; i++) await record(s, i, at)
  if (
    s.kind === 'checkpoint' &&
    score(s.questions, s.answers).percent >= s.passing
  ) {
    const book = await db.books.get(s.packageId),
      stage = book && stages(book).find((item) => item.id === s.target)
    if (
      book &&
      stage &&
      s.revision === (book.checkpoints[stage.checkpoint].revision ?? 'initial')
    ) {
      const old = await db.progress.get([s.packageId, s.target])
      await db.progress.put({
        packageId: s.packageId,
        stageId: s.target,
        viewedAt: at,
        scroll: 0,
        ...old,
        clearedAt: at,
        revision: s.revision,
      })
    }
  }
  s.finished = at
}
export type Change =
  | { type: 'answer'; index: number; value: Answer }
  | { type: 'flag' | 'move' | 'confirm'; index: number }
  | { type: 'finish' | 'clock' }
export async function changeSession(id: string, action: Change) {
  await db.transaction(
    'rw',
    [db.sessions, db.attempts, db.progress, db.books, db.mastery],
    async () => {
      const s = await db.sessions.get(id),
        now = Date.now()
      if (!s || s.finished !== null) return
      if (expired(s.deadline, now)) await finalize(s, s.deadline ?? now)
      else if (action.type === 'clock') return
      else if (action.type === 'finish') await finalize(s, now)
      else if (
        'index' in action &&
        Number.isInteger(action.index) &&
        action.index >= 0 &&
        action.index < s.questions.length
      ) {
        const i = action.index
        if (action.type === 'answer' && !s.confirmed[i])
          s.answers[i] = action.value
        if (action.type === 'move') s.index = i
        if (action.type === 'flag' && s.kind === 'exam')
          s.flags[i] = !s.flags[i]
        if (
          action.type === 'confirm' &&
          (s.kind === 'practice' || s.feedback === 'immediate') &&
          !s.confirmed[i] &&
          s.answers[i] !== null
        ) {
          if (s.kind === 'practice') await record(s, i, now)
          s.confirmed[i] = true
        }
      }
      await db.sessions.put(s)
    },
  )
}
