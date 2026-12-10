import { useCallback, useState, useSyncExternalStore } from 'react'
import type { SearchSettings, SearchMode } from '../shared/search-settings.ts'
import { ImageSkillSettings, settingsTextarea, type ImageSkillForm } from './image-skill-settings.tsx'

export type SearchForm = ImageSkillForm<SearchSettings & { skillMarkdown: string }>

const modes = [
  { value: 'cached', label: 'Только кэш' },
  { value: 'indexed', label: 'Страницы из индекса' },
  { value: 'live', label: 'Живой веб' },
] as const

const domainFields = [
  ['allowed_domains', 'Разрешённые домены'],
  ['blocked_domains', 'Исключённые домены'],
] as const

const fieldStyle = { display: 'grid', gap: 6 } as const

export function SearchSettingsPanel({ form }: { form: SearchForm }) {
  const subscribe = useCallback((listener: () => void) => form.subscribe(listener), [form])
  const snapshot = useCallback(() => form.getSnapshot(), [form])
  const state = useSyncExternalStore(subscribe, snapshot, snapshot)
  const [draft, setDraft] = useState<{ revision: number; changes: Partial<SearchSettings> }>()
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const saved = state.value
  if (state.status === 'loading') return <p role="status">Загружаю настройки поиска…</p>
  if (state.status !== 'ready' || !saved) return <p>Компонент веб-поиска отключён или недоступен.</p>
  const values = { ...saved, ...draft?.changes }
  const readonly = !state.writable || state.revision === undefined || saving
  const conflict = draft !== undefined && draft.revision !== state.revision

  function edit<Key extends keyof SearchSettings>(key: Key, value: SearchSettings[Key]) {
    if (state.revision === undefined) return
    setMessage('')
    setDraft({ revision: draft?.revision ?? state.revision,
      changes: { ...draft?.changes, [key]: value } })
  }

  async function save() {
    if (readonly || !draft || conflict) return
    setSaving(true)
    setMessage('')
    try {
      const edits = Object.entries(draft.changes).map(([key, value]) => ({ op: 'set' as const, path: [key], value }))
      if (!await form.mutate(edits, draft.revision)) throw new Error()
      setDraft(undefined)
      setMessage('Настройки поиска сохранены')
    } catch { setMessage('Не удалось сохранить настройки. Проверьте список доменов.') }
    finally { setSaving(false) }
  }

  return <section aria-label="Настройки веб-поиска" style={{ display: 'grid', gap: 14 }}>
    <label style={fieldStyle}>
      <strong>Режим поиска</strong>
      <select className="codex-oauth-search-select" value={values.mode} disabled={readonly}
        onChange={event => edit('mode', event.target.value as SearchMode)}>
        {modes.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
    {domainFields.map(([key, label]) => <label key={key} style={fieldStyle}>
      <strong>{label}</strong>
      <textarea rows={4} spellCheck={false} maxLength={26_000} value={values[key]} readOnly={readonly}
        placeholder="Один домен на строку. Пустое поле снимает фильтр." style={settingsTextarea}
        onChange={event => edit(key, event.target.value)} />
    </label>)}
    {(saved.allowed_domains.trim() || saved.blocked_domains.trim()) && <p style={{ margin: 0 }}>
      При заданных доменах используется встроенный поиск Codex.
    </p>}
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      <button className="codex-oauth-button" data-primary type="button" disabled={readonly || !draft || conflict}
        onClick={() => void save()}>Сохранить настройки</button>
      {conflict && <button className="codex-oauth-button" type="button" disabled={readonly} onClick={() => {
        if (state.revision !== undefined) setDraft({ ...draft, revision: state.revision })
      }}>Продолжить с моими изменениями</button>}
    </div>
    <span role="status">{conflict ? 'Настройки изменились в другой вкладке. Черновик сохранён.' : message}</span>
    <ImageSkillSettings form={form} name="codex-web-search" label="Навык веб-поиска" />
  </section>
}
