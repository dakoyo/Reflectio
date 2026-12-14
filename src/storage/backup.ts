import { byteLength, asBuffer } from '../rpf/binary'
import { zipSync, strToU8 } from 'fflate'
import { db, restoreMastery } from './db'
import { backupBounds as bounds, type Restore } from './backup-format'
const tables = [
  db.books,
  db.progress,
  db.sessions,
  db.attempts,
  db.components,
  db.mastery,
]
export async function exportBackup() {
  const { books, ...history } = await db.transaction('r', tables, async () => ({
    books: await db.books.toArray(),
    backupVersion: 1,
    progress: await db.progress.toArray(),
    sessions: await db.sessions.toArray(),
    attempts: await db.attempts.toArray(),
    components: await db.components.toArray(),
  }))
  const data = strToU8(JSON.stringify(history))
  if (
    data.length > bounds.file ||
    books.length >= bounds.entries ||
    books.reduce((s, b) => s + byteLength(b.archive), data.length) >
      bounds.total
  )
    throw Error('バックアップの容量上限を超えています。')
  const entries: Record<string, Uint8Array> = { 'learning.json': data }
  for (const b of books)
    entries['packages/' + b.id + '.zip'] = new Uint8Array(
      await asBuffer(b.archive),
    )
  const bytes = zipSync(entries, { level: 0 })
  if (bytes.length > bounds.archive)
    throw Error('バックアップの容量上限を超えています。')
  return new Blob([new Uint8Array(bytes)], { type: 'application/zip' })
}
export async function occupied() {
  const ids = new Set<string>(await db.books.toCollection().primaryKeys())
  for (const table of [db.progress, db.sessions, db.attempts, db.components])
    for (const id of await table.orderBy('packageId').uniqueKeys())
      ids.add(String(id))
  return ids
}
export async function restoreBackup(input: Restore) {
  return db.transaction('rw', tables, async () => {
    const existing = await occupied(),
      allow = new Set(input.ids.filter((id) => !existing.has(id)))
    const include = (r: { packageId: string }) => allow.has(r.packageId)
    await db.books.bulkAdd(input.books.filter((b) => allow.has(b.id)))
    await db.progress.bulkAdd(input.history.progress.filter(include))
    await db.sessions.bulkAdd(input.history.sessions.filter(include))
    const attempts = input.history.attempts.filter(include)
    await db.attempts.bulkAdd(attempts)
    await restoreMastery(attempts)
    await db.components.bulkAdd(input.history.components.filter(include))
    return allow.size
  })
}
export const backupLimit = bounds.archive
