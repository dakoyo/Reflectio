import { useRef, useState } from 'react'
import { Download, ArchiveRestore } from 'lucide-react'
import {
  backupLimit,
  exportBackup,
  occupied,
  restoreBackup,
} from '../storage/backup'
import type { Restore } from '../storage/backup-format'
import { validateOffThread } from '../rpf/import'
import { Dialog, download } from './common'
export function BackupPanel({ close }: { close: () => void }) {
  const input = useRef<HTMLInputElement>(null),
    [preview, setPreview] = useState<Restore | null>(null),
    [skip, setSkip] = useState<string[]>([]),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false)
  async function work(fn: () => Promise<void>) {
    setBusy(true)
    setMessage('')
    try {
      await fn()
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog title="バックアップ" close={close}>
      <p>
        教材ZIP、学習記録、進行中の回答をまとめて保存できます。ブラウザのデータを消去する前に書き出してください。
      </p>
      <div className="actions">
        <button
          disabled={busy}
          onClick={() =>
            void work(async () =>
              download(await exportBackup(), 'reflectio-backup.zip'),
            )
          }
        >
          <Download />
          バックアップを保存
        </button>
        <button disabled={busy} onClick={() => input.current?.click()}>
          <ArchiveRestore />
          復元ファイルを選択
        </button>
      </div>
      <input
        className="hidden"
        type="file"
        aria-label="バックアップZIP"
        accept=".zip"
        ref={input}
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          setPreview(null)
          if (f)
            void work(async () => {
              const data = await validateOffThread<Restore>(
                f,
                backupLimit,
                () =>
                  new Worker(
                    new URL('../storage/backup-worker.ts', import.meta.url),
                    { type: 'module' },
                  ),
              )
              const local = await occupied()
              setSkip(data.ids.filter((id) => local.has(id)))
              setPreview(data)
            })
        }}
      />
      {preview && (
        <section>
          <h3>復元内容を確認</h3>
          <p>
            対象 {preview.ids.length}{' '}
            件。端末に教材または記録があるIDはスキップします。
          </p>
          <p>
            追加　
            {preview.ids.filter((id) => !skip.includes(id)).join('、') ||
              'なし'}
            <br />
            スキップ　{skip.join('、') || 'なし'}
          </p>
          <button
            className="primary"
            disabled={busy}
            onClick={() =>
              void work(async () => {
                const count = await restoreBackup(preview)
                setMessage(count + ' 件を復元しました。')
                setPreview(null)
              })
            }
          >
            復元する
          </button>
        </section>
      )}
      {message && <p role="status">{message}</p>}
    </Dialog>
  )
}
