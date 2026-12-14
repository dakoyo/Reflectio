import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Layers3, Target } from 'lucide-react'
import { selectPractice } from '../domain/learning'
import { stages } from '../rpf/read'
import {
  db,
  practiceReviews,
  startSession,
  cleared,
  type StoredBook,
} from '../storage/db'
import type { Progress, Session, PracticeOptions } from '../storage/models'
import { go, run } from './common'
interface Props {
  book: StoredBook
  progress: Progress[]
  target?: string
}
export function Practice(props: Props) {
  const history = useLiveQuery(
    () =>
      db.sessions
        .where('[packageId+kind]')
        .equals([props.book.id, 'practice'])
        .sortBy('created'),
    [props.book.id],
  )
  if (!history) return null
  return (
    <PracticeForm
      {...props}
      active={history.find((s) => s.finished === null)}
      previous={history.at(-1)?.practiceOptions}
    />
  )
}
function PracticeForm({
  book,
  progress,
  target,
  active,
  previous,
}: Props & { active?: Session; previous?: PracticeOptions }) {
  const all = stages(book)
  const [scope, setScope] = useState<PracticeOptions['scope']>(
    target ? 'selected' : (previous?.scope ?? 'cleared'),
  )
  const [selected, setSelected] = useState<string[]>(
    target
      ? [target]
      : (previous?.selected.filter((id) => all.some((s) => s.id === id)) ?? []),
  )
  const [weak, setWeak] = useState(previous?.weak ?? true),
    [count, setCount] = useState(previous?.count ?? 10)
  const allowed =
    scope === 'all'
      ? null
      : scope === 'selected'
        ? new Set(selected)
        : new Set(
            progress
              .filter((p) => cleared(book, p.stageId, p))
              .map((p) => p.stageId),
          )
  const available = book.practice.filter(
    (q) => !allowed || allowed.has(q.stageId),
  ).length
  async function start() {
    const reviews = await practiceReviews(book.id, book.practice)
    const questions = selectPractice(
      book.practice,
      allowed,
      count,
      weak,
      reviews,
    )
    const id = await startSession(book, {
      kind: 'practice',
      target: 'practice',
      title: '演習',
      passing: 0,
      questions,
      practiceOptions: { scope, selected, weak, count },
    })
    go(book.id, 'session', id)
  }
  return (
    <>
      <p className="kicker">
        <Layers3 size={16} />
        {book.manifest.title}
      </p>
      <h1>演習</h1>
      {active ? (
        <section className="panel">
          <h2>進行中の演習</h2>
          <p>
            {active.confirmed.filter(Boolean).length} /{' '}
            {active.questions.length} 問 回答済み
          </p>
          <button
            className="primary"
            onClick={() => go(book.id, 'session', active.id)}
          >
            演習を再開
            <ArrowRight size={16} />
          </button>
        </section>
      ) : (
        <section className="panel practice-config">
          <fieldset>
            <legend>出題範囲</legend>
            <div className="options">
              {(
                [
                  ['cleared', '攻略済みのステージ'],
                  ['selected', 'ステージを選ぶ'],
                  ['all', '教材全体'],
                ] as const
              ).map(([id, label]) => (
                <label key={id}>
                  <input
                    type="radio"
                    name="scope"
                    checked={scope === id}
                    onChange={() => setScope(id)}
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          {scope === 'selected' && (
            <fieldset>
              <legend>対象ステージ</legend>
              {all.map((s) => (
                <label key={s.id}>
                  <input
                    type="checkbox"
                    checked={selected.includes(s.id)}
                    onChange={() =>
                      setSelected((v) =>
                        v.includes(s.id)
                          ? v.filter((i) => i !== s.id)
                          : [...v, s.id],
                      )
                    }
                  />
                  {s.title}
                </label>
              ))}
            </fieldset>
          )}
          <div className="form-row">
            <label htmlFor="count">出題数</label>
            <select
              id="count"
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
            >
              {[5, 10, 20, 30].map((n) => (
                <option key={n} value={n}>
                  {n} 問
                </option>
              ))}
            </select>
          </div>
          <label className="switch-row">
            <span>
              <Target size={16} />
              苦手問題を優先
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={weak}
              onChange={(e) => setWeak(e.target.checked)}
            />
          </label>
          {available ? (
            <div className="form-foot">
              <small>
                対象 {available} 問から {Math.min(available, count)} 問を出題
              </small>
              <button className="primary" onClick={() => run(start)}>
                演習を始める
                <ArrowRight size={16} />
              </button>
            </div>
          ) : (
            <div className="empty">
              <p>この範囲には演習問題がありません。</p>
              {scope !== 'all' && book.practice.length > 0 && (
                <button onClick={() => setScope('all')}>
                  教材全体から選ぶ
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </>
  )
}
