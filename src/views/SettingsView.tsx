import { useCallback, useEffect, useState } from 'react'
import {
  DEFAULT_EPSILON,
  getEpsilon,
  MAX_EPSILON,
  MIN_EPSILON,
  setEpsilon,
} from '../settings'
import { formatTauriError } from '../tauriRuntime'
import { DatabaseLocationSection } from './DatabaseLocationSection'

export function SettingsView() {
  const [epsilon, setEpsilonValue] = useState(String(DEFAULT_EPSILON))
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      const current = await getEpsilon()
      setEpsilonValue(String(current))
    } catch (loadError: unknown) {
      setError(formatTauriError(loadError))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="settings-stack">
      <section className="card card--settings settings-panel settings-panel--suggestion" aria-label="設定">
        <div className="settings-panel__header">
          <span className="settings-panel__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.64 5.64l1.42 1.42M16.94 16.94l1.42 1.42M18.36 5.64l-1.42 1.42M7.06 16.94l-1.42 1.42" />
              <circle cx="12" cy="12" r="4" />
            </svg>
          </span>
          <div className="card__section">
            <h2 className="card__heading">提案の設定</h2>
            <p className="card__hint">
              0に近いほどこの時間帯のやる気実績を優先し、1に近いほど無作為に選びます。
            </p>
          </div>
        </div>

        <div className="settings-panel__body">
          {error !== null && <p className="form-error settings-notice">{error}</p>}
          {message !== null && <p className="form-success settings-notice">{message}</p>}

          <form
            className="settings-form"
            onSubmit={(event) => {
              event.preventDefault()
              void (async () => {
                setIsBusy(true)
                setError(null)
                setMessage(null)
                try {
                  const value = Number(epsilon)
                  await setEpsilon(value)
                  setMessage('設定を保存しました')
                } catch (saveError: unknown) {
                  setError(formatTauriError(saveError))
                } finally {
                  setIsBusy(false)
                }
              })()
            }}
          >
            <label className="field settings-field">
              <span className="field__label">無作為に選ぶ割合（0〜1）</span>
              <input
                className="field-input settings-input settings-input--number"
                type="number"
                min={MIN_EPSILON}
                max={MAX_EPSILON}
                step="0.05"
                value={epsilon}
                disabled={isBusy}
                onChange={(event) => setEpsilonValue(event.target.value)}
              />
            </label>
            <button className="btn btn--primary" type="submit" disabled={isBusy}>
              保存
            </button>
          </form>
        </div>
      </section>

      <DatabaseLocationSection />
    </div>
  )
}
