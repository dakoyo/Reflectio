import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, BookOpen, Clock3 } from 'lucide-react'
import manifest from '../../content/courses/fe/manifest.json'
import checkpoint from '../../content/courses/fe/checkpoints/radix.json'
import cover from '../../samples/information/cover.png'
import { inspectFile } from '../rpf/import'
import { commitBook, db } from '../storage/db'
import { go, run } from './common'

const stage = manifest.worlds[0].stages[0]
const packageId = manifest.id

export function FeaturedLesson() {
  const [opening, setOpening] = useState(false)
  const resume = useLiveQuery(async () => {
    const book = await db.books.get(packageId)
    if (
      book &&
      !book.manifest.worlds.some((w) => w.stages.some((s) => s.id === stage.id))
    ) {
      return { label: '教材を開く', path: [packageId] }
    }
    const sessions = await db.sessions
      .where('[packageId+kind]')
      .equals([packageId, 'checkpoint'])
      .filter((s) => s.target === stage.id)
      .toArray()
    const latest = sessions.sort((a, b) => b.created - a.created)[0]
    const progress = await db.progress.get([packageId, stage.id])
    if (
      latest &&
      (latest.finished === null ||
        !progress ||
        progress.viewedAt <= latest.finished)
    )
      return {
        label: latest.finished === null ? '学習を再開' : '学習結果を見る',
        path: [packageId, 'session', latest.id],
      }
    return {
      label: progress ? '学習を再開' : '学習を始める',
      path: [packageId, 'read', stage.id],
    }
  }, [])
  async function openLesson() {
    if (!resume) return
    setOpening(true)
    try {
      if (!(await db.books.get(packageId))) {
        const response = await fetch('/fe.zip')
        if (!response.ok) throw Error('教材を読み込めませんでした。')
        const archive = await response.blob()
        const book = await inspectFile(archive)
        if (book.manifest.id !== packageId)
          throw Error('教材IDが一致しません。')
        try {
          await commitBook(book, archive, null)
        } catch (error) {
          // Two tabs can open the bundled course for the first time together.
          if (!(await db.books.get(packageId))) throw error
        }
      }
      go(...resume.path)
    } finally {
      setOpening(false)
    }
  }
  return (
    <section className="feature" aria-label="基数変換のレッスン">
      <div className="feature-art">
        <img src={cover} alt="" />
      </div>
      <div className="feature-copy">
        <span className="feature-label">
          <BookOpen size={15} />
          {manifest.title} · 基礎理論
        </span>
        <h2>{stage.title}</h2>
        <p>ビットを動かして、2進数と10進数を行き来しよう。</p>
        <div className="meta">
          <span>
            <Clock3 />約 {stage.estimatedMinutes} 分
          </span>
          <span>確認・演習 {checkpoint.questions.length} 問</span>
        </div>
        <button
          className="cream"
          onClick={() => run(openLesson)}
          disabled={!resume || opening}
        >
          {opening ? '教材を開いています…' : (resume?.label ?? '読み込み中…')}
          <ArrowRight size={17} />
        </button>
      </div>
    </section>
  )
}
