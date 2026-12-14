import { rememberLearning } from './learning-location'
import { saveAnswer, recoverAnswer } from '../storage/answer-draft'
import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleCheck,
  CircleX,
  Clock3,
  Flag,
} from 'lucide-react'
import { correct, score, type Answer } from '../domain/learning'
import type { Question } from '../rpf/schema'
import { stages } from '../rpf/read'
import { db, changeSession, type StoredBook, type Change } from '../storage/db'
import type { Session } from '../storage/models'
import { Dialog, go, report, run } from './common'
import { Markdown } from './Markdown'
function answerLabel(q: Question, value: Answer): string {
  if (value === null || value === '') return '未回答'
  if (q.type === 'true-false') return value === true ? '正しい' : '誤り'
  if ('options' in q) {
    const ids = Array.isArray(value) ? value : [value]
    return (
      q.options
        .filter((o) => ids.includes(o.id))
        .map((o) => o.label)
        .join('、') || '未回答'
    )
  }
  return Array.isArray(value) ? value.join(' / ') : String(value)
}
function solution(q: Question) {
  return q.type === 'short-text'
    ? q.answer.join(' / ')
    : q.type === 'numeric'
      ? q.answer + (q.tolerance ? ' ± ' + q.tolerance : '')
      : answerLabel(q, q.answer)
}
function Fields({
  q,
  value: stored,
  disabled,
  save,
}: {
  q: Question
  value: Answer
  disabled: boolean
  save: (v: Answer) => Promise<void>
}) {
  const [value, setValue] = useState(stored),
    pending = useRef(0)
  useEffect(() => {
    if (!pending.current) setValue(stored)
  }, [stored])
  const update = (next: Answer) => {
    setValue(next)
    pending.current++
    void save(next)
      .catch((e) => {
        setValue(stored)
        report(e)
      })
      .finally(() => {
        pending.current--
      })
  }
  if (q.type === 'numeric' || q.type === 'short-text')
    return (
      <label className="text-field">
        {q.type === 'numeric' ? '数値で回答' : '文字で回答'}
        <input
          value={typeof value === 'string' ? value : ''}
          disabled={disabled}
          inputMode={q.type === 'numeric' ? 'decimal' : 'text'}
          maxLength={12000}
          onChange={(e) => update(e.target.value)}
        />
      </label>
    )
  const opts =
    q.type === 'true-false'
      ? [
          { id: true, label: '正しい' },
          { id: false, label: '誤り' },
        ]
      : q.options
  return (
    <div className="answers" role="group" aria-label="選択肢">
      {opts.map((o) => {
        const multi = q.type === 'multiple-choice',
          selected = multi
            ? Array.isArray(value) && value.includes(String(o.id))
            : value === o.id
        return (
          <label key={String(o.id)} className={selected ? 'picked' : ''}>
            <input
              type={multi ? 'checkbox' : 'radio'}
              name="answer"
              checked={selected}
              disabled={disabled}
              onChange={() => {
                if (multi) {
                  const list = Array.isArray(value) ? value : []
                  update(
                    selected
                      ? list.filter((v) => v !== o.id)
                      : [...list, String(o.id)],
                  )
                } else update(o.id)
              }}
            />
            {o.label}
          </label>
        )
      })}
    </div>
  )
}
const labels = { checkpoint: '章末問題', practice: '演習', exam: '模擬試験' }
function back(book: StoredBook, s: Session) {
  if (s.kind === 'checkpoint') go(book.id, 'read', s.target)
  else go(book.id, s.kind === 'exam' ? 'exams' : 'practice')
}
function Results({ book, s }: { book: StoredBook; s: Session }) {
  const result = score(s.questions, s.answers),
    pass = result.percent >= s.passing,
    practice = s.kind === 'practice'
  const byStage = [...new Set(s.questions.map((q) => q.stageId))]
  return (
    <article className="assessment">
      <button
        className="back"
        onClick={() => (s.feedback ? go() : back(book, s))}
      >
        <ArrowLeft size={16} />
        {s.feedback ? 'ホームに戻る' : labels[s.kind] + 'に戻る'}
      </button>
      {!s.feedback && s.title !== labels[s.kind] && (
        <p className="kicker">{s.title}</p>
      )}
      <h1>{s.feedback ? 'レッスン完了' : labels[s.kind] + 'の結果'}</h1>
      <section
        className={s.feedback ? 'score-box lesson-complete' : 'score-box'}
      >
        <div>
          <h2>
            {s.feedback
              ? s.title
              : practice
                ? '演習完了'
                : pass
                  ? '合格'
                  : '不合格'}
          </h2>
          <p>
            {s.questions.filter((q, i) => correct(q, s.answers[i])).length} /{' '}
            {s.questions.length} 問正解
          </p>
        </div>
        <strong>
          {result.earned} <small>/ {result.total} 点</small>
        </strong>
      </section>
      {s.kind === 'checkpoint' && (
        <button className="primary" onClick={() => go(book.id)}>
          ステージマップへ
          <ArrowRight size={16} />
        </button>
      )}
      <h2 className="subheading">ステージ別の成績</h2>
      {byStage.map((id) => {
        const list = s.questions
            .map((q, i) => ({ q, i }))
            .filter(({ q }) => q.stageId === id),
          stage = stages(book).find((v) => v.id === id),
          points = score(
            list.map((v) => v.q),
            list.map((v) => s.answers[v.i]),
          )
        return (
          <div className="breakdown" key={id}>
            <div>
              <b>{stage?.title ?? id}</b>
              <span>
                {points.earned} / {points.total} 点
              </span>
            </div>
            {stage && (
              <div>
                <button
                  className="utility"
                  onClick={() => go(book.id, 'read', id)}
                >
                  教科書を読む
                </button>
                <button
                  className="utility"
                  onClick={() => go(book.id, 'practice', id)}
                >
                  この範囲を演習
                </button>
              </div>
            )}
          </div>
        )
      })}
      <h2 className="subheading">回答と解説</h2>
      {s.questions.map((q, i) => (
        <details key={q.id} className="review">
          <summary>
            {correct(q, s.answers[i]) ? (
              <CircleCheck className="ok" />
            ) : (
              <CircleX className="wrong" />
            )}
            第 {i + 1} 問　{correct(q, s.answers[i]) ? '正解' : '不正解'}
          </summary>
          <Markdown text={q.prompt} images={book.images} />
          <p>あなたの回答　{answerLabel(q, s.answers[i])}</p>
          <p>
            <b>正答　{solution(q)}</b>
          </p>
          <Markdown text={q.explanation} images={book.images} />
        </details>
      ))}
    </article>
  )
}
export function SessionPage({ book, id }: { book: StoredBook; id: string }) {
  const s = useLiveQuery(() => db.sessions.get(id), [id])
  const [readyId, setReadyId] = useState('')
  useEffect(() => {
    let active = true
    run(async () => {
      await recoverAnswer(id)
      if (active) setReadyId(id)
    })
    return () => {
      active = false
    }
  }, [id])
  const belongsToBook = s?.packageId === book.id
  useEffect(() => {
    if (belongsToBook && s?.id === id) rememberLearning(book.id, 'session', id)
  }, [belongsToBook, s?.id, book.id, id])
  return readyId === id && s && s.packageId === book.id ? (
    s.finished === null ? (
      <Taking book={book} s={s} />
    ) : (
      <Results book={book} s={s} />
    )
  ) : (
    <p>回答記録を読み込んでいます。</p>
  )
}
function Taking({ book, s }: { book: StoredBook; s: Session }) {
  const [confirm, setConfirm] = useState(false),
    [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!s.deadline) return
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [s.deadline])
  const { index: i, questions } = s,
    q = questions[i],
    immediate = s.kind === 'practice' || s.feedback === 'immediate',
    checked = s.confirmed[i],
    answer = s.answers[i],
    last = i === questions.length - 1
  const answered =
    answer !== null &&
    answer !== '' &&
    (!Array.isArray(answer) || answer.length > 0)
  const act = (action: Change) => run(() => changeSession(s.id, action))
  const seconds = Math.max(0, Math.ceil(((s.deadline ?? now) - now) / 1000))
  return (
    <article className="assessment">
      <button
        className="back"
        onClick={() => (s.feedback ? go() : back(book, s))}
      >
        <ArrowLeft size={16} />
        保存して戻る
      </button>
      {s.feedback && (
        <p className="kicker">{last ? '仕上げの演習' : '確認問題'}</p>
      )}
      <h1>{s.title}</h1>
      <div className="question-head">
        <b>
          第 {i + 1} 問 <small>/ {questions.length} 問</small>
        </b>
        {s.deadline && (
          <span aria-label="残り時間">
            <Clock3 size={16} />
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
          </span>
        )}
      </div>
      <progress
        aria-label="問題の進捗"
        className="q-progress"
        max={questions.length}
        value={i + 1}
      />
      {s.kind === 'exam' && (
        <div className="question-jump" aria-label="問題移動">
          {questions.map((item, n) => (
            <button
              key={item.id}
              className={i === n ? 'current' : ''}
              aria-label={`第${n + 1}問へ${s.flags[n] ? ' 見直し' : ''}${s.answers[n] !== null ? ' 回答済み' : ''}`}
              onClick={() => act({ type: 'move', index: n })}
            >
              {n + 1}
              {s.flags[n] ? (
                <Flag size={12} />
              ) : s.answers[n] !== null ? (
                <Check size={12} />
              ) : null}
            </button>
          ))}
        </div>
      )}
      <section className="question">
        <Markdown text={q.prompt} images={book.images} />
        <Fields
          key={s.id + q.id}
          q={q}
          value={answer}
          disabled={checked}
          save={(value) => saveAnswer(s.id, i, value)}
        />
      </section>
      {s.kind === 'exam' && (
        <button
          className="text-button"
          aria-pressed={s.flags[i]}
          onClick={() => act({ type: 'flag', index: i })}
        >
          <Flag size={16} />
          {s.flags[i] ? '見直しを解除' : '見直しに追加'}
        </button>
      )}
      {immediate && checked && (
        <div
          role="status"
          className={'feedback ' + (correct(q, answer) ? 'success' : 'failure')}
        >
          <h3>
            {correct(q, answer) ? <CircleCheck /> : <CircleX />}
            {correct(q, answer) ? '正解' : '不正解'}
          </h3>
          <p>正答　{solution(q)}</p>
          <Markdown text={q.explanation} images={book.images} />
        </div>
      )}
      <div className="question-actions">
        {!immediate && i > 0 && (
          <button onClick={() => act({ type: 'move', index: i - 1 })}>
            <ArrowLeft size={16} />
            前の問題
          </button>
        )}
        {immediate && !checked ? (
          <button
            className="primary"
            disabled={!answered}
            onClick={() => {
              act({ type: 'confirm', index: i })
              navigator.vibrate?.(18)
            }}
          >
            回答を確定
          </button>
        ) : !last ? (
          <button
            className="primary"
            onClick={() => act({ type: 'move', index: i + 1 })}
          >
            次の問題
            <ArrowRight size={16} />
          </button>
        ) : (
          <button
            className="primary"
            onClick={() =>
              immediate ? act({ type: 'finish' }) : setConfirm(true)
            }
          >
            {immediate ? '結果を見る' : '提出する'}
          </button>
        )}
        {s.kind === 'exam' && !last && (
          <button onClick={() => setConfirm(true)}>提出する</button>
        )}
      </div>
      {confirm && (
        <Dialog title="回答を提出しますか？" close={() => setConfirm(false)}>
          <p>
            未回答は{' '}
            {
              s.answers.filter(
                (a) =>
                  a === null || a === '' || (Array.isArray(a) && !a.length),
              ).length
            }{' '}
            問です。提出後に採点結果と解説を表示します。
          </p>
          <button className="primary" onClick={() => act({ type: 'finish' })}>
            提出して採点
          </button>
        </Dialog>
      )}
    </article>
  )
}
