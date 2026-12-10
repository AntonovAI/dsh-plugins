import { useEffect, useState } from 'react'
import { modelsPath, type CatalogEntry, type ModelPreference, type ModelPreferences } from '../shared/contract.ts'

export interface ProviderSettingsState {
  value?: { useModelEgress?: boolean; modelPreferences?: ModelPreferences }
  writable: boolean
  revision?: number
}

export type ProviderEdit = { op: 'set'; path: string[]; value: boolean | ModelPreferences }
export type MutateProvider = (ops: readonly ProviderEdit[], revision?: number) => Promise<boolean>

export function ModelSettings({ signedIn, state, mutate }: {
  signedIn: boolean; state: ProviderSettingsState; mutate: MutateProvider
}) {
  const [catalog, setCatalog] = useState<CatalogEntry[]>()
  const [catalogError, setCatalogError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [draft, setDraft] = useState<{ revision: number; values: ModelPreferences }>()
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const conflict = draft !== undefined && draft.revision !== state.revision
  const writable = state.writable && state.revision !== undefined && !saving
  const preferences = draft?.values ?? state.value?.modelPreferences ?? {}

  useEffect(() => {
    setCatalog(undefined)
    setCatalogError(false)
    if (!signedIn) return
    const stop = new AbortController()
    async function load() {
      const response = await fetch(modelsPath, { signal: stop.signal, cache: 'no-store' })
      if (!response.ok) throw new Error()
      const models: CatalogEntry[] = await response.json()
      if (!stop.signal.aborted) setCatalog(models)
    }
    void load().catch(() => { if (!stop.signal.aborted) setCatalogError(true) })
    return () => stop.abort()
  }, [signedIn, attempt])

  function edit(id: string, changes: ModelPreference) {
    if (state.revision === undefined) return
    setMessage('')
    const current = Object.hasOwn(preferences, id) ? preferences[id] : undefined
    setDraft({ revision: draft?.revision ?? state.revision,
      values: { ...preferences, [id]: { hidden: false, label: '', ...current, ...changes } } })
  }

  async function save() {
    if (!draft || !writable || conflict) return
    setSaving(true)
    setMessage('')
    const values = Object.fromEntries(Object.entries(draft.values).flatMap(([id, preference]) => {
      const label = preference.label?.trim() ?? ''
      const hidden = preference.hidden === true
      return hidden || label ? [[id, { hidden, label }]] : []
    }))
    try {
      if (!await mutate([{ op: 'set', path: ['modelPreferences'], value: values }], draft.revision)) throw new Error()
      setDraft(undefined)
      setMessage('Настройки моделей сохранены')
    } catch { setMessage('Не удалось сохранить настройки моделей.') }
    finally { setSaving(false) }
  }

  return <section aria-label="Модели Codex" style={{ display: 'grid', gap: 8 }}>
    <strong>Модели Codex</strong>
    {!signedIn ? <span>Подключите аккаунт ChatGPT, чтобы загрузить модели.</span>
      : catalogError ? <span role="alert">Не удалось загрузить модели.{' '}
        <button className="codex-oauth-button" type="button" onClick={() => setAttempt(value => value + 1)}>Повторить</button>
      </span>
      : catalog === undefined ? <span role="status">Загружаю модели</span>
      : catalog.length === 0 ? <span>В каталоге Codex нет доступных моделей.</span>
      : <>
        {catalog.map(({ id, name }) => {
          const preference = Object.hasOwn(preferences, id) ? preferences[id] : undefined
          return <div key={id} style={{ display: 'grid', gap: 4, paddingBlock: 8 }}>
            <label>
              <input type="checkbox" checked={!preference?.hidden} disabled={!writable}
                onChange={event => edit(id, { hidden: !event.target.checked })} />
              {' '}{name} <code>{id}</code>
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              Название в композере
              <input type="text" className="codex-oauth-model-name" aria-label={`Название в композере для ${id}`}
                value={preference?.label ?? ''} placeholder={name} maxLength={256} readOnly={!writable}
                onChange={event => edit(id, { label: event.target.value })} />
            </label>
          </div>
        })}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button className="codex-oauth-button" data-primary type="button" disabled={!writable || !draft || conflict}
            onClick={() => void save()}>Сохранить модели</button>
          {draft && <button className="codex-oauth-button" type="button" disabled={saving}
            onClick={() => { setDraft(undefined); setMessage('') }}>Отменить правки моделей</button>}
        </div>
        <span role="status">{conflict ? 'Настройки изменились в другой вкладке. Отмените черновик, чтобы загрузить новые значения.' : message}</span>
      </>}
  </section>
}
