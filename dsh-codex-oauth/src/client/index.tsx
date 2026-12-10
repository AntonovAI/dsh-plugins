import { useCallback, useEffect, useId, useMemo, useState, useSyncExternalStore } from 'react'
import { IconSparkleRegular, SegmentedTabs } from '@deepseek-ai/dsh-client-ui-primitives'
import { apiPath, imageFilePath, imageToolNames, imageWarningPrefix, isPreviewMediaType, packageName, providerComponent,
  quotaComponent, quotaPath, route, searchComponent, type QuotaSnapshot, type Status } from '../shared/contract.ts'
import { imageCallPhase, markdownImageUrls, workspaceImagePreview, workspaceImagesIn } from './image-presentation.ts'
import { imageTurnDefinition, imageTurnKind } from './image-turn.ts'
import { composerStyles, ImagePlaceholder } from './image-placeholder.tsx'
import { ImageSkillSettings, type ImageSkillForm } from './image-skill-settings.tsx'
import { FastMode } from './fast-mode.tsx'
import { quotaDisplay } from './quota-display.ts'
import { selectQuotaWindow } from '../shared/quota-window.ts'
import { ModelSettings, type MutateProvider, type ProviderSettingsState } from './model-settings.tsx'
import { SearchSettingsPanel, type SearchForm } from './search-settings.tsx'

export const inject = ['slots', 'sessions', 'uiConversation', 'configForms']

interface ModelStore {
  subscribe(listener: () => void): () => void
  getSnapshot(): {
    current: { provider: string; model: string } | null
    routable: boolean | null
    status: string
  }
}

type RemoteResult<T> = { ok: true; value: T } | { ok: false }
interface PluginRemote {
  pluginManager: {
    listBundles(): Promise<RemoteResult<{ name: string; enabled: boolean; rows: { rowId: string; entryId?: string }[] }[]>>
    listPlugins(): Promise<RemoteResult<{ entryId: string; enabled: boolean; fiberPhase: string | null }[]>>
  }
  $on(event: 'plugin-manager/changed', refresh: () => void): () => void
}

function QuotaDock({ modelStore, context }: { modelStore: ModelStore; context: ClientContext }) {
  const selection = useSyncExternalStore(modelStore.subscribe, modelStore.getSnapshot, modelStore.getSnapshot)
  const [enabled, setEnabled] = useState(false)
  const eligible = selection.routable === true && selection.current?.provider === route
  useEffect(() => {
    if (!eligible) { setEnabled(false); return }
    let revision = 0
    const refresh = () => {
      const read = ++revision
      const remote = context.remote.pluginManager
      void Promise.all([remote.listBundles(), remote.listPlugins()]).then(([bundles, plugins]) => {
        if (read !== revision) return
        const bundle = bundles.ok && bundles.value.find(bundle => bundle.name === packageName)
        const row = bundle && bundle.enabled && bundle.rows.find(row => row.rowId === quotaComponent)
        setEnabled(Boolean(row && row.entryId && plugins.ok && plugins.value.some(plugin =>
          plugin.entryId === row.entryId && plugin.enabled && plugin.fiberPhase === 'active')))
      }).catch(() => { if (read === revision) setEnabled(false) })
    }
    const unlisten = context.remote.$on('plugin-manager/changed', refresh)
    const reconnect = context.on('connection/reset', refresh)
    refresh()
    return () => { revision++; unlisten(); reconnect() }
  }, [context, eligible])
  return eligible && enabled ? <QuotaPill /> : null
}

function FastControl({ modelStore, sessionId }: { modelStore: ModelStore; sessionId: string }) {
  const selection = useSyncExternalStore(modelStore.subscribe, modelStore.getSnapshot, modelStore.getSnapshot)
  const model = (selection.status === 'ready' || selection.status === 'selecting') && selection.current?.provider === route
    ? selection.current.model : undefined
  return model ? <FastMode key={sessionId + '/' + model} sessionId={sessionId} modelId={model} /> : null
}

