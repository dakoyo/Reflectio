import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Check, Clock3, Flame } from 'lucide-react'
import { db } from '../storage/db'
import { dayKey, studyStreak } from '../domain/learning'
import { useToday } from './useToday'
import { go, run } from './common'
import { BookCover } from './BookCover'
import { openBundledBook } from './bundled-book'
import { homeLearning } from './learning-location'

export function Home() {
  const [opening, setOpening] = useState(false)
  const learning = useLiveQuery(homeLearning, [])
  const today = useToday()
  const activity = useLiveQuery(async () => {
    const days = await db.attempts.orderBy('day').uniqueKeys()
    return {
      days: new Set(days.map(String)),
      count: await db.attempts.where('day').equals(dayKey(today)).count(),
    }
  }, [dayKey(today)])
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today)
    date.setDate(today.getDate() - ((today.getDay() + 6) % 7) + index)
    return date
  })
  return (
    <>
      <header className="page-heading home-heading">
        <p className="subtle">
          {today.toLocaleDateString('ja-JP', {
            month: 'long',
            day: 'numeric',
            weekday: 'long',
          })}
        </p>
        <h1>ホーム</h1>
      </header>
      {learning && (
        <section className="continue-section" aria-labelledby="continue-title">
          <div className="continue-copy">
            <p className="course-name">{learning.manifest.title}</p>
            <h2 id="continue-title">{learning.title}</h2>
            {learning.minutes && (
              <p className="lesson-time">
                <Clock3 size={16} aria-hidden="true" />
                {learning.minutes}分
              </p>
            )}
            <button
              className="primary"
              disabled={opening}
              onClick={() =>
                run(async () => {
                  setOpening(true)
                  try {
                    if (!learning.book) await openBundledBook()
                    go(...learning.path)
                  } finally {
                    setOpening(false)
                  }
                })
              }
            >
              {opening ? '教材を開いています…' : learning.label}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
            <div className="continue-progress">
              <progress
                aria-label="教材の進捗"
                value={learning.completed}
                max={learning.total}
              />
              <span>
                {learning.completed} / {learning.total} 完了
              </span>
            </div>
          </div>
          <div className="continue-art">
            <BookCover
              id={learning.manifest.id}
              title={learning.manifest.title}
              book={learning.book}
            />
          </div>
        </section>
      )}
      {activity && (
        <section className="home-activity" aria-label="最近の学習">
          <div className="activity-metrics">
            <div>
              <span>今日の回答</span>
              <strong>
                {activity.count}
                <small> 問</small>
              </strong>
            </div>
            <div>
              <span>
                <Flame size={15} aria-hidden="true" />
                連続学習
              </span>
              <strong>
                {studyStreak(activity.days, today)}
                <small> 日</small>
              </strong>
            </div>
          </div>
          <div className="week-summary">
            <p>今週の学習</p>
            <ol className="week-strip">
              {week.map((date) => {
                const done = activity.days.has(dayKey(date))
                const current = dayKey(date) === dayKey(today)
                return (
                  <li
                    key={dayKey(date)}
                    className={current ? 'today' : undefined}
                  >
                    <span className="sr-only">
                      {date.toLocaleDateString('ja-JP')}{' '}
                      {done ? '学習済み' : '学習記録なし'}
                    </span>
                    <span aria-hidden="true">
                      {'日月火水木金土'[date.getDay()]}
                    </span>
                    <i aria-hidden="true">
                      {done ? <Check size={14} /> : <span />}
                    </i>
                  </li>
                )
              })}
            </ol>
          </div>
        </section>
      )}
    </>
  )
}
