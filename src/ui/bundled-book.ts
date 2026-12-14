import bundled from '../../content/courses/fe/manifest.json'
import { db, commitBook } from '../storage/db'
import { inspectFile } from '../rpf/import'

export { bundled }

export async function openBundledBook() {
  if (await db.books.get(bundled.id)) return
  const response = await fetch('/fe.zip')
  if (!response.ok) throw Error('教材を読み込めませんでした。')
  const archive = await response.blob()
  const book = await inspectFile(archive)
  if (book.manifest.id !== bundled.id) throw Error('教材IDが一致しません。')
  try {
    await commitBook(book, archive, null)
  } catch (error) {
    if (!(await db.books.get(bundled.id))) throw error
  }
}
