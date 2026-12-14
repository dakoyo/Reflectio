import { useLayoutEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Clock3,
  Flag,
  LocateFixed,
  MapPin,
} from 'lucide-react'
import { stages } from '../rpf/read'
import { blocks } from '../rpf/markdown'
import type { Stage } from '../rpf/schema'
import {
  cleared,
  db,
  savePosition,
  startSession,
  type StoredBook,
} from '../storage/db'
import type { Progress } from '../storage/models'
import { ComponentFrame } from '../genui/Frame'
import { go, run } from './common'
import { Markdown } from './Markdown'

export function StageMap({
  book,
  progress,
}: {
  book: StoredBook
  progress: Progress[]
}) {
  const all = stages(book),
    record = (id: string) => progress.find((p) => p.stageId === id)
  const done = (id: string) => cleared(book, id, record(id))
  const recent = [...progress]
    .filter((p) => all.some((s) => s.id === p.stageId))
    .sort((a, b) => b.viewedAt - a.viewedAt)
  const lastClear =
    recent
      .filter((p) => done(p.stageId))
      .sort((a, b) => (b.clearedAt ?? 0) - (a.clearedAt ?? 0))[0]?.stageId ??
    all[0].id
  const resume =
    recent.find((p) => !done(p.stageId))?.stageId ??
    all.find((s) => !done(s.id))?.id ??
    recent[0]?.stageId ??
    all[0].id
  const [selected, setSelected] = useState(resume),
    current = all.find((s) => s.id === selected) ?? all[0],
    rail = useRef<HTMLDivElement>(null)
  const y = (i: number) => (i % 2 === 0 ? 130 : 74)
  const width = Math.max(630, all.length * 188 + 92)
  const x = (i: number) => 86 + i * 188
  const path = all
    .map((_, i) =>
      i
        ? `C ${x(i) - 92} ${y(i - 1)} ${x(i) - 96} ${y(i)} ${x(i)} ${y(i)}`
        : `M ${x(i)} ${y(i)}`,
    )
    .join(' ')
  function locate(id: string) {
    setSelected(id)
    rail.current
      ?.querySelector<HTMLButtonElement>('[data-id="' + id + '"]')
      ?.scrollIntoView({
        block: 'nearest',
        inline: 'center',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
      })
  }
  return (
    <>
      <p className="kicker">
        <BookOpen size={16} />
        教科書
      </p>
      <h1>{book.manifest.title}</h1>
      <p className="intro">{book.manifest.description}</p>
      <div className="section-heading">
        <h2>ステージマップ</h2>
        <button className="utility" onClick={() => locate(lastClear)}>
          <LocateFixed size={16} />
          最新の学習地点へ
        </button>
      </div>
      <div
        ref={rail}
        className="map-rail"
        tabIndex={0}
        aria-label="ステージマップ 横スクロール"
      >
        <div className="map-inner" style={{ minWidth: width }}>
          <svg
            viewBox={`0 0 ${width} 240`}
            width="100%"
            preserveAspectRatio="none"
            height="240"
            aria-hidden="true"
          >
            <g fill="none" stroke="var(--route)" opacity=".4">
              {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                <path
                  key={i}
                  d={`M ${width - 190 + i * 10} -8 q 38 0 49 24 t 60 22 t 88 49`}
                />
              ))}
            </g>
            <g stroke="var(--route)" fill="var(--soft)" strokeWidth="1.6">
              {[42, 56, width - 83, width - 67, width - 54].map((px, i) => (
                <g
                  key={px}
                  transform={`translate(${px} ${i < 2 ? 45 + i * 5 : 173 + (i % 2) * 9})`}
                >
                  <path d="M0 4 V-3 M-5 0 L0 -10 L5 0 Z" />
                </g>
              ))}
            </g>
            <path d={path} fill="none" stroke="var(--route)" strokeWidth="13" />
            <path
              d={path}
              fill="none"
              stroke="var(--paper)"
              strokeWidth="2"
              strokeDasharray="5 7"
            />
          </svg>
          {all.map((s, i) => (
            <button
              className={
                'node ' +
                (selected === s.id ? 'selected ' : '') +
                (done(s.id) ? 'done' : record(s.id) ? 'started' : '') +
                (s.id === resume ? ' recommended' : '')
              }
              key={s.id}
              data-id={s.id}
              onClick={() => setSelected(s.id)}
              aria-pressed={s.id === selected}
              style={{ left: (x(i) / width) * 100 + '%', top: y(i) }}
            >
              <i>{done(s.id) ? <Check /> : String(i + 1).padStart(2, '0')}</i>
              <b>{s.title}</b>
              <small>
                {done(s.id) ? '攻略済み' : record(s.id) ? '学習中' : '未学習'}
              </small>
            </button>
          ))}
        </div>
      </div>
      <div className="stage-detail">
        <div>
          <p className="kicker">
            <MapPin size={15} />
            {
              book.manifest.worlds.find((w) =>
                w.stages.some((s) => s.id === current.id),
              )?.title
            }{' '}
            · ステージ {all.indexOf(current) + 1}
          </p>
          <h2>{current.title}</h2>
          <p>
            {current.estimatedMinutes && `約 ${current.estimatedMinutes} 分 · `}
            {book.checkpoints[current.checkpoint].questions.length} 問の章末問題
          </p>
        </div>
        <button
          className="primary"
          onClick={() => go(book.id, 'read', current.id)}
        >
          {record(current.id) ? '本文を開く' : '学習を始める'}
          <ArrowRight size={17} />
        </button>
      </div>
      <button
        className="text-button"
        onClick={() => go(book.id, 'read', resume)}
      >
        学習を続ける
        <ArrowRight size={16} />
      </button>
    </>
  )
}
export function Reader({ book, stage }: { book: StoredBook; stage: Stage }) {
  const saved = useLiveQuery(
    async () => (await db.progress.get([book.id, stage.id])) ?? null,
    [book.id, stage.id],
  )
  return saved === undefined ? null : (
    <ReaderBody book={book} stage={stage} initial={saved?.scroll ?? 0} />
  )
}
function ReaderBody({
  book,
  stage,
  initial,
}: {
  book: StoredBook
  stage: Stage
  initial: number
}) {
  const start = useRef(initial)
  useLayoutEffect(() => {
    const key = 'reflectio:reading-position'
    const scope = book.generation + '/' + stage.id
    let position = start.current
    // pagehide can end an IndexedDB transaction before the browser commits it.
    // This one-use tab-local copy covers a reload during the scroll debounce.
    try {
      const cached = sessionStorage.getItem(key)
      if (cached) {
        const [savedScope, offset] = cached.split('|')
        const y = Number(offset)
        if (savedScope === scope && Number.isFinite(y) && y >= 0) position = y
        sessionStorage.removeItem(key)
      }
    } catch {
      /* IndexedDB remains the durable source if tab storage is disabled. */
    }
    window.scrollTo(0, position)
    const save = () => run(() => savePosition(book.id, stage.id, position))
    save()
    let timer: ReturnType<typeof setTimeout>
    const scroll = () => {
      position = window.scrollY
      clearTimeout(timer)
      timer = setTimeout(save, 100)
    }
    const hide = () => {
      position = window.scrollY
      try {
        sessionStorage.setItem(key, scope + '|' + position)
      } catch {
        /* Saving to IndexedDB is still attempted below. */
      }
      save()
    }
    window.addEventListener('scroll', scroll)
    window.addEventListener('pagehide', hide)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('scroll', scroll)
      window.removeEventListener('pagehide', hide)
      save()
    }
  }, [book.id, book.generation, stage.id])
  const c = book.checkpoints[stage.checkpoint]
  return (
    <article className="reader">
      <button className="back" onClick={() => go(book.id)}>
        <ArrowLeft size={17} />
        ステージマップ
      </button>
      <p className="kicker">
        ステージ {stages(book).findIndex((s) => s.id === stage.id) + 1}　
        {stage.estimatedMinutes && (
          <>
            <Clock3 size={15} />
            {stage.estimatedMinutes} 分
          </>
        )}
      </p>
      <h1>{stage.title}</h1>
      {blocks(book.pages[stage.content], stage.content).map((b, i) =>
        b.kind === 'markdown' ? (
          <Markdown key={i} text={b.text} images={book.images} />
        ) : (
          <ComponentFrame
            key={i}
            packageId={book.id}
            stageId={stage.id}
            src={b.src}
            title={b.title}
            accent={book.manifest.accentColor}
            spec={book.components[b.src]}
            instance={i}
          />
        ),
      )}
      <section className="checkpoint">
        <Flag />
        <h2>{c.feedback ? '理解を確かめる' : '章末問題'}</h2>
        <p>
          全 {c.questions.length} 問 ·{' '}
          {c.feedback
            ? '回答ごとに解説を表示'
            : `合格ライン ${c.passingScorePercent ?? 80}%`}
        </p>
        <button
          className="primary"
          onClick={() =>
            run(async () =>
              go(
                book.id,
                'session',
                await startSession(book, {
                  kind: 'checkpoint',
                  target: stage.id,
                  title: c.feedback ? stage.title : stage.title + 'の章末問題',
                  feedback: c.feedback,
                  passing: c.passingScorePercent ?? 80,
                  revision: c.revision,
                  questions: c.questions,
                }),
              ),
            )
          }
        >
          {c.feedback ? '確認問題に進む' : '章末問題に挑戦'}
          <ArrowRight size={17} />
        </button>
      </section>
    </article>
  )
}