const remaining = new Intl.NumberFormat('ru', { maximumFractionDigits: 1 })
function quotaPeriod(seconds: number) {
  if (seconds % 86_400 === 0) return `${seconds / 86_400}д`
  if (seconds % 3600 === 0) return `${seconds / 3600}ч`
  if (seconds % 60 === 0) return `${seconds / 60}мин`
  return `${seconds}с`
}

function QuotaPill() {
  const [quota, setQuota] = useState<QuotaSnapshot>()
  useEffect(() => {
    const stop = new AbortController()
    async function refresh() {
      try {
        const response = await fetch(quotaPath, { signal: stop.signal, cache: 'no-store' })
        const next = response.ok ? await response.json() as QuotaSnapshot : undefined
        if (!stop.signal.aborted) setQuota(next)
      } catch {
        if (!stop.signal.aborted) setQuota(undefined)
      }
    }
    void refresh()
    const timer = setInterval(() => void refresh(), 60_000)
    return () => { clearInterval(timer); stop.abort() }
  }, [])
  const primary = selectQuotaWindow(quota?.windows ?? [])
  if (!primary) return null
  const display = quotaDisplay(primary, quota?.pace, Date.now())
  const label = remaining.format(display.remaining) + '%' + (display.days === undefined ? '' : ` на ${display.days}д`)
  const readings = (quota?.windows ?? []).map(window => ({
    label: `${window.bucket === 'codex' ? '' : window.bucket + ' · '}${quotaPeriod(window.durationSeconds)} ${remaining.format(100 - window.usedPercent)}%`,
    reset: window.resetsAt === undefined ? undefined : new Date(window.resetsAt * 1000).toLocaleString(),
  }))
  const pace = { neutral: 'меньше 15%', warning: 'от 15 до 20%', danger: 'больше 20%' }
  const paceLabel = display.assessed ? `Темп с начала цикла: ${pace[display.tone]} квоты в сутки`
    : display.firstAssessmentPending ? 'Первая оценка темпа — через 6 ч после сброса' : undefined
  const details = readings.map(({ label, reset }) => reset ? `${label}, сброс ${reset}` : label)
  if (paceLabel) details.push(paceLabel)
  if (display.assessed) details.push('Темп оценивается каждые 6 ч, последний замер ' + new Date(display.assessed.at).toLocaleString())
  if (quota?.at) details.push('Остаток проверен в ' + new Date(quota.at).toLocaleTimeString())
  const tint = { neutral: 'currentColor', warning: 'var(--dsw-alias-state-warn-primary, #b85a00)',
    danger: 'var(--dsw-alias-state-error-primary, #d22b2b)' }
  return <span data-composer-stat="codex-quota" title={'Остаток лимита Codex · ' + details.join(' · ')}
    aria-label={'Остаток лимита Codex ' + label + (paceLabel ? ' · ' + paceLabel : '')}
    style={{ display: 'inline-flex', alignItems: 'center', gap: 4, order: 1, whiteSpace: 'nowrap',
      color: 'var(--dsw-alias-label-tertiary)', fontSize: 'var(--dsh-content-font-size-secondary, 13px)',
      lineHeight: 'calc(20px + var(--dsh-content-font-delta-secondary, 0px))', fontVariantNumeric: 'tabular-nums' }}>
    <span aria-hidden="true" style={{ display: 'inline-flex', color: tint[display.tone] }}><IconSparkleRegular size={14} /></span>
    {label}
  </span>
}

