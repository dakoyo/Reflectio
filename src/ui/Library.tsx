import { RepairAction } from './RepairAction'
import { diagnose, type Diagnostic } from '../rpf/diagnostic'
import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  Ellipsis,
  FileText,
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
import { buildCoursePrompt } from '../rpf/prompt'
import sample from '../../samples/information/manifest.json'
import sampleCover from '../../samples/information/cover.png'

const sampleDismissedKey = 'reflectio-sample-dismissed'

function isSampleDismissed() {
  try {
    return localStorage.getItem(sampleDismissedKey) === '1'
  } catch {
    return false
  }
}

function dismissSample() {
  try {
    localStorage.setItem(sampleDismissedKey, '1')
  } catch {
    // ignore storage quota / private mode errors
  }
}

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
    [error, setError] = useState<Diagnostic|null>(null)
  const [manage, setManage] = useState<StoredBook | null>(null),
    [remove, setRemove] = useState(false),
    [sampleDismissed, setSampleDismissed] = useState(isSampleDismissed)
  const [addMode, setAddMode] = useState<null | 'menu' | 'prompt'>(null),
    [topic, setTopic] = useState(''),
    [instructions, setInstructions] = useState(''),
    [copied, setCopied] = useState(false)
  const inspect = async (file: Blob) => {
    setBusy(true)
    setError(null)
    try {
      const book = await inspectFile(file)
      setPreview({ book, file, old: await db.books.get(book.manifest.id) })
    } catch (e) {
      setError(diagnose(e))
    } finally {
      setBusy(false)
    }
  }
  const openSample = () =>
    run(async () => {
      const r = await fetch(import.meta.env.BASE_URL + 'information.zip')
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
          onClick={() => {
            setCopied(false)
            setAddMode('menu')
          }}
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
          {!sampleDismissed && !books.some((book) => book.id === sample.id) && (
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
      {addMode && (
        <Dialog
          title={addMode === 'prompt' ? 'プロンプトを作成' : '教材を追加'}
          close={() => setAddMode(null)}
        >
          {addMode === 'menu' ? (
            <div className="actions">
              <button
                onClick={() => {
                  setCopied(false)
                  setAddMode('prompt')
                }}
              >
                <FileText size={18} aria-hidden="true" /> プロンプトを作成
              </button>
              <button
                onClick={() => {
                  setAddMode(null)
                  input.current?.click()
                }}
              >
                <FolderOpen size={18} aria-hidden="true" /> ZIPをアップロード
              </button>
            </div>
          ) : (
            <form
              className="prompt-form"
              onSubmit={(event) => {
                event.preventDefault()
                if (!topic.trim()) return
                run(async () => {
                  await navigator.clipboard.writeText(
                    buildCoursePrompt({ topic, instructions }),
                  )
                  setCopied(true)
                })
              }}
            >
              <label className="prompt-field">
                <span>教材の内容</span>
                <input
                  type="text"
                  value={topic}
                  onChange={(event) => {
                    setTopic(event.target.value)
                    setCopied(false)
                  }}
                  placeholder="例: 2の補数と負の数の表現"
                  required
                />
              </label>
              <label className="prompt-field">
                <span>追加の指示（任意）</span>
                <textarea
                  rows={3}
                  value={instructions}
                  onChange={(event) => {
                    setInstructions(event.target.value)
                    setCopied(false)
                  }}
                  placeholder="例: 初心者向けに具体例を多く"
                />
              </label>
              <div className="prompt-actions">
                <button type="button" onClick={() => setAddMode('menu')}>
                  戻る
                </button>
                <button
                  type="submit"
                  className="primary"
                  disabled={!topic.trim()}
                >
                  {copied ? (
                    <Check size={16} aria-hidden="true" />
                  ) : (
                    <Copy size={16} aria-hidden="true" />
                  )}
                  {copied ? 'コピーしました' : 'プロンプトをコピー'}
                </button>
              </div>
            </form>
          )}
        </Dialog>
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
          {Object.values(preview.book.components).some((c) => c.type === 'react') && (
            <p>本文を開くと、教材のReact部品が隔離された枠内で自動実行されます。提供元を確認してから追加し、部品に個人情報を入力しないでください。</p>
          )}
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
        <Dialog title="読み込みエラー" close={() => setError(null)}>
          <div className="repair">
            <div role="alert">
              <code>{error.location}</code>
              <p>{error.reason}</p>
            </div>
            <RepairAction problem={error} />
          </div>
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
                    if (manage.id === sample.id) {
                      dismissSample()
                      setSampleDismissed(true)
                    }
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
