import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeEach, afterEach, expect, it } from 'vitest'
import {
  db,
  commitBook,
  changeSession,
  startSession,
  cleared,
  differences,
  practiceReviews,
  savePosition,
} from '../src/storage/db'
import { exportBackup, restoreBackup } from '../src/storage/backup'
import { readBackup } from '../src/storage/backup-format'
import { gradingKey } from '../src/domain/learning'
import { sample, sampleZip } from './fixture'
const b = sample(),
  pid = b.manifest.id,
  blob = new Blob([new Uint8Array(sampleZip)])
beforeEach(async () => {
  await db.delete()
  await db.open()
})
afterEach(() => db.close())
async function addBook() {
  await commitBook(b, blob, null)
  return (await db.books.get(pid))!
}
it('compares preview generations and changes without overwriting an unseen update', async () => {
  const a = await addBook()
  const updated = sample()
  updated.practice[0].points = 2
  updated.practice.pop()
  expect(differences(b, updated)).toMatchObject({
    changed: ['practice/p-binary-a'],
    removed: ['practice/p-search-c'],
  })
  await commitBook(updated, blob, a.generation)
  await expect(commitBook(b, blob, a.generation)).rejects.toThrow(/別の画面/)
  expect((await db.books.get(pid))?.practice).toHaveLength(9)
})
it('keeps a checkpoint clear after failure; a revision requests revalidation', async () => {
  const book = await addBook(),
    questions = b.checkpoints['checkpoints/binary.json'].questions
  await savePosition(pid, 'binary', 143)
  const start = () =>
    startSession(book, {
      kind: 'checkpoint',
      target: 'binary',
      title: 'binary',
      questions,
      passing: 80,
    })
  const id = await start()
  await changeSession(id, { type: 'answer', index: 0, value: '10' })
  await changeSession(id, { type: 'answer', index: 1, value: '8' })
  await Promise.all([
    changeSession(id, { type: 'finish' }),
    changeSession(id, { type: 'finish' }),
  ])
  await changeSession(await start(), { type: 'finish' })
  const p = await db.progress.get([pid, 'binary'])
  expect(cleared(book, 'binary', p)).toBe(true)
  expect(p?.scroll).toBe(143)
  expect(await db.attempts.count()).toBe(4)
  const next = sample()
  next.checkpoints['checkpoints/binary.json'].revision = 'second'
  expect(cleared(next, 'binary', p)).toBe(false)
  expect((await db.sessions.get(id))?.finished).toBeTypeOf('number')
})
it('commits practice attempts once, separates updated rules and round-trips a backup', async () => {
  const book = await addBook(),
    q = b.practice[0]
  const id = await startSession(book, {
    kind: 'practice',
    target: 'practice',
    title: '演習',
    questions: [q],
    passing: 0,
  })
  await changeSession(id, { type: 'answer', index: 0, value: '9' })
  await Promise.all([
    changeSession(id, { type: 'confirm', index: 0 }),
    changeSession(id, { type: 'confirm', index: 0 }),
  ])
  expect((await practiceReviews(pid, [q])).get(q.id)?.incorrect).toBe(1)
  expect((await practiceReviews(pid, [{ ...q, points: 2 }])).size).toBe(0)
  await db.components.put({
    packageId: pid,
    stageId: 'binary',
    src: 'components/radix.json',
    instance: 1,
    value: 11,
  })
  const backup = readBackup(
    new Uint8Array(await (await exportBackup()).arrayBuffer()),
  )
  expect(await restoreBackup(backup)).toBe(0)
  await db.delete()
  await db.open()
  expect(await restoreBackup(backup)).toBe(1)
  expect((await db.sessions.get(id))?.confirmed).toEqual([true])
  expect((await db.components.toArray())[0].value).toBe(11)
  expect((await practiceReviews(pid, [q])).get(q.id)?.attempts).toBe(1)
  await db.books.delete(pid)
  expect(await restoreBackup(backup)).toBe(0)
})
it('submits an expired exam once and ignores a late answer', async () => {
  const book = await addBook(),
    exam = b.exams[0]
  const id = await startSession(book, {
    kind: 'exam',
    target: exam.id,
    title: exam.title,
    questions: exam.questions,
    passing: 70,
    minutes: 5,
  })
  const deadline = Date.now() - 1
  await db.sessions.update(id, { deadline })
  await changeSession(id, { type: 'answer', index: 0, value: '6' })
  await changeSession(id, { type: 'clock' })
  const s = await db.sessions.get(id)
  expect(s?.finished).toBe(deadline)
  expect(s?.answers).toEqual([null, null, null])
  expect(await db.attempts.count()).toBe(3)
})
it('migrates v1 answer history into v2 mastery without rewriting it', async () => {
  await db.delete()
  const old = new Dexie('reflectio')
  old.version(1).stores({
    books: 'id,imported',
    progress: '[packageId+stageId],packageId',
    sessions: 'id,packageId,[packageId+kind]',
    attempts: '[sessionId+index],packageId,day',
    components: '[packageId+stageId+src+instance],packageId',
  })
  const q = b.practice[0],
    a = {
      sessionId: crypto.randomUUID(),
      index: 0,
      packageId: pid,
      questionId: q.id,
      rule: gradingKey(q),
      kind: 'practice',
      answer: '5',
      ok: true,
      at: 1000,
      day: '1970-01-01',
      zone: 'UTC',
    }
  await old.table('attempts').add(a)
  old.close()
  await db.open()
  expect(await db.attempts.toArray()).toEqual([a])
  expect((await practiceReviews(pid, [q])).get(q.id)?.due).toBe(86401000)
})

