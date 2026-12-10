import { AsyncLocalStorage } from 'node:async_hooks'
import { LlmAdapter, LlmError, ReasoningEffortId, resolveImageAttachmentAccess, resolveRetryPolicy } from '@deepseek-ai/dsh-llm'
import type { GenerateOptions, LlmResolvedModelInfo, StreamChunk } from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-fs'
import { PiAiAdapter, type PiAiAdapterOptions } from '@deepseek-ai/dsh-llm-pi-ai'
import type { Model, ModelThinkingLevel, ThinkingLevelMap } from '@earendil-works/pi-ai'
import type { Context } from '@deepseek-ai/cordis'
import { canUseSearch, type Backend, type Bearer, type CatalogModel } from './backend.ts'
import { responsesUrl } from './egress.ts'
import { nativeProvider, type connectAccount } from './account.ts'
import type { Snapshot } from './snapshot.ts'
import { route, type ModelPreferences } from '../shared/contract.ts'
import type { SearchSettings } from '../shared/search-settings.ts'
import { collectSearchEvents } from './search-events.ts'
import { addWebSearch, type SearchService } from './search-request.ts'

export { route }
const name = 'Codex OAuth'
const levels: readonly ModelThinkingLevel[] = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']

export function makeModel(row: CatalogModel, base?: Model<'openai-codex-responses'>): Model<'openai-codex-responses'> {
  const contextWindow = row.contextWindow ?? base?.contextWindow ?? 32_768
  const thinkingLevelMap: ThinkingLevelMap = {}
  for (const effort of levels) {
    const wire = base?.thinkingLevelMap?.[effort]
    thinkingLevelMap[effort] = row.efforts.includes(effort) ? (wire === undefined ? effort : wire) : null
  }
  return {
    provider: nativeProvider, api: 'openai-codex-responses', baseUrl: 'https://chatgpt.com/backend-api',
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, ...base,
    id: row.id, name: row.name, contextWindow, maxTokens: Math.min(contextWindow, row.maxTokens ?? base?.maxTokens ?? 16384),
    input: row.input ?? base?.input ?? ['text'], thinkingLevelMap,
    reasoning: levels.some(effort => thinkingLevelMap[effort] !== null),
  }
}

const retryPolicy = resolveRetryPolicy({ mode: 'normal', maxRetries: 0 }, route)

function safeChunk(chunk: StreamChunk): StreamChunk {
  if (chunk.type !== 'finish' || !('failure' in chunk.reason)) return chunk
  const { failure } = chunk.reason
  const message = /^Codex Responses HTTP [0-9]{3} \([a-f0-9-]{36}\)$/.test(failure.message)
    ? failure.message : 'Codex Responses failed'
  return { ...chunk, reason: { ...chunk.reason, failure: { code: failure.code, message } } }
}

