import { useEffect, useState } from 'react'

export function useToday() {
  const [today, setToday] = useState(() => new Date())
  useEffect(() => {
    const midnight = new Date(today)
    midnight.setHours(24, 0, 0, 0)
    const refresh = () => setToday(new Date())
    const timer = setTimeout(
      refresh,
      Math.max(1, midnight.getTime() - Date.now()),
    )
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [today])
  return today
}
