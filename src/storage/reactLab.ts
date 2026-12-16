import { db } from './db'
import type { ComponentState } from './models'

export type Placement = Pick<
  ComponentState,
  'packageId' | 'stageId' | 'src' | 'instance'
>
const keyOf = (p: Placement): [string, string, string, number] => [
  p.packageId,
  p.stageId,
  p.src,
  p.instance,
]
const prefix = 'react:'
const validKey = /^[a-z][a-z0-9_-]{0,47}$/

export function parseChange(data: unknown) {
  if (
    !data ||
    typeof data !== 'object' ||
    Object.keys(data).length !== 2 ||
    !('key' in data) ||
    typeof data.key !== 'string' ||
    !validKey.test(data.key) ||
    !('value' in data) ||
    typeof data.value !== 'number' ||
    !Number.isFinite(data.value)
  )
    return
  return { key: data.key, value: data.value }
}

export async function readLab(p: Placement) {
  const row = await db.components.get(keyOf(p))
  const values: Record<string, number> = {}
  for (const [key, value] of Object.entries(row?.state ?? {})) {
    if (
      key.startsWith(prefix) &&
      validKey.test(key.slice(prefix.length)) &&
      typeof value === 'number'
    )
      values[key.slice(prefix.length)] = value
  }
  return values
}

export async function saveLab(
  p: Placement,
  generation: string,
  change: NonNullable<ReturnType<typeof parseChange>>,
) {
  await db.transaction('rw', db.books, db.components, async () => {
    const book = await db.books.get(p.packageId)
    if (
      book?.generation !== generation ||
      (book.components[p.src] ?? book.components[p.src.replace(/\.json$/,'.tsx')])?.type !== 'react'
    )
      throw new Error('教材が更新されました')
    const row = await db.components.get(keyOf(p))
    const state = { ...row?.state, [prefix + change.key]: change.value }
    if (Object.keys(state).length > 32) throw new Error('保存項目が多すぎます')
    await db.components.put({ ...p, value: row?.value ?? 0, state })
  })
}
