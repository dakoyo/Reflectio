import { z } from 'zod'
import { uuid } from '../domain/uuid'
import type { Answer } from '../domain/learning'
import { answerSchema } from './models'
import { changeSession } from './db'

const draftSchema = z.object({
  token: z.uuid(),
  index: z.int().min(0).max(499),
  value: answerSchema,
})

// A reload can interrupt the IndexedDB transaction immediately after a tap.
// Keep the latest pending edit until that transaction commits.
function pending(id: string) {
  try {
    return localStorage.getItem('reflectio:pending-answer:' + id)
  } catch {
    return null
  }
}
function clear(id: string, saved: string) {
  if (pending(id) === saved)
    localStorage.removeItem('reflectio:pending-answer:' + id)
}
export async function saveAnswer(id: string, index: number, value: Answer) {
  const saved = JSON.stringify({ token: uuid(), index, value })
  try {
    localStorage.setItem('reflectio:pending-answer:' + id, saved)
  } catch {
    // IndexedDB remains available in some storage-limited contexts.
  }
  await changeSession(id, { type: 'answer', index, value })
  clear(id, saved)
}
export async function recoverAnswer(id: string) {
  const saved = pending(id)
  if (!saved) return
  let raw: unknown
  try {
    raw = JSON.parse(saved)
  } catch {
    clear(id, saved)
    return
  }
  const draft = draftSchema.safeParse(raw)
  if (draft.success) {
    await changeSession(id, {
      type: 'answer',
      index: draft.data.index,
      value: draft.data.value,
    })
  }
  clear(id, saved)
}
