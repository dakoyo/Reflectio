import { useEffect } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, changeSession } from '../storage/db'
import { run } from './common'
export function useExamExpiry() {
  const active = useLiveQuery(
    () =>
      db.sessions
        .filter(
          (s) =>
            s.kind === 'exam' && s.finished === null && s.deadline !== null,
        )
        .toArray(),
    [],
  )
  useEffect(() => {
    if (!active?.length) return
    const check = () => {
      for (const s of active)
        if (s.deadline !== null && s.deadline <= Date.now())
          run(() => changeSession(s.id, { type: 'clock' }))
    }
    const timer = setInterval(check, 1000)
    check()
    document.addEventListener('visibilitychange', check)
    window.addEventListener('pageshow', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('pageshow', check)
    }
  }, [active])
}
