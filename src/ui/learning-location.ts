import { db, cleared } from '../storage/db'
import { stages } from '../rpf/read'
import { bundled } from './bundled-book'

const locationKey = 'reflectio:last-learning-location'

export function rememberLearning(
  packageId: string,
  screen: 'read' | 'session',
  target: string,
) {
  try {
    localStorage.setItem(
      locationKey,
      JSON.stringify({ packageId, screen, target, at: Date.now() }),
    )
  } catch {
    // Saved progress and sessions are also used when localStorage is unavailable.
  }
}

function recentLocation() {
  try {
    const value = JSON.parse(localStorage.getItem(locationKey) ?? 'null')
    if (
      value &&
      typeof value.packageId === 'string' &&
      typeof value.target === 'string' &&
      typeof value.at === 'number' &&
      (value.screen === 'read' || value.screen === 'session')
    ) {
      return value as {
        packageId: string
        target: string
        screen: 'read' | 'session'
        at: number
      }
    }
  } catch {
    return undefined
  }
}

export async function homeLearning() {
  const [books, progress, sessions] = await Promise.all([
    db.books.orderBy('imported').reverse().toArray(),
    db.progress.toArray(),
    db.sessions.toArray(),
  ])
  const saved = recentLocation()
  const recentReads = progress
    .filter((record) => {
      const book = books.find((item) => item.id === record.packageId)
      return book && stages(book).some((stage) => stage.id === record.stageId)
    })
    .map((record) => ({
      at: Math.max(
        record.viewedAt,
        saved?.screen === 'read' &&
          saved.packageId === record.packageId &&
          saved.target === record.stageId
          ? saved.at
          : 0,
      ),
      packageId: record.packageId,
      stageId: record.stageId,
    }))
  const recentSessions = sessions
    .filter((session) => books.some((book) => book.id === session.packageId))
    .map((session) => ({
      at: Math.max(
        session.finished ?? session.created,
        saved?.screen === 'session' &&
          saved.packageId === session.packageId &&
          saved.target === session.id
          ? saved.at
          : 0,
      ),
      packageId: session.packageId,
      stageId: session.kind === 'checkpoint' ? session.target : undefined,
      session,
    }))
  const latest = [...recentSessions, ...recentReads].sort(
    (a, b) => b.at - a.at,
  )[0]
  const book = books.find((item) => item.id === latest?.packageId) ?? books[0]
  const manifest = book?.manifest ?? bundled
  const all = manifest.worlds.flatMap((world) => world.stages)
  const record = new Map(
    progress
      .filter((item) => item.packageId === manifest.id)
      .map((item) => [item.stageId, item]),
  )
  const isDone = (id: string) =>
    book ? cleared(book, id, record.get(id)) : false
  const completed = all.filter((stage) => isDone(stage.id)).length
  const selected = all.find((stage) => stage.id === latest?.stageId)
  const activeCheckpoint =
    selected &&
    recentSessions.find(
      ({ session }) =>
        session.packageId === manifest.id &&
        session.kind === 'checkpoint' &&
        session.target === selected.id &&
        session.finished === null,
    )?.session
  // Older backups can contain a reader timestamp from the transition into a checkpoint.
  const explicitlyReadLater =
    activeCheckpoint &&
    saved?.screen === 'read' &&
    saved.packageId === manifest.id &&
    saved.target === selected?.id &&
    saved.at > activeCheckpoint.created
  const latestSession =
    latest && 'session' in latest
      ? latest.session
      : explicitlyReadLater
        ? undefined
        : activeCheckpoint
  const next = all.find((stage) => !isDone(stage.id))
  const stage = selected ?? next ?? all[0]
  const suggested =
    selected && isDone(selected.id) && latestSession?.finished != null
      ? next
      : undefined
  const session = suggested ? undefined : latestSession
  const lesson = suggested ?? stage
  const label = session
    ? session.finished === null
      ? '学習を再開'
      : '学習結果を見る'
    : suggested
      ? '次のレッスンへ'
      : selected
        ? '学習を再開'
        : '学習を始める'
  const title =
    session?.kind === 'checkpoint' && selected
      ? selected.title
      : (session?.title ?? lesson.title)
  const path = session
    ? [manifest.id, 'session', session.id]
    : [manifest.id, 'read', lesson.id]
  return {
    book,
    manifest,
    title,
    label,
    path,
    completed,
    total: all.length,
    minutes: session ? undefined : lesson.estimatedMinutes,
  }
}
