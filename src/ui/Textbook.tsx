import { useLayoutEffect, useRef } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Clock3,
  LocateFixed,
  Play,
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
import { sourcePath, type LinkSource } from '../rpf/links'
import { go, run } from './common'
import { Markdown } from './Markdown'
import { rememberLearning } from './learning-location'

export function StageMap({
  book,
  progress,
}: {
  book: StoredBook
  progress: Progress[]
}) {
  const all = stages(book)
  const records = new Map(progress.map((item) => [item.stageId, item]))
  const done = (id: string) => cleared(book, id, records.get(id))
  const recent = progress.filter((item) =>
    all.some((stage) => stage.id === item.stageId),
  )
  const completed = all.filter((stage) => done(stage.id)).length
  const lastClear = recent
    .filter((item) => done(item.stageId))
    .sort((a, b) => (b.clearedAt ?? 0) - (a.clearedAt ?? 0))[0]
  const next =
    recent
      .filter((item) => !done(item.stageId))
      .sort((a, b) => b.viewedAt - a.viewedAt)[0]?.stageId ??
    all.find((stage) => !done(stage.id))?.id
  const active =
    useLiveQuery(
      () =>
        db.sessions
          .where('[packageId+kind]')
          .equals([book.id, 'checkpoint'])
          .filter((session) => session.finished === null)
          .toArray(),
      [book.id],
    ) ?? []
  const roadmap = useRef<HTMLElement>(null)

  function locate() {
    const target = roadmap.current?.querySelector<HTMLButtonElement>(
      '[data-stage="' + (lastClear?.stageId ?? next ?? all[0].id) + '"]',
    )
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({
      block: 'center',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    })
  }
  return (
    <section className="roadmap" ref={roadmap}>
      <div className="roadmap-heading">
        <div>
          <h2>ステージマップ</h2>
          <p>
            {completed} / {all.length} 完了
          </p>
        </div>
        {recent.length > 0 && (
          <button
            className="icon-button"
            aria-label="最新の学習地点へ"
            title="最新の学習地点へ"
            onClick={locate}
          >
            <LocateFixed size={20} aria-hidden="true" />
          </button>
        )}
      </div>
      {book.manifest.worlds.map((world) => (
        <section className="roadmap-world" key={world.id}>
          <h3>{world.title}</h3>
          <ol className="lesson-path">
            {world.stages.map((stage) => {
              const current = stage.id === next
              const complete = done(stage.id)
              const session = active.find((item) => item.target === stage.id)
              const status = complete
                ? '攻略済み'
                : session || records.has(stage.id)
                  ? '学習中'
                  : current
                    ? '次のレッスン'
                    : '未学習'
              return (
                <li key={stage.id}>
                  <button
                    data-stage={stage.id}
                    className="lesson-row"
                    aria-label={stage.title + ' ' + status}
                    onClick={() =>
                      session
                        ? go(book.id, 'session', session.id)
                        : go(book.id, 'read', stage.id)
                    }
                  >
                    <span
                      className={`lesson-node${complete ? ' done' : current ? ' current' : ''}`}
                      aria-hidden="true"
                    >
                      {complete ? (
                        <Check size={19} />
                      ) : current ? (
                        <Play size={16} />
                      ) : (
                        <span />
                      )}
                    </span>
                    <span className="lesson-row-copy">
                      <strong>{stage.title}</strong>
                      {(current || stage.estimatedMinutes) && (
                        <small>
                          {current && status}
                          {current && stage.estimatedMinutes && ' · '}
                          {stage.estimatedMinutes &&
                            stage.estimatedMinutes + '分'}
                        </small>
                      )}
                    </span>
                    <ChevronRight size={17} aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ol>
        </section>
      ))}
    </section>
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
    rememberLearning(book.id, 'read', stage.id)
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
  const lessonBlocks = blocks(book.pages[stage.content], stage.content)
  const sources = new Map<string, LinkSource>()
  lessonBlocks.forEach((block, instance) => {
    if (block.kind !== 'component') return
    const spec = book.components[block.src]
    if (spec.type === 'formula' || spec.type === 'stepper')
      sources.set(block.src, { src: block.src, instance, spec })
  })
  return (
    <article className="reader">
      <button className="back" onClick={() => go(book.id)}>
        <ArrowLeft size={17} />
        ステージマップ
      </button>
      <h1>{stage.title}</h1>
      {stage.estimatedMinutes && (
        <p className="lesson-time">
          <Clock3 size={16} aria-hidden="true" />
          {stage.estimatedMinutes}分
        </p>
      )}
      {lessonBlocks.map((b, i) => {
        if (b.kind === 'markdown')
          return <Markdown key={i} text={b.text} images={book.images} />
        const spec = book.components[b.src]
        const source = sourcePath(spec)
        return (
          <ComponentFrame
            key={book.generation + "/" + stage.id + "/" + i}
            generation={book.generation}
            packageId={book.id}
            stageId={stage.id}
            src={b.src}
            title={b.title}
            accent={book.manifest.accentColor}
            spec={spec}
            linkedSource={source ? sources.get(source) : undefined}
            instance={i}
          />
        )
      })}
      <section className="checkpoint">
        <h2 className="sr-only">{c.feedback ? '確認問題' : '章末問題'}</h2>
        <p>
          {c.questions.length} 問
          {!c.feedback && ` · 合格ライン ${c.passingScorePercent ?? 80}%`}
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
