import { useEffect, useRef, useState } from 'react'
import { fastPath, type FastStatus } from '../shared/contract.ts'

export function FastMode({ sessionId, modelId }: { sessionId: string; modelId: string }) {
  const [current, setCurrent] = useState<FastStatus>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  const lifetime = useRef<AbortController | null>(null)
  const params = new URLSearchParams({ session: sessionId, model: modelId })
  const path = fastPath + '?' + params
  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    void fetch(path, { signal: controller.signal, cache: 'no-store' }).then(async response => {
      if (response.ok) {
        const value: FastStatus = await response.json()
        if (!controller.signal.aborted) setCurrent(value)
      }
    }).catch(() => {})
    return () => controller.abort()
  }, [path])

  if (!current?.available) return null
  const enabled = current.enabled
  const label = enabled ? 'Выключить Fast Mode' : 'Включить Fast Mode'
  async function change() {
    const signal = lifetime.current?.signal
    if (!signal || signal.aborted) return
    setSaving(true)
    setError(false)
    try {
      const response = await fetch(path + '&enabled=' + String(!enabled), {
        method: 'PUT', headers: { 'content-type': 'application/json' }, signal,
      })
      if (!response.ok) throw new Error()
      const next: FastStatus = await response.json()
      if (!signal.aborted) setCurrent(next)
    } catch { if (!signal.aborted) setError(true) }
    finally { if (!signal.aborted) setSaving(false) }
  }
  return <span style={{ display: 'inline-flex', alignItems: 'center' }}>
    <button className="codex-oauth-fast" type="button" aria-label={label} aria-pressed={enabled}
      title={label + ' · Fast Mode тратит больше лимита'} disabled={saving} onClick={() => void change()}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill={enabled ? 'currentColor' : 'none'}
        stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M13 2 4 14h7l-1 8 10-12h-7l1-8Z" />
      </svg>
    </button>
    {error && <span role="alert" title="Не удалось переключить Fast Mode">Ошибка Fast Mode</span>}
  </span>
}
