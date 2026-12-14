import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArchiveRestore,
  ChevronRight,
  CloudOff,
  HardDrive,
  ShieldCheck,
} from 'lucide-react'
import { score } from '../domain/learning'
import { db } from '../storage/db'
import { BackupPanel } from './BackupPanel'
import { go } from './common'

export function MyPage() {
  const [backup, setBackup] = useState(false)
  const [offline, setOffline] = useState(!!navigator.serviceWorker?.controller)
  useEffect(() => {
    const worker = navigator.serviceWorker
    if (!worker) return
    const refresh = () => setOffline(!!worker.controller)
    worker.addEventListener('controllerchange', refresh)
    refresh()
    return () => worker.removeEventListener('controllerchange', refresh)
  }, [])
  const records = useLiveQuery(async () => {
    const [total, correct, days, sessions, books] = await Promise.all([
      db.attempts.count(),
      db.attempts.filter((attempt) => attempt.ok).count(),
      db.attempts.orderBy('day').uniqueKeys(),
      db.sessions.toArray(),
      db.books.toArray(),
    ])
    const titles = new Map(books.map((book) => [book.id, book.manifest.title]))
    const recent = sessions
      .filter(
        (session) => session.finished !== null && titles.has(session.packageId),
      )
      .sort((a, b) => (b.finished ?? 0) - (a.finished ?? 0))
      .slice(0, 8)
    return { total, correct, days: days.length, recent, titles }
  }, [])
  return (
    <>
      <header className="page-heading">
        <h1>マイページ</h1>
      </header>
      <section className="profile-section" aria-labelledby="records-heading">
        <h2 id="records-heading">学習記録</h2>
        {records && (
          <>
            <dl className="record-metrics">
              <div>
                <dt>学習した日</dt>
                <dd>
                  {records.days}
                  <small> 日</small>
                </dd>
              </div>
              <div>
                <dt>総回答数</dt>
                <dd>
                  {records.total}
                  <small> 問</small>
                </dd>
              </div>
              <div>
                <dt>正答率</dt>
                <dd>
                  {records.total ? (
                    <>
                      {Math.round((records.correct / records.total) * 100)}
                      <small>%</small>
                    </>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
            </dl>
            {records.recent.length > 0 && (
              <ul className="settings-list" aria-label="最近の学習結果">
                {records.recent.map((session) => (
                  <li key={session.id}>
                    <button
                      onClick={() =>
                        go(session.packageId, 'session', session.id)
                      }
                    >
                      <span>
                        <strong>{session.title}</strong>
                        <small>
                          {records.titles.get(session.packageId)} ·{' '}
                          {new Date(session.finished!).toLocaleDateString(
                            'ja-JP',
                            { month: 'numeric', day: 'numeric' },
                          )}
                        </small>
                      </span>
                      <span className="setting-value">
                        {Math.round(
                          score(session.questions, session.answers).percent,
                        )}
                        %
                      </span>
                      <ChevronRight size={17} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
      <section className="profile-section" aria-labelledby="settings-heading">
        <h2 id="settings-heading">アプリ設定</h2>
        <ul className="settings-list">
          <li>
            <button onClick={() => setBackup(true)}>
              <ArchiveRestore size={20} aria-hidden="true" />
              <span>バックアップ</span>
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </li>
          <li className="setting-row">
            <HardDrive size={20} aria-hidden="true" />
            <span>学習データ</span>
            <span className="setting-value">この端末に保存</span>
          </li>
          <li className="setting-row">
            {offline ? (
              <ShieldCheck size={20} aria-hidden="true" />
            ) : (
              <CloudOff size={20} aria-hidden="true" />
            )}
            <span>オフライン</span>
            <span className="setting-value">
              {offline ? '利用可能' : '待機中'}
            </span>
          </li>
        </ul>
      </section>
      {backup && <BackupPanel close={() => setBackup(false)} />}
    </>
  )
}