it('rejects unknown backup versions and inconsistent histories before restoration', async () => {
  const { strToU8, zipSync } = await import('fflate')
  const h = {
    backupVersion: 2,
    progress: [],
    sessions: [],
    attempts: [],
    components: [],
  }
  expect(() =>
    readBackup(zipSync({ 'learning.json': strToU8(JSON.stringify(h)) })),
  ).toThrow()
  const book = await addBook(),
    q = b.practice[0]
  const id = await startSession(book, {
    kind: 'practice',
    target: 'practice',
    title: '演習',
    questions: [q],
    passing: 0,
  })
  await changeSession(id, { type: 'answer', index: 0, value: '5' })
  await changeSession(id, { type: 'confirm', index: 0 })
  const attempts = await db.attempts.toArray(),
    sessions = await db.sessions.toArray()
  const corrupted = {
    ...h,
    backupVersion: 1,
    attempts: [{ ...attempts[0], ok: false }],
    sessions,
  }
  expect(() =>
    readBackup(
      zipSync({ 'learning.json': strToU8(JSON.stringify(corrupted)) }),
    ),
  ).toThrow(/採点条件/)
  expect(await db.attempts.count()).toBe(1)
})

it('restores a partially confirmed lesson and counts concurrent completion once', async () => {
  const book = await addBook()
  const id = await startSession(book, {
    kind: 'checkpoint',
    target: 'binary',
    title: '基数変換',
    questions: b.checkpoints['checkpoints/binary.json'].questions,
    passing: 0,
    feedback: 'immediate',
  })
  await changeSession(id, { type: 'answer', index: 0, value: '0' })
  await changeSession(id, { type: 'confirm', index: 0 })
  await expect(changeSession(id, { type: 'finish' })).rejects.toThrow(
    /すべての問題/,
  )
  const archive = readBackup(
    new Uint8Array(await (await exportBackup()).arrayBuffer()),
  )
  await db.delete()
  await db.open()
  expect(await restoreBackup(archive)).toBe(1)
  expect((await db.sessions.get(id))?.confirmed).toEqual([true, false])
  await changeSession(id, { type: 'answer', index: 0, value: '10' })
  await changeSession(id, { type: 'answer', index: 1, value: '8' })
  await changeSession(id, { type: 'confirm', index: 1 })
  await Promise.all([
    changeSession(id, { type: 'finish' }),
    changeSession(id, { type: 'finish' }),
  ])
  const attempts = await db.attempts.toArray()
  expect(attempts.map((a) => a.ok)).toEqual([false, true])
  expect(cleared(book, 'binary', await db.progress.get([pid, 'binary']))).toBe(
    true,
  )
})
