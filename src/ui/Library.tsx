import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowRight,
  Download,
  Ellipsis,
  FolderOpen,
  Layers3,
  Plus,
  Trash2,
} from 'lucide-react'
import {
  db,
  commitBook,
  cleared,
  differences,
  type StoredBook,
} from '../storage/db'
import { stages, type Book } from '../rpf/read'
import { inspectFile } from '../rpf/import'
import { Dialog, download, go, run } from './common'
import { asBlob } from '../rpf/binary'
import { BookCover } from './BookCover'
import { bundled, openBundledBook } from './bundled-book'
import sample from '../../samples/information/manifest.json'
import sampleCover from '../../samples/information/cover.png'

export function Library() {
  const books = useLiveQuery(
    () => db.books.orderBy('imported').reverse().toArray(),
    [],
  )
  const progress = useLiveQuery(() => db.progress.toArray(), []) ?? []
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
    [remove, setRemove] = useState(false)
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
      className={drag ? 'bookshelf dragging' : 'bookshelf'}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes('Files')) {
          event.preventDefault()
          setDrag(true)
        }
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setDrag(false)
      }}
      onDrop={(event) => {
        event.preventDefault()
        setDrag(false)
        if (event.dataTransfer.files[0] && !preview && !busy)
          void inspect(event.dataTransfer.files[0])
      }}
    >
      <header className="page-heading shelf-heading">
        <h1>本棚</h1>
        <button
          className="primary"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          <Plus size={18} aria-hidden="true" />
          教材を追加
        </button>
      </header>
      <input
        ref={input}
        type="file"
        className="hidden"
        accept=".zip"
        aria-label="教材ZIPを選択"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void inspect(file)
        }}
      />
      {busy && <p role="status">教材を読み込んでいます…</p>}
      {books && (
        <ul className="shelf-grid" aria-label="教材">
          {!books.some((book) => book.id === bundled.id) && (
            <li>
              <button
                className="shelf-book"
                aria-label={bundled.title}
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    setBusy(true)
                    try {
                      await openBundledBook()
                      go(bundled.id)
                    } finally {
                      setBusy(false)
                    }
                  })
                }
              >
                <BookCover id={bundled.id} title={bundled.title} />
              </button>
              <div className="shelf-meta">未学習</div>
            </li>
          )}
          {books.map((book) => {
            const lessons = stages(book)
            const count = lessons.filter((stage) =>
              cleared(
                book,
                stage.id,
                progress.find(
                  (item) =>
                    item.packageId === book.id && item.stageId === stage.id,
                ),
              ),
            ).length
            return (
              <li key={book.id}>
                <button
                  className="shelf-book"
                  aria-label={book.manifest.title}
                  onClick={() => go(book.id)}
                >
                  <BookCover
                    id={book.id}
                    title={book.manifest.title}
                    book={book}
                  />
                </button>
                <div className="shelf-meta">
                  <progress
                    aria-label={book.manifest.title + 'の進捗'}
                    value={count}
                    max={lessons.length}
                  />
                  <span>
                    {count}/{lessons.length}
                  </span>
                  <button
                    className="icon-button"
                    aria-label={book.manifest.title + 'の管理'}
                    onClick={() => {
                      setManage(book)
                      setRemove(false)
                    }}
                  >
                    <Ellipsis size={20} aria-hidden="true" />
                  </button>
                </div>
              </li>
            )
          })}
          {!books.some((book) => book.id === sample.id) && (
            <li>
              <button
                className="shelf-book"
                aria-label={sample.title + 'のサンプルを試す'}
                disabled={busy}
                onClick={openSample}
              >
                <BookCover
                  id={sample.id}
                  title={sample.title}
                  previewImage={sampleCover}
                />
              </button>
              <div className="shelf-meta">サンプル</div>
            </li>
          )}
        </ul>
      )}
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
                教材を本棚から削除します。学習記録は端末に残り、同じIDの教材を再追加すると利用できます。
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
    </div>
  )
}
