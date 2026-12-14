import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowRight,
  ArchiveRestore,
  BookOpen,
  Check,
  ChevronRight,
  Download,
  Ellipsis,
  Flame,
  FolderOpen,
  Layers3,
  LibraryBig,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  FileArchive,
} from 'lucide-react'
import {
  db,
  commitBook,
  cleared,
  differences,
  type StoredBook,
} from '../storage/db'
import { dayKey, studyStreak } from '../domain/learning'
import { stages, type Book } from '../rpf/read'
import { inspectFile } from '../rpf/import'
import { Brand, Dialog, download, go, LocalImage, run } from './common'
import { asBlob } from '../rpf/binary'
import { FeaturedLesson } from './FeaturedLesson'
import { BackupPanel } from './BackupPanel'
export function Library() {
  const books = useLiveQuery(
    () => db.books.orderBy('imported').reverse().toArray(),
    [],
  )
  const progress = useLiveQuery(() => db.progress.toArray(), []) ?? []
  const days = useLiveQuery(
    () => db.attempts.orderBy('day').uniqueKeys(),
    [],
  ) as string[] | undefined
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
  const seenDays = new Set(days),
    week = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today)
      d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + i)
      return d
    })
  const input = useRef<HTMLInputElement>(null),
    [busy, setBusy] = useState(false),
    [drag, setDrag] = useState(false)
  const [preview, setPreview] = useState<{
      book: Book
      file: Blob
      old?: StoredBook
    } | null>(null),
    [error, setError] = useState('')
  const [manage, setManage] = useState<StoredBook | null>(null),
    [remove, setRemove] = useState(false),
    [backup, setBackup] = useState(false)
  const [ready, setReady] = useState(!!navigator.serviceWorker?.controller)
  useLiveOffline(setReady)
  const inspect = async (file: Blob) => {
    setBusy(true)
    setError('')
    try {
      const book = await inspectFile(file)
      setPreview({ book, file, old: await db.books.get(book.manifest.id) })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  const openSample = () =>
    run(async () => {
      const r = await fetch('/information.zip')
      if (!r.ok) throw Error('サンプルを読み込めません')
      await inspect(await r.blob())
    })
  const diff = preview?.old ? differences(preview.old, preview.book) : null
  return (
    <div
      className="library-page"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        setDrag(false)
        if (e.dataTransfer.files[0] && !preview && !busy)
          void inspect(e.dataTransfer.files[0])
      }}
    >
      <header className="masthead">
        <div className="wrap mast-inner">
          <Brand />
          <div className="tools">
            <span
              className="offline"
              title={ready ? 'オフライン利用可' : '端末内に保存'}
            >
              <ShieldCheck size={16} />
              <span>{ready ? 'オフライン利用可' : '端末内に保存'}</span>
            </span>
            <button className="utility" onClick={() => setBackup(true)}>
              <ArchiveRestore size={16} />
              <span>バックアップ</span>
            </button>
          </div>
        </div>
      </header>
      <main className="wrap home">
        <div className="page-title">
          <div>
            <p className="date">
              {today.toLocaleDateString('ja-JP', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                weekday: 'long',
              })}
            </p>
            <h1>学習ライブラリ</h1>
          </div>
          <button
            className="primary"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            <Plus size={19} />
            教材を追加
          </button>
        </div>
        <input
          ref={input}
          type="file"
          className="hidden"
          accept=".zip"
          aria-label="教材ZIPを選択"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void inspect(f)
          }}
        />
        {busy && <p role="status">教材を検証しています…</p>}
        <div className="home-grid">
          <FeaturedLesson />
          <section className="activity">
            <div className="activity-head">
              <span className="flame">
                <Flame size={20} />
              </span>
              <h2>連続学習日数</h2>
            </div>
            <div className="streak">
              <b>{studyStreak(seenDays, today)}</b>
              <span>日</span>
            </div>
            <div className="week-title">
              今週の学習
              <span>
                {week[0].getMonth() + 1}/{week[0].getDate()} –{' '}
                {week[6].getMonth() + 1}/{week[6].getDate()}
              </span>
            </div>
            <div className="week">
              {week.map((d) => (
                <div
                  className={dayKey(d) === dayKey(today) ? 'today' : ''}
                  key={dayKey(d)}
                  aria-label={
                    dayKey(d) +
                    (seenDays.has(dayKey(d)) ? ' 学習済み' : ' 学習記録なし')
                  }
                >
                  <span>{'日月火水木金土'[d.getDay()]}</span>
                  <i>
                    {seenDays.has(dayKey(d)) ? <Check size={13} /> : <small />}
                  </i>
                </div>
              ))}
            </div>
          </section>
        </div>
        <section className="shelf">
          <div className="section-heading">
            <div>
              <LibraryBig size={23} />
              <h2>マイ教材</h2>
              <span className="count">{books?.length ?? 0} 冊</span>
            </div>
          </div>
          {!books?.some((b) => b.id === 'information-basics') && (
            <button
              className="sample-link"
              onClick={openSample}
              disabled={busy}
            >
              <BookOpen size={18} />
              サンプル教材「情報科学の基礎」を試す
              <ChevronRight size={16} />
            </button>
          )}
          {books?.map((b) => {
            const list = stages(b),
              count = list.filter((s) =>
                cleared(
                  b,
                  s.id,
                  progress.find(
                    (p) => p.packageId === b.id && p.stageId === s.id,
                  ),
                ),
              ).length
            return (
              <article className="book-row" key={b.id}>
                <button className="book-open" onClick={() => go(b.id)}>
                  {b.manifest.cover ? (
                    <LocalImage
                      blob={b.images[b.manifest.cover]}
                      className="thumb"
                    />
                  ) : (
                    <BookOpen />
                  )}
                  <div>
                    <h3>{b.manifest.title}</h3>
                    <span>
                      {count} / {list.length} ステージ攻略
                    </span>
                    <progress value={count} max={list.length} />
                  </div>
                  <ChevronRight />
                </button>
                <button
                  className="icon-button"
                  aria-label={b.manifest.title + 'の管理'}
                  onClick={() => {
                    setManage(b)
                    setRemove(false)
                  }}
                >
                  <Ellipsis />
                </button>
              </article>
            )
          })}
          <button
            className={'dropzone ' + (drag ? 'drag' : '')}
            onDragEnter={() => setDrag(true)}
            onDragLeave={() => setDrag(false)}
            onClick={() => input.current?.click()}
            disabled={busy}
          >
            <span className="zip-icon">
              <FileArchive size={26} />
            </span>
            <span>
              <strong>教材ZIPをインポート</strong>
              <small>ファイルを選択、またはここにドロップ</small>
            </span>
            <Upload size={18} />
          </button>
        </section>
      </main>
      {preview && (
        <Dialog
          title={preview.old ? '教材の更新を確認' : '教材を追加'}
          close={() => setPreview(null)}
        >
          <div className="preview-book">
            <Layers3 />
            <strong>{preview.book.manifest.title}</strong>
          </div>
          <p>{preview.book.manifest.description}</p>
          <p>
            v{preview.book.manifest.version} · {stages(preview.book).length}{' '}
            ステージ · 演習 {preview.book.practice.length} 問 · 試験{' '}
            {preview.book.exams.length} 件
          </p>
          {diff && (
            <div className="report">
              <p>
                学習履歴を保持して更新します。採点条件が変わった問題は習熟度を再計算します。
              </p>
              {Object.entries(diff).map(([k, v]) => (
                <p key={k}>
                  {{ changed: '変更', removed: '削除', added: '追加' }[k]}　
                  {v.join('、') || 'なし'}
                </p>
              ))}
            </div>
          )}
          <button
            className="primary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                setBusy(true)
                try {
                  await commitBook(
                    preview.book,
                    preview.file,
                    preview.old?.generation ?? null,
                  )
                  setPreview(null)
                  go(preview.book.manifest.id)
                } finally {
                  setBusy(false)
                }
              })
            }
          >
            {preview.old ? '更新する' : '追加して開く'}
            <ArrowRight size={16} />
          </button>
        </Dialog>
      )}
      {error && (
        <Dialog title="インポートできません" close={() => setError('')}>
          <pre role="alert">{error}</pre>
          <button
            onClick={() => run(() => navigator.clipboard.writeText(error))}
          >
            エラーをコピー
          </button>
        </Dialog>
      )}
      {manage && (
        <Dialog title={manage.manifest.title} close={() => setManage(null)}>
          {remove ? (
            <>
              <p>
                教材をライブラリから削除します。学習記録は端末に残り、同じIDの教材を再追加すると利用できます。
              </p>
              <button
                className="danger"
                onClick={() =>
                  run(async () => {
                    await db.transaction('rw', db.books, async () => {
                      if (
                        (await db.books.get(manage.id))?.generation !==
                        manage.generation
                      )
                        throw Error(
                          '教材が変更されました。管理画面を開き直してください。',
                        )
                      await db.books.delete(manage.id)
                    })
                    setManage(null)
                  })
                }
              >
                教材を削除する
              </button>
            </>
          ) : (
            <div className="actions">
              <button
                onClick={() => {
                  setManage(null)
                  input.current?.click()
                }}
              >
                <FolderOpen /> 更新ZIPを選択
              </button>
              <button
                onClick={() =>
                  download(
                    asBlob(manage.archive, 'application/zip'),
                    manage.id + '.zip',
                  )
                }
              >
                <Download /> 元のZIPを保存
              </button>
              <button onClick={() => setRemove(true)}>
                <Trash2 /> 教材を削除
              </button>
            </div>
          )}
        </Dialog>
      )}
      {backup && <BackupPanel close={() => setBackup(false)} />}
    </div>
  )
}
function useLiveOffline(set: (ready: boolean) => void) {
  useEffect(() => {
    const sw = navigator.serviceWorker
    if (!sw) return
    const changed = () => set(!!sw.controller)
    sw.addEventListener('controllerchange', changed)
    changed()
    return () => sw.removeEventListener('controllerchange', changed)
  }, [set])
}
