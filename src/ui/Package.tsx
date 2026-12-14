import { useEffect, useLayoutEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowLeft,
  BookOpen,
  ClipboardList,
  House,
  Layers3,
} from 'lucide-react'
import { accentStyle, go } from './common'
import { db, type StoredBook } from '../storage/db'
import { stages } from '../rpf/read'
import { Practice } from './Practice'
import { Exams } from './Exams'
import { SessionPage } from './Session'
import { StageMap, Reader } from './Textbook'
import { appSection } from './AppShell'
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
  const focused = Boolean(
    (screen === 'read' && stage) || (screen === 'session' && target),
  )
  const tabs = [
    { id: '', label: '学習', icon: BookOpen },
    { id: 'practice', label: '演習・復習', icon: Layers3 },
    ...(book.exams.length || screen === 'exams'
      ? [{ id: 'exams', label: '模擬試験', icon: ClipboardList }]
      : []),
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
      <header className="course-bar">
        <div className="course-bar-inner">
          {focused ? (
            <span className="course-bar-title">{book.manifest.title}</span>
          ) : (
            <button className="back" onClick={() => go(appSection, 'books')}>
              <ArrowLeft size={17} aria-hidden="true" />
              本棚
            </button>
          )}
          <button
            className="icon-button"
            aria-label="ホーム"
            onClick={() => go()}
          >
            <House size={20} aria-hidden="true" />
          </button>
        </div>
      </header>
      <main className={focused ? 'course focused-course' : 'course'}>
        {!focused && (
          <>
            <h1 className="course-title">{book.manifest.title}</h1>
            <nav className="course-tabs" aria-label="教材内のメニュー">
              {tabs.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  aria-current={(screen ?? '') === id ? 'page' : undefined}
                  onClick={() => go(book.id, id)}
                >
                  <Icon size={18} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </nav>
          </>
        )}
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
