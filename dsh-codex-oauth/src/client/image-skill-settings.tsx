import { useCallback, useState, useSyncExternalStore } from 'react'

const field = 'skillMarkdown'
export type SkillEdit = { op: 'set'; path: string[]; value: string } | { op: 'unset'; path: string[] }

export interface ImageSkillForm<Value extends { skillMarkdown?: string } = { skillMarkdown?: string }> {
  subscribe(listener: () => void): () => void
  getSnapshot(): {
    status: 'loading' | 'ready' | 'unavailable'
    value?: Value
    user?: unknown
    writable: boolean
    revision?: number
  }
  mutate(ops: readonly SkillEdit[], expectedRevision?: number): Promise<boolean>
}

export const settingsTextarea = { width: '100%', boxSizing: 'border-box', resize: 'vertical', padding: 8, font: 'inherit',
  color: 'var(--dsw-alias-label-primary)', background: 'transparent',
  border: '1px solid var(--dsw-alias-border-l3)', borderRadius: 'var(--dsw-radius-sm)' } as const

export function ImageSkillSettings({ form, name = 'codex-images', label = 'Навык генерации изображений' }:
  { form: ImageSkillForm; name?: string; label?: string }) {
  const subscribe = useCallback((listener: () => void) => form.subscribe(listener), [form])
  const snapshot = useCallback(() => form.getSnapshot(), [form])
  const state = useSyncExternalStore(subscribe, snapshot, snapshot)
  const [draft, setDraft] = useState<{ text: string; revision: number }>()
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const text = state.value?.skillMarkdown
  const overridden = state.user !== null && typeof state.user === 'object' && Object.hasOwn(state.user, field)
  const conflict = draft !== undefined && draft.revision !== state.revision
  if (state.status !== 'ready' || text === undefined) return null

  async function write(change: SkillEdit) {
    const revision = change.op === 'set' ? draft?.revision : state.revision
    if (revision === undefined) return
    setSaving(true)
    setMessage('')
    try {
      if (!await form.mutate([change], revision)) throw new Error()
      setDraft(undefined)
      setMessage(change.op === 'set' ? 'Навык сохранён' : 'Исходный навык восстановлен')
    } catch {
      setMessage(`Не удалось сохранить навык. Проверьте имя ${name}, описание и текст.`)
    } finally { setSaving(false) }
  }

  const readonly = !state.writable || state.revision === undefined || saving
  return <section aria-label={label} style={{ display: 'grid', gap: 10 }}>
    <label style={{ display: 'grid', gap: 6 }}>
      <strong>{label} · SKILL.md</strong>
      <textarea rows={12} spellCheck={false} maxLength={65_536} value={draft?.text ?? text} readOnly={readonly}
        style={settingsTextarea}
        onChange={event => {
          if (state.revision === undefined) return
          setMessage('')
          setDraft({ text: event.target.value, revision: draft?.revision ?? state.revision })
        }} />
    </label>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      <button className="codex-oauth-button" data-primary type="button" disabled={readonly || !draft || conflict}
        onClick={() => { if (draft) void write({ op: 'set', path: [field], value: draft.text }) }}>Сохранить</button>
      <button className="codex-oauth-button" type="button" disabled={readonly || !overridden}
        onClick={() => void write({ op: 'unset', path: [field] })}>Восстановить исходный текст</button>
      {conflict && <button className="codex-oauth-button" type="button" disabled={readonly} onClick={() => {
        if (state.revision !== undefined && draft) setDraft({ ...draft, revision: state.revision })
        setMessage('')
      }}>Продолжить с моим текстом</button>}
    </div>
    <span role="status">{conflict ? 'Навык изменился в другой вкладке. Ваш текст остался в редакторе.' : message}</span>
  </section>
}
