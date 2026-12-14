import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, ClipboardList } from 'lucide-react'
import { score } from '../domain/learning'
import { db, startSession, type StoredBook } from '../storage/db'
import { go, run } from './common'
export function Exams({ book }: { book: StoredBook }) {
  const history =
    useLiveQuery(
      () =>
        db.sessions
          .where('[packageId+kind]')
          .equals([book.id, 'exam'])
          .toArray(),
      [book.id],
    ) ?? []
  const finished = history
    .filter((s) => s.finished !== null)
    .sort((a, b) => (b.finished ?? 0) - (a.finished ?? 0))
  return (
    <>
      <p className="kicker">
        <ClipboardList size={16} />
        {book.manifest.title}
      </p>
      <h1>模擬試験</h1>
      <div className="exam-list">
        {book.exams.map((e) => {
          const active = history.find(
            (s) => s.finished === null && s.target === e.id,
          )
          return (
            <section key={e.id} className="exam-row">
              <div>
                <h2>{e.title}</h2>
                <p>
                  {e.questions.length} 問 · {e.durationMinutes} 分 · 合格ライン{' '}
                  {e.passingScorePercent}%
                </p>
              </div>
              <button
                className="primary"
                onClick={() =>
                  run(async () => {
                    if (active) {
                      go(book.id, 'session', active.id)
                      return
                    }
                    const questions = [...e.questions]
                    if (e.shuffleQuestions)
                      for (let i = questions.length - 1; i > 0; i--) {
                        const j = Math.floor(Math.random() * (i + 1))
                        ;[questions[i], questions[j]] = [
                          questions[j],
                          questions[i],
                        ]
                      }
                    go(
                      book.id,
                      'session',
                      await startSession(book, {
                        kind: 'exam',
                        title: e.title,
                        target: e.id,
                        passing: e.passingScorePercent,
                        minutes: e.durationMinutes,
                        questions,
                      }),
                    )
                  })
                }
              >
                {active ? '試験を再開' : '受験する'}
                <ArrowRight size={16} />
              </button>
            </section>
          )
        })}
        {!book.exams.length && <p>この教材には模擬試験がありません。</p>}
      </div>
      <h2>受験履歴</h2>
      {finished.length ? (
        finished.map((s) => (
          <button
            key={s.id}
            className="history-row"
            onClick={() => go(book.id, 'session', s.id)}
          >
            <span>
              {s.title}
              <small>
                {new Date(s.finished!).toLocaleString('ja-JP')} · v{s.version}
              </small>
            </span>
            <b>{Math.round(score(s.questions, s.answers).percent)}%</b>
            <ArrowRight size={16} />
          </button>
        ))
      ) : (
        <p className="muted">受験履歴はまだありません。</p>
      )}
    </>
  )
}