const buttonStyles = `
.codex-oauth-button {
  min-height: 32px;
  padding: 4px 12px;
  font: inherit;
  color: var(--dsw-alias-label-primary);
  background: transparent;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: var(--dsw-radius-sm);
  cursor: pointer;
}
.codex-oauth-button[data-primary] {
  color: var(--dsw-alias-label-primary-foreground);
  background: var(--dsw-alias-button-primary-fill);
  border-color: transparent;
}
.codex-oauth-button:enabled:hover {
  background: var(--dsw-alias-interactive-bg-hover);
}
.codex-oauth-button[data-primary]:enabled:hover {
  background: var(--dsw-alias-button-primary-hover);
}
.codex-oauth-button:focus-visible, .codex-oauth-search-select:focus-visible {
  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.codex-oauth-button:disabled {
  color: var(--dsw-alias-label-tertiary);
  background: var(--dsw-alias-button-primary-dimmed);
  cursor: default;
}
.codex-oauth-model-name, .codex-oauth-search-select {
  min-width: 0;
  padding: 4px 8px;
  font: inherit;
  color: var(--dsw-alias-label-primary);
  background: transparent;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: var(--dsw-radius-sm);
}
.codex-oauth-search-select {
  appearance: none;
  min-height: 36px;
  padding: 6px 32px 6px 10px;
  background-image: linear-gradient(45deg, transparent 50%, currentColor 50%),
    linear-gradient(135deg, currentColor 50%, transparent 50%);
  background-position: right 15px center, right 10px center;
  background-size: 5px 5px;
  background-repeat: no-repeat;
}
.codex-oauth-search-select:enabled {
  cursor: pointer;
}
.codex-oauth-search-select:enabled:hover {
  background-color: var(--dsw-alias-interactive-bg-hover);
}
.codex-oauth-search-select:disabled {
  color: var(--dsw-alias-label-tertiary);
}
@media (forced-colors: active) {
  .codex-oauth-search-select { appearance: auto; background-image: none; }
}
`

interface ProviderForm {
  subscribe(listener: () => void): () => void
  getSnapshot(): ProviderSettingsState
  mutate: MutateProvider
}

function AccountPanel({ providerForm }: { providerForm: ProviderForm }) {
  const subscribe = useCallback((listener: () => void) => providerForm.subscribe(listener), [providerForm])
  const snapshot = useCallback(() => providerForm.getSnapshot(), [providerForm])
  const state = useSyncExternalStore(subscribe, snapshot, snapshot)
  const mutate: MutateProvider = (ops, revision) => providerForm.mutate(ops, revision)
  const [status, setStatus] = useState<Status>()
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch(apiPath, { signal, cache: 'no-store' })
      if (!response.ok) throw new Error()
      setStatus(await response.json())
      setError(false)
    } catch {
      if (!signal?.aborted) setError(true)
    }
  }, [])
  useEffect(() => {
    const stop = new AbortController()
    void refresh(stop.signal)
    return () => stop.abort()
  }, [refresh])
  useEffect(() => {
    if (status?.phase !== 'running') return
    const stop = new AbortController()
    const timer = setInterval(() => void refresh(stop.signal), 1100)
    return () => { clearInterval(timer); stop.abort() }
  }, [refresh, status?.phase])
  async function change(method: 'POST' | 'DELETE') {
    setBusy(true)
    setError(false)
    try {
      const response = await fetch(apiPath, { method, headers: { 'content-type': 'application/json' } })
      if (!response.ok && response.status !== 409) throw new Error()
      await refresh()
    } catch { setError(true) }
    finally { setBusy(false) }
  }
  const canSignOut = status?.signedIn || status?.phase === 'running'
  return <section aria-label="Подключение ChatGPT" style={{ display: 'grid', gap: 10 }}>
    <strong>Аккаунт ChatGPT</strong>
    <span role="status">{status?.signedIn ? 'Подключён' : status?.phase === 'running' ? 'Ожидает входа' :
      status?.phase === 'failed' ? 'Вход не завершился' : status ? 'Аккаунт не подключён' : 'Проверка подключения'}</span>
    {status?.phase === 'running' && status.code && status.verificationUrl
      ? <span>Код <code>{status.code}</code> · <a href={status.verificationUrl} target="_blank" rel="noreferrer">Открыть вход в ChatGPT</a></span> : null}
    {status?.catalog ? <span>Каталог · {status.catalog.count} · проверен {new Date(status.catalog.at).toLocaleString()}</span> : null}
    {error ? <span role="alert">Не удалось прочитать состояние Codex. <button type="button" onClick={() => void refresh()}>Повторить</button></span> : null}
    {status ? <div>
      <button className="codex-oauth-button" data-primary={canSignOut ? undefined : true} type="button"
        disabled={busy || status.phase === 'signing-out'} onClick={() => void change(canSignOut ? 'DELETE' : 'POST')}>
        {status.phase === 'running' ? 'Отменить вход' : canSignOut ? 'Выйти из ChatGPT' : 'Войти в ChatGPT'}
      </button>
    </div> : null}
    <GatewaySettings view="page" form={{ state, mutate }} />
    <ModelSettings signedIn={status?.signedIn === true} state={state} mutate={mutate} />
  </section>
}

