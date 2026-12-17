import { createRoot } from 'react-dom/client'
import { lazy, Suspense, useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Library } from './ui/Library'
import { Home } from './ui/Home'
import { MyPage } from './ui/MyPage'
import { AppShell, appSection } from './ui/AppShell'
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
  const packageId = route[0] === appSection ? undefined : route[0]
  const page =
    route[0] === appSection && (route[1] === 'books' || route[1] === 'me')
      ? route[1]
      : 'home'
  const book = useLiveQuery(
    async () => (packageId ? ((await db.books.get(packageId)) ?? null) : null),
    [packageId],
  )
  return (
    <>
      {packageId && book?.id === packageId ? (
        <Package key={packageId} book={book} route={route.slice(1)} />
      ) : packageId && book === undefined ? (
        <p role="status">読み込み中…</p>
      ) : (
        <AppShell page={page}>
          {page === 'books' ? (
            <Library />
          ) : page === 'me' ? (
            <MyPage />
          ) : (
            <Home />
          )}
        </AppShell>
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
  void navigator.serviceWorker
    .register(import.meta.env.BASE_URL + 'sw.js')
    .catch(() => {})