export function installAdapter(ctx: Context, account: ReturnType<typeof connectAccount>, backend: Backend,
  cache: Snapshot<CatalogModel[]>, unauthorized: () => void, request = fetch,
  fastEnabled: (sessionId: string, model: string) => boolean = () => false,
  preferences: () => ModelPreferences = () => ({}), getSearch: () => SearchService | undefined = () => undefined) {
  const native = account.native
  const accountScope = new AsyncLocalStorage<Bearer & {
    fast: boolean
    search?: { settings: SearchSettings; events: ReturnType<typeof collectSearchEvents> }
  }>()
  const builtin = new Map(native.getModels().map(model => [model.id, model]))
  let seen: CatalogModel[] | undefined
  let profiles: ReturnType<PiAiAdapterOptions['profiles']> = new Map()
  const delegate = new PiAiAdapter({
    profiles: () => profiles, auth: account.auth, resolveApiKey: async () => undefined,
    resolveAttachments: () => ctx.get('attachments'),
    resolveImageAccess: (attachments, ref) => resolveImageAttachmentAccess(
      attachments, hostPath => ctx.get('fs')?.processPathFromHostPath(hostPath), ref,
    ),
  })

  async function responsesFetch(input: RequestInfo | URL, options?: RequestInit): Promise<Response> {
    const url = new URL(input instanceof Request ? input.url : input)
    if (url.href !== responsesUrl) throw new Error('Unexpected Codex Responses destination')
    const grant = accountScope.getStore()
    const headers = new Headers(options?.headers)
    if (!grant?.scope || grant.scope.aborted || headers.get('chatgpt-account-id') !== grant.accountId) {
      throw new LlmError('Codex account changed', 'ABORTED')
    }
    const signal = options?.signal ? AbortSignal.any([options.signal, grant.scope]) : grant.scope
    const id = randomUUID()
    headers.set('x-client-request-id', id)
    const response = await request(url.href, { ...options, headers, signal, redirect: 'error' })
    if (!response.ok) {
      await response.body?.cancel()
      signal.throwIfAborted()
      if (response.status === 401 || response.status === 403) unauthorized()
      const code = response.status === 429 ? 'RATE_LIMIT' : response.status === 401 || response.status === 403 ? 'AUTH' : 'SERVER'
      throw new LlmError(`Codex Responses HTTP ${response.status} (${id})`, code)
    }
    return response
  }

  async function load(signal?: AbortSignal) {
    const identity = account.scope()
    if (!await account.signedIn()) return undefined
    const grant = await account.bearer(signal ?? AbortSignal.timeout(15_000), identity)
    const rows = await cache.load(() => backend.catalog(grant.scope))
    grant.scope.throwIfAborted()
    if (seen !== rows) {
      const models = rows.map(row => makeModel(row, builtin.get(row.id)))
      profiles = new Map([[nativeProvider, {
        provider: nativeProvider, displayName: name, transport: 'sse',
        streamIdleTimeoutMs: 150_000, maxRequestImageBytes: 4 * 1024 * 1024, maxRequestImages: 8,
        imageOffloadCountQuantum: 1, requestImagePixelBudget: 2048 * 2048, requestImageMaxBytes: 4 * 1024 * 1024,
        retryPolicy,
        configuredMaxTokens: new Map(), modelErrors: new Map(),
        piProvider: { ...native, getModels: () => models,
          streamSimple: (model, context, options) => {
            if (model.api !== 'openai-codex-responses') throw new LlmError('Unexpected Codex model protocol', 'INVALID_CONFIG')
            const scope = accountScope.getStore()
            const search = scope?.search
            return native.streamSimple(model as Model<'openai-codex-responses'>, context, {
              ...options, fetch: responsesFetch, maxRetries: 0,
              // pi-ai 1.6.0 forwards onPayload, but drops serviceTier in streamSimple.
              ...((scope?.fast || search) && { async onPayload(payload, requestModel) {
                const body = await options?.onPayload?.(payload, requestModel) ?? payload
                if (!body || typeof body !== 'object' || Array.isArray(body)) {
                  throw new LlmError('Invalid Codex Responses payload', 'INVALID_CONFIG')
                }
                const withTier = scope?.fast ? { ...body, service_tier: 'priority' } : body
                return search ? addWebSearch(withTier as Record<string, unknown>, search.settings) : withTier
              } }),
              ...(search && { async onProviderStreamEvent(event, requestModel) {
                search.events.accept(event)
                await options?.onProviderStreamEvent?.(event, requestModel)
              } }),
            })
          } },
      }]])
      seen = rows
    }
    return { rows, grant }
  }

  function metadata(model: LlmResolvedModelInfo, rows: CatalogModel[]) {
    const remoteDefault = rows.find(row => row.id === model.id)?.defaultEffort
    const reasoning = model.reasoning
    return { ...model, provider: route,
      ...(reasoning && { reasoning: { ...reasoning,
        ...(remoteDefault && reasoning.efforts.some(level => level.id === remoteDefault) &&
          { defaultEffort: ReasoningEffortId(remoteDefault) }) } }) }
  }

  class Adapter extends LlmAdapter {
    providerInfo() { return { id: route, name } }
    providerRetryPolicy() { return retryPolicy }
    async listModels() {
      if (!await load()) return []
      const models = await delegate.listModels(nativeProvider)
      const overrides = preferences()
      return models.flatMap(model => {
        const override = Object.hasOwn(overrides, model.id) ? overrides[model.id] : undefined
        return override?.hidden ? [] : [{ ...model, provider: route, name: override?.label?.trim() || model.name }]
      })
    }
    async resolveModel(_provider: string, model: string, signal?: AbortSignal) {
      const loaded = await load(signal)
      if (!loaded) throw new LlmError('Connect ChatGPT in the plugin settings', 'MISSING_CREDENTIAL')
      return metadata(await delegate.resolveModel(nativeProvider, model, signal), loaded.rows)
    }
    async prepareCall(provider: string, model: string, signal?: AbortSignal) {
      const loaded = await load(signal)
      if (!loaded) throw new LlmError('Connect ChatGPT in the plugin settings', 'MISSING_CREDENTIAL')
      const { rows, grant } = loaded
      const prepared = await delegate.prepareCall(nativeProvider, model, signal)
      return { model: metadata(prepared.model, rows), async *stream(options: GenerateOptions): AsyncGenerator<StreamChunk> {
        grant.scope.throwIfAborted()
        const session = options.purpose === undefined ? options.sessionId : undefined
        const selected = rows.find(row => row.id === model)
        const candidate = session && selected && canUseSearch(selected) ? getSearch() : undefined
        const component = session && candidate?.execution(session) === 'hosted' ? candidate : undefined
        const search = session && component ? { settings: component.settings(session), events: collectSearchEvents() } : undefined
        const record = session && component ? component.capture(session) : undefined
        const scope = { ...grant, search, fast: !!(session && selected?.supportsFast && fastEnabled(session, model)) }
        const iterator = prepared.stream({ ...options, provider: nativeProvider })[Symbol.asyncIterator]()
        const pending: (StreamChunk & { type: 'block-end'; block: { type: 'text'; text: string } })[] = []
        try {
          for (;;) {
            const chunk = await accountScope.run(scope, () => iterator.next())
            if (chunk.done) break
            grant.scope.throwIfAborted()
            const value = chunk.value
            if (search && value.type === 'block-end' && value.block.type === 'text') {
              pending.push({ ...value, block: value.block })
              continue
            }
            if (search && value.type === 'finish') {
              const result = search.events.result()
              const success = result.completed && !('failure' in value.reason)
              for (const [ordinal, textEnd] of pending.splice(0).entries()) {
                grant.scope.throwIfAborted()
                const text = success ? search.events.renderText(ordinal, textEnd.block.text) : textEnd.block.text
                yield { ...textEnd, block: { type: 'text', text } }
              }
              grant.scope.throwIfAborted()
              if (success && (result.calls.length || result.citations.length)) record?.(result)
            }
            yield safeChunk(value)
          }
          for (const textEnd of pending.splice(0)) {
            grant.scope.throwIfAborted()
            yield textEnd
          }
        } catch (error) {
          for (const textEnd of pending.splice(0)) {
            if (grant.scope.aborted) break
            yield textEnd
          }
          throw error
        } finally { await accountScope.run(scope, () => iterator.return?.()) }
      } }
    }
    async *stream(options: GenerateOptions) {
      const prepared = await this.prepareCall(route, options.model, options.signal)
      yield* prepared.stream(options)
    }
  }
  ctx.llm.registerAdapter([route], new Adapter())
  return {
    async supportsFast(model: string, signal?: AbortSignal) {
      return (await load(signal))?.rows.some(row => row.id === model && row.supportsFast) ?? false
    },
    async supportsSearch(model: string, signal?: AbortSignal) {
      const row = (await load(signal))?.rows.find(row => row.id === model)
      return !!row && canUseSearch(row)
    },
    async catalogModels(signal: AbortSignal) {
      return (await load(signal))?.rows.map(({ id, name }) => ({ id, name })) ?? []
    },
  }
}
import { randomUUID } from 'node:crypto'
