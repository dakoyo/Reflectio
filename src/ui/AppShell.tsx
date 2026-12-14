import { useLayoutEffect, type ReactNode } from 'react'
import { House, LibraryBig, UserRound } from 'lucide-react'
import { Brand, go } from './common'

export const appSection = '~'
export type AppPage = 'home' | 'books' | 'me'

const destinations = [
  { id: 'home', label: 'ホーム', icon: House },
  { id: 'books', label: '本棚', icon: LibraryBig },
  { id: 'me', label: 'マイページ', icon: UserRound },
] as const

export function AppShell({
  page,
  children,
}: {
  page: AppPage
  children: ReactNode
}) {
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [page])
  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <Brand />
        <nav className="app-nav" aria-label="メインナビゲーション">
          {destinations.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              aria-current={page === id ? 'page' : undefined}
              onClick={() => (id === 'home' ? go() : go(appSection, id))}
            >
              <Icon size={21} strokeWidth={1.8} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </aside>
      <main className={`app-main app-${page}`}>{children}</main>
    </div>
  )
}
