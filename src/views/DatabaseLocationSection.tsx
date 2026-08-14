import { useCallback, useEffect, useState } from 'react'
import { open, save } from '@tauri-apps/plugin-dialog'
import {
  getDatabaseLocation,
  resetDatabaseLocation,
  setDatabasePathCopy,
  setDatabasePathOpen,
  type DatabaseLocationInfo,
} from '../databaseLocation'
import { formatTauriError } from '../tauriRuntime'

const RESTART_MESSAGE = '保存しました。アプリを再起動すると反映されます。'

export function DatabaseLocationSection() {
  const [info, setInfo] = useState<DatabaseLocationInfo | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)

  const reload = useCallback(async () => {
    setError(null)
    try {
      setInfo(await getDatabaseLocation())
    } catch (loadError: unknown) {
      setError(formatTauriError(loadError))
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const run = useCallback(async (action: () => Promise<boolean>) => {
    setIsBusy(true)
    setError(null)
    setMessage(null)
    try {
      const changed = await action()
      if (!changed) {
        return
      }
      await reload()
      setMessage(RESTART_MESSAGE)
    } catch (actionError: unknown) {
      setError(formatTauriError(actionError))
    } finally {
      setIsBusy(false)
    }
  }, [reload])

  return (
    <section className="card card--settings settings-panel settings-panel--database" aria-label="データベース">
      <div className="settings-panel__header">
        <span className="settings-panel__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <ellipse cx="12" cy="5.5" rx="7" ry="3" />
            <path d="M5 5.5v6c0 1.66 3.13 3 7 3s7-1.34 7-3v-6" />
            <path d="M5 11.5v6c0 1.66 3.13 3 7 3s7-1.34 7-3v-6" />
          </svg>
        </span>
        <div className="card__section">
          <h2 className="card__heading">データベース</h2>
          <p className="card__hint">
            タスクと履歴を保存する SQLite ファイルの場所です。変更はアプリ再起動後に反映されます。
          </p>
        </div>
      </div>

      <div className="settings-panel__body">
        {error !== null && <p className="form-error settings-notice">{error}</p>}
        {message !== null && <p className="form-success settings-notice">{message}</p>}

        <label className="field settings-field">
          <span className="field__label">現在の場所</span>
          <input
            className="field-input field-input--path settings-input settings-input--path"
            type="text"
            readOnly
            value={info?.path ?? '読み込み中…'}
            title={info?.path ?? undefined}
          />
        </label>

        <div className="button-row">
          <button
            className="btn btn--primary"
            type="button"
            disabled={isBusy}
            onClick={() => {
              void run(async () => {
                const path = await save({
                  defaultPath: 'okorunner.db',
                  filters: [{ name: 'SQLite', extensions: ['db'] }],
                })
                if (path === null) {
                  return false
                }
                await setDatabasePathCopy(path)
                return true
              })
            }}
          >
            コピーして切替…
          </button>
          <button
            className="btn"
            type="button"
            disabled={isBusy}
            onClick={() => {
              void run(async () => {
                const path = await open({
                  multiple: false,
                  filters: [{ name: 'SQLite', extensions: ['db'] }],
                })
                if (path === null || Array.isArray(path)) {
                  return false
                }
                await setDatabasePathOpen(path)
                return true
              })
            }}
          >
            既存を開く…
          </button>
          <button
            className="btn"
            type="button"
            disabled={isBusy || info === null || !info.isCustom}
            onClick={() => {
              void run(async () => {
                await resetDatabaseLocation()
                return true
              })
            }}
          >
            標準に戻す
          </button>
        </div>
      </div>
    </section>
  )
}
