import { useEffect, useLayoutEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { BookOpen, ClipboardList, House, Layers3 } from 'lucide-react'
import { Brand, accentStyle, go } from './common'
import { db, type StoredBook } from '../storage/db'
import { stages } from '../rpf/read'
import { Practice } from './Practice'
import { Exams } from './Exams'
import { SessionPage } from './Session'
import { StageMap, Reader } from './Textbook'
export default function Package({
  book,
  route,
}: {
  book: StoredBook
  route: string[]
}) {
  const progress = useLiveQuery(
    () => db.progress.where('packageId').equals(book.id).toArray(),
    [book.id],
  )
  const [dark, setDark] = useState(
    matchMedia('(prefers-color-scheme: dark)').matches,
  )
  useEffect(() => {
    const m = matchMedia('(prefers-color-scheme: dark)'),
      fn = () => setDark(m.matches)
    m.addEventListener('change', fn)
    return () => m.removeEventListener('change', fn)
  }, [])
  const screenKey = route.join('/')
  useLayoutEffect(() => {
    if (!screenKey.startsWith('read/')) window.scrollTo(0, 0)
  }, [screenKey])
  if (!progress) return null
  const [screen, target] = route
  const stage = stages(book).find((s) => s.id === target)
  const activeNav = screen === 'read' ? '' : (screen ?? '')
  const nav = [
    { id: 'home', label: 'ホーム', icon: House },
    { id: '', label: '教科書', icon: BookOpen },
    { id: 'practice', label: '演習', icon: Layers3 },
    { id: 'exams', label: 'テスト', icon: ClipboardList },
  ]
  return (
    <div
      className="workspace"
      style={
        {
          '--accent': accentStyle(book.manifest.accentColor, dark),
        } as React.CSSProperties
      }
    >
      <aside>
        <Brand />
        <div className="side-title">{book.manifest.title}</div>
        <nav>
          {nav.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              aria-current={activeNav === id ? 'page' : undefined}
              onClick={() => (id === 'home' ? go() : go(book.id, id))}
            >
              <Icon size={20} />
              {label}
            </button>
          ))}
        </nav>
      </aside>
      <main className="course">
        {screen === 'read' && stage ? (
          <Reader key={stage.id} book={book} stage={stage} />
        ) : screen === 'practice' ? (
          <Practice
            key={target}
            book={book}
            progress={progress}
            target={target}
          />
        ) : screen === 'exams' ? (
          <Exams book={book} />
        ) : screen === 'session' && target ? (
          <SessionPage book={book} id={target} />
        ) : (
          <StageMap book={book} progress={progress} />
        )}
      </main>
    </div>
  )
}