function PluginSettings({ providerForm, skillForm, searchForm }:
  { providerForm: ProviderForm; skillForm: ImageSkillForm; searchForm: SearchForm }) {
  const id = useId()
  const [tab, setTab] = useState<'connection' | 'images' | 'search'>('connection')
  const connection = { value: 'connection', label: 'Подключение', id: id + '-connection', panelId: id + '-connection-panel' } as const
  const images = { value: 'images', label: 'Изображения', id: id + '-images', panelId: id + '-images-panel' } as const
  const search = { value: 'search', label: 'Поиск', id: id + '-search', panelId: id + '-search-panel' } as const
  return <div style={{ display: 'grid', gap: 12 }}>
    <style>{buttonStyles}</style>
    <SegmentedTabs items={[connection, images, search]} value={tab} onChange={setTab} label="Настройки Codex" />
    <div id={connection.panelId} role="tabpanel" aria-labelledby={connection.id} hidden={tab !== connection.value}>
      <AccountPanel providerForm={providerForm} />
    </div>
    <div id={images.panelId} role="tabpanel" aria-labelledby={images.id} hidden={tab !== images.value}>
      <ImageSkillSettings form={skillForm} />
    </div>
    <div id={search.panelId} role="tabpanel" aria-labelledby={search.id} hidden={tab !== search.value}>
      <SearchSettingsPanel form={searchForm} />
    </div>
  </div>
}

interface GatewayForm { state: ProviderSettingsState; mutate: MutateProvider }

function GatewaySettings({ view, form }: { view: 'summary' | 'page'; form?: GatewayForm }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  if (view === 'summary') return 'Подключение и модели Codex'
  if (!form) return null
  const enabled = form.state.value?.useModelEgress === true
  async function update() {
    if (!form) return
    setSaving(true)
    setError(false)
    try {
      setError(!await form.mutate([{ op: 'set', path: ['useModelEgress'], value: !enabled }], form.state.revision))
    } catch { setError(true) }
    finally { setSaving(false) }
  }
  return <section aria-label="Сетевой маршрут Codex">
    <label>
      <input type="checkbox" checked={enabled} disabled={!form.state.writable || saving} onChange={() => void update()} />
      Использовать внутренний шлюз model-egress
    </label>
    {error ? <p role="alert">Не удалось сохранить сетевой маршрут.</p> : null}
  </section>
}

interface Attachment { attachmentId: string; mediaType: string; bytes: number; width: number; height: number; name?: string }
interface Block {
  callId: string
  seq?: number
  kind?: string
  phase?: string
  name?: string
  call?: { name: string } | null
  isError?: boolean
  content?: readonly { type: string; text?: string; attachment?: Attachment }[]
  subCalls: readonly Block[]
}
interface Rows { readonly root: Block }
interface ImageSession {
  binding(sessionId: string): { session: { readAttachment(attachment: Attachment): Promise<
    { ok: true; value: { data: Uint8Array; attachment: Attachment } } | { ok: false }> } } | undefined
}
type RenderImage = (name: string, props: Record<string, unknown>) => React.ReactNode
type Store = { subscribe(listener: () => void): () => void; getSnapshot(): readonly Rows[] }
interface TailProps {
  sessionId: string
  turn: ImageTurnLocation
  seq: number
  useChat(select: (chat: { nodes: { turnDataSource(turn: number, kind: 'tool-call'): Store } }) => Store): Store
  useSessions(select: (state: { byId: Record<string, { cwd?: string } | undefined> }) => string | undefined): string | undefined
  sessions: ImageSession
  renderFactorySlot: RenderImage
}

interface ImageTurnLocation {
  turn: number
  data: { get(key: string): unknown }
}

