import { createRoot } from 'react-dom/client'
import { lazy, Suspense, useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Library } from './ui/Library'
import { Dialog } from './ui/common'
import { db } from './storage/db'
import { useExamExpiry } from './ui/useExamExpiry'
import './style.css'
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
const Package = lazy(() => import('./ui/Package'))

function App() {
  useExamExpiry()
  const [hash, setHash] = useState(location.hash),
    [error, setError] = useState('')
  useEffect(() => {
    const handle = () => {
        setHash(location.hash)
      },
      fail = (e: Event) => setError((e as CustomEvent<string>).detail)
    addEventListener('hashchange', handle)
    addEventListener('reflectio-error', fail)
    return () => {
      removeEventListener('hashchange', handle)
      removeEventListener('reflectio-error', fail)
    }
  }, [])
  const route = hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  const book = useLiveQuery(
    async () => (route[0] ? ((await db.books.get(route[0])) ?? null) : null),
    [route[0]],
  )
  return (
    <>
      {route[0] && book === undefined ? null : book ? (
        <Package key={book.id} book={book} route={route.slice(1)} />
      ) : (
        <Library />
      )}
      {error && (
        <Dialog title="操作を完了できませんでした" close={() => setError('')}>
          <p role="alert">{error}</p>
        </Dialog>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(
  <Suspense fallback={<p role="status">読み込み中…</p>}>
    <App />
  </Suspense>,
)
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  void navigator.serviceWorker.register('/sw.js').catch(() => {})