function ResultImage({ attachment, sessionId, sessions, renderFactorySlot, duplicatePath }: Pick<TailProps, 'sessions' | 'sessionId' | 'renderFactorySlot'> & {
  attachment: Attachment; duplicatePath?: string
}) {
  const [url, setUrl] = useState<string>()
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [unavailablePreview, setUnavailablePreview] = useState<string>()
  const previewFormat = attachment.mediaType.split('/')[1]?.toUpperCase()
  const showPreview = !duplicatePath || unavailablePreview === duplicatePath
  useEffect(() => {
    if (!duplicatePath) return
    const preview = new Image()
    preview.onload = () => setUnavailablePreview(undefined)
    preview.onerror = () => setUnavailablePreview(duplicatePath)
    preview.src = new URL('api/file?path=' + encodeURIComponent(duplicatePath), document.baseURI).href
    return () => { preview.onload = null; preview.onerror = null }
  }, [duplicatePath])
  useEffect(() => {
    if (!showPreview) return
    let active = true
    let objectUrl: string | undefined
    setUrl(undefined)
    setFailed(false)
    async function read() {
      const session = sessions.binding(sessionId)?.session
      const result = await session?.readAttachment(attachment)
      if (!active) return
      if (!result?.ok || result.value.attachment.attachmentId !== attachment.attachmentId) throw new Error()
      objectUrl = URL.createObjectURL(new Blob([Uint8Array.from(result.value.data)], { type: attachment.mediaType }))
      setUrl(objectUrl)
    }
    void read().catch(() => { if (active) setFailed(true) })
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [attachment, retry, sessionId, sessions, showPreview])
  const loadImage = useCallback(async () => {
    if (!url) throw new Error('Attachment is loading')
    return url
  }, [url])
  if (!showPreview) return null
  if (failed) return <>
    <style>{buttonStyles}</style>
    <button className="codex-oauth-button" type="button" onClick={() => setRetry(attempt => attempt + 1)}>
      Повторить загрузку {previewFormat}
    </button>
  </>
  if (!url) return <ImagePlaceholder>Загружаю изображение</ImagePlaceholder>
  return <>{renderFactorySlot('conversation.images.content', { images: [{ attachment }], loadImage, align: 'start' })}</>
}

function TurnImages({ turn, seq, useChat, useSessions, open = false, ...props }: TailProps & { open?: boolean }) {
  const source = useChat(chat => chat.nodes.turnDataSource(turn.turn, 'tool-call'))
  const rows = useSyncExternalStore(source.subscribe, source.getSnapshot, source.getSnapshot)
  const cwd = useSessions(state => state.byId[props.sessionId]?.cwd)
  const closing = (turn.data.get('turn-tail') as { closing: { blocks: readonly { kind: string; text?: string }[] } | null } | undefined)?.closing
  const urls = useMemo(() => closing?.blocks.flatMap(block =>
    block.kind === 'text' && block.text?.includes('![') ? markdownImageUrls(block.text) : []) ?? [], [closing])
  const visited = new Set<string>()
  const images: { key: string; attachment?: Attachment; duplicatePath?: string }[] = []
  const warnings: { key: string; text: string }[] = []
  const gifDownloads: { key: string; href: string }[] = []
  const calls = rows.map(row => row.root)
  while (calls.length) {
    const block = calls.shift()!
    if (visited.has(block.callId)) continue
    visited.add(block.callId)
    calls.push(...block.subCalls)
    const name = block.call?.name ?? block.name
    if ((block.seq ?? 0) > seq || !name || !imageToolNames.includes(name)) continue
    const phase = imageCallPhase({ active: block.phase !== undefined,
      result: block.kind === 'tool-result' ? { isError: block.isError === true } : undefined }, open)
    if (phase === 'hidden') continue
    if (phase === 'pending') {
      images.push({ key: block.callId })
      continue
    }
    const content = block.content ?? []
    for (const [index, { item, path }] of workspaceImagesIn(content).entries()) {
      if (item.attachment && isPreviewMediaType(item.attachment.mediaType)) {
        const duplicatePath = urls.length ? workspaceImagePreview(urls, cwd, path) : undefined
        images.push({ key: block.callId + '/' + index, attachment: item.attachment, duplicatePath })
      }
    }
    for (const [index, item] of content.entries()) {
      if (item.type === 'text' && item.text?.startsWith(imageWarningPrefix)) {
        warnings.push({ key: block.callId + '/' + index, text: item.text.slice(imageWarningPrefix.length) })
      }
      if (item.type === 'file' && item.attachment?.name === 'codex-image.gif') {
        const query = new URLSearchParams({ session: props.sessionId, id: item.attachment.attachmentId })
        gifDownloads.push({ key: block.callId + '/' + index, href: imageFilePath + '?' + query })
      }
    }
  }
  return images.length || warnings.length || gifDownloads.length ? <section aria-label="Изображения Codex" data-codex-oauth-images>
    {images.map(({ key, attachment, duplicatePath }) => <div key={props.sessionId + '/' + key}>
      {attachment ? <ResultImage {...props} attachment={attachment} duplicatePath={duplicatePath} />
        : <ImagePlaceholder>Генерация изображения</ImagePlaceholder>}
    </div>)}
    {gifDownloads.map(({ key, href }) => <div key={key}><a href={href} download="codex-image.gif">Скачать GIF</a></div>)}
    {warnings.length > 0 && <ul aria-label="Расхождения параметров Codex">
      {warnings.map(warning => <li key={warning.key}>{warning.text}</li>)}
    </ul>}
  </section> : null
}

function CompletedTurnImages(props: TailProps) {
  return props.turn.data.get(imageTurnKind) === undefined ? <TurnImages {...props} /> : null
}

function ActiveTurnImages({ node, ...props }: Omit<TailProps, 'turn' | 'seq'> & {
  node: { location: { turn?: ImageTurnLocation }; data: { open: boolean } }
}) {
  return node.location.turn ? <TurnImages {...props} turn={node.location.turn} seq={Infinity} open={node.data.open} /> : null
}

interface ClientContext {
  sessions: ImageSession
  modelDirectories: { directoryFor(sessionId: string): { store: ModelStore } }
  configForms: { get<T>(id: string): T }
  remote: PluginRemote
  uiConversation: { events: { register(definition: typeof imageTurnDefinition): unknown } }
  effect(callback: () => () => void): void
  inject(services: string[], apply: (scope: ClientContext) => void): void
  on(event: 'connection/reset', refresh: () => void): () => void
  slots: { inject(name: string, setup: () => unknown): unknown; register(options: Record<string, unknown>, view: unknown): unknown }
}

export function apply(ctx: ClientContext) {
  ctx.effect(() => {
    const style = document.createElement('style')
    style.textContent = composerStyles
    document.head.append(style)
    return () => style.remove()
  })
  ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
    name: 'plugins.bundle.config', key: packageName,
    inject: () => ({ providerForm: ctx.configForms.get<ProviderForm>(providerComponent),
      skillForm: ctx.configForms.get<ImageSkillForm>('codex-oauth-images'),
      searchForm: ctx.configForms.get<SearchForm>(searchComponent) }),
  }, PluginSettings))
  ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
    name: 'plugins.row.config', key: packageName + '#' + providerComponent,
  }, GatewaySettings))
  ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
    name: 'conversation.chat.turnTail', id: packageName, order: -20,
    inject: () => ({ sessions: ctx.sessions }),
  }, CompletedTurnImages))
  ctx.uiConversation.events.register(imageTurnDefinition)
  ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node', key: imageTurnKind,
    inject: () => ({ sessions: ctx.sessions }),
  }, ActiveTurnImages))
  ctx.inject(['modelDirectories', 'remote', 'remote.pluginManager'], scope => {
    scope.slots.inject('conversation.composer.dock', () => scope.slots.register({
      name: 'conversation.composer.dock', id: 'codex-oauth-quota', order: 20,
      inject: (sessionId: string) => ({ modelStore: scope.modelDirectories.directoryFor(sessionId).store, context: scope }),
    }, QuotaDock))
  })
  ctx.inject(['modelDirectories'], scope => {
    scope.slots.inject('conversation.input.right', () => scope.slots.register({
      name: 'conversation.input.right', id: 'codex-oauth-fast', order: 100,
      inject: (sessionId: string) => ({ sessionId, modelStore: scope.modelDirectories.directoryFor(sessionId).store }),
    }, FastControl))
  })
}
