import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context, Volatile } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-client-connection'
import type {} from '@deepseek-ai/dsh-settings'
import type { SessionQueryEngine } from '@deepseek-ai/dsh-session-query'
import z from '@deepseek-ai/schemastery'
import * as undici from 'undici'
import { attributionHeaders } from '@deepseek-ai/dsh-llm'
import { accountKey, connectAccount, verificationUrl } from './account.ts'
import { AuthError, Backend, type CatalogModel, type ImageOptions, type ImageResult, type QuotaWindow } from './backend.ts'
import { Snapshot } from './snapshot.ts'
import { QuotaPaceTracker } from './quota-pace.ts'
import { installAdapter, route } from './provider.ts'
import { createModelEgress } from './egress.ts'
import { apiPath, fastPath, imageFilePath, modelsPath, packageName, providerComponent,
  type FastStatus, type ModelPreferences, type Phase, type QuotaSnapshot, type Status } from '../shared/contract.ts'

import { createImageDownloadHandler } from './image-download.ts'
import type { SearchService } from './search-request.ts'
import type { SearchRequest, StandaloneSearchResult } from './search-tool.ts'

export const name = packageName
export const inject = ['llm', 'authorization', 'credentials', 'connection', 'webServer']
export const Config = z.object({
  useModelEgress: z.boolean().default(false).volatile(),
  modelPreferences: z.dict(z.object({ hidden: z.boolean(), label: z.string().max(256) }),
    z.string().pattern(/^[a-zA-Z0-9][\w.-]{0,127}$/)).default({}).volatile(),
})

declare module '@deepseek-ai/cordis' {
  interface Context {
    antonovCodex: {
      generate(prompt: string, signal: AbortSignal, options?: ImageOptions): Promise<ImageResult & { signal: AbortSignal }>
      readQuota(signal: AbortSignal): Promise<QuotaSnapshot>
      clearQuota(): void
      supportsSearch(model: string, signal?: AbortSignal): Promise<boolean>
      registerSearch(service: SearchService): () => void
      searchAccountSignal(): AbortSignal
      runWebSearch(input: SearchRequest, signal: AbortSignal): Promise<StandaloneSearchResult>
    }
  }
}

function send(res: ServerResponse, status: number, payload?: unknown) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(payload === undefined ? undefined : JSON.stringify(payload))
}

export function apply(ctx: Context, config: { useModelEgress: Volatile<boolean>; modelPreferences: Volatile<ModelPreferences> }) {
  const useModelEgress = () => config.useModelEgress.get()
  const directFetch = fetch
  const egress = createModelEgress(directFetch, undici)
  const request: typeof fetch = (input, options) => (useModelEgress() ? egress.fetch : directFetch)(input, options)
  ctx.inject(['settings'], scope => {
    scope.effect(() => scope.settings.configure({ auto: false }, ctx.fiber))
    scope.on('settings/document-updated', ns => {
      if (ns === providerComponent) ctx.emit('llm/models-updated', route)
    })
  })
  const catalog = new Snapshot<CatalogModel[]>(5 * 60_000)
  const quota = new Snapshot<QuotaWindow[]>(60_000)
  const quotaPace = new QuotaPaceTracker()
  const clearQuota = () => { quota.clear(); quotaPace.clear() }
  const lifecycle = new AbortController()
  const fastModels = new Map<string, Set<string>>()
  const fastEnabled = (sessionId: string, model: string) => fastModels.get(sessionId)?.has(model) ?? false
  const invalidate = () => { catalog.clear(); clearQuota() }
  const account = connectAccount(ctx, () => {
    fastModels.clear()
    invalidate()
    ctx.emit('llm/models-updated', route)
  }, useModelEgress)
  const transport = new Backend(account.bearer, request, undefined, attributionHeaders()['user-agent'], invalidate)
  const readQuota = async (signal: AbortSignal): Promise<QuotaSnapshot> => {
    const identity = account.scope()
    if (!await account.signedIn()) return { windows: [] }
    const requestSignal = AbortSignal.any([lifecycle.signal, identity, signal])
    requestSignal.throwIfAborted()
    try {
      const windows = await quota.load(() => transport.quota(requestSignal))
      requestSignal.throwIfAborted()
      const at = quota.current?.at
      return { windows, at, pace: quotaPace.read(windows, at) }
    } catch (error) {
      if (!identity.aborted && error instanceof AuthError) catalog.clear()
      throw error
    }
  }
  let search: SearchService | undefined
  const { supportsFast, supportsSearch, catalogModels } = installAdapter(ctx, account, transport, catalog,
    invalidate, request, fastEnabled, () => config.modelPreferences.get(), () => search)
  async function renderImage(prompt: string, signal: AbortSignal, options?: ImageOptions) {
    const requestSignal = AbortSignal.any([lifecycle.signal, signal, account.scope()])
    try {
      const result = await transport.image(prompt, requestSignal, options)
      requestSignal.throwIfAborted()
      return { ...result, signal: requestSignal }
    } catch (error) {
      if (error instanceof AuthError) invalidate()
      throw error
    }
  }
  ctx.provide('antonovCodex', { generate: renderImage, readQuota, clearQuota, supportsSearch,
    searchAccountSignal: account.scope,
    runWebSearch(input, signal) {
      return transport.search(input, AbortSignal.any([lifecycle.signal, signal, account.scope()]))
    },
    registerSearch(service) {
      search = service
      return () => { if (search === service) search = undefined }
    },
  })
  ctx.effect(() => async () => {
    lifecycle.abort()
    ctx.authorization.cancel(accountKey)
    invalidate()
    await egress.close()
  })

  let phase: Phase = 'idle'
  let code: string | undefined
  const authBusy = () => phase === 'running' || phase === 'signing-out'
  const fastHandler = async (req: IncomingMessage, res: ServerResponse) => {
    const admission = ctx.connection.admit(req)
    if ('rejection' in admission) return send(res, admission.rejection)
    if (admission.peer.principal.kind !== 'owner') return send(res, 403)
    if (req.method !== 'GET' && req.method !== 'PUT') {
      res.setHeader('allow', 'GET, PUT')
      return send(res, 405)
    }
    if (req.method === 'PUT') {
      if (req.headers['sec-fetch-site'] === 'cross-site') return send(res, 403)
      if (req.headers['content-type'] !== 'application/json') return send(res, 415)
    }
    const params = new URL(req.url ?? fastPath, 'http://local').searchParams
    const session = params.get('session') ?? ''
    const model = params.get('model') ?? ''
    const requested = params.get('enabled')
    const valid = /^[a-zA-Z0-9][\w.-]{0,127}$/
    if (!valid.test(session) || !valid.test(model) ||
        (req.method === 'PUT' && requested !== 'true' && requested !== 'false')) return send(res, 400)
    const history = ctx.get('sessionQuery')
    if (!history) return send(res, 503)
    const sessionId = session as Parameters<SessionQueryEngine['inspectSession']>[0]
    try { await history.inspectSession(sessionId, () => true, lifecycle.signal) }
    catch { return send(res, 404) }
    try {
      const identity = account.scope()
      const available = await supportsFast(model, lifecycle.signal)
      identity.throwIfAborted()
      if (req.method === 'PUT') {
        if (!available || authBusy()) return send(res, 409)
        const current = ctx.get('agents')?.get(sessionId)?.model.current()
        if (current && (current.provider !== route || current.model !== model)) return send(res, 409)
        if (requested === 'true') {
          const selected = fastModels.get(session) ?? new Set<string>()
          selected.add(model)
          fastModels.set(session, selected)
        } else {
          const selected = fastModels.get(session)
          selected?.delete(model)
          if (!selected?.size) fastModels.delete(session)
        }
      }
      return send(res, 200, { available, enabled: available && fastEnabled(session, model) } satisfies FastStatus)
    } catch { return send(res, 503) }
  }
  const handler = async (req: IncomingMessage, res: ServerResponse) => {
    const admission = ctx.connection.admit(req)
    if ('rejection' in admission) return send(res, admission.rejection)
    if (admission.peer.principal.kind !== 'owner') return send(res, 403)
    if (req.url === modelsPath) {
      if (req.method !== 'GET') {
        res.setHeader('allow', 'GET')
        return send(res, 405)
      }
      try {
        return send(res, 200, await catalogModels(lifecycle.signal))
      } catch {
        return send(res, 503)
      }
    }
    if (req.url !== apiPath) return send(res, 404)
    if (req.method !== 'GET' && req.headers['sec-fetch-site'] === 'cross-site') return send(res, 403)
    try {
      if (req.method === 'GET') {
        const status: Status = {
          signedIn: await account.signedIn(), phase,
          ...(phase === 'running' && code && { code, verificationUrl }),
          ...(catalog.current && { catalog: { count: catalog.current.value.length, at: catalog.current.at } }),
          ...(quota.current && { quotas: { windows: quota.current.value.length, at: quota.current.at } }),
        }
        return send(res, 200, status)
      }
      if (req.method === 'POST') {
        if (req.headers['content-type'] !== 'application/json') return send(res, 415)
        if (authBusy()) return send(res, 409)
        if (await account.signedIn()) return send(res, 409)
        if (authBusy()) return send(res, 409)
        phase = 'running'
        code = undefined
        const signal = AbortSignal.any([lifecycle.signal, AbortSignal.timeout(10 * 60_000)])
        void ctx.authorization.begin({
          key: accountKey, method: 'device-code', signal,
          interaction: {
            notify(notice) { if (notice.url === verificationUrl) code = notice.code },
            async prompt() { throw new Error('Interactive text input is unavailable') },
          },
        }).then(() => { phase = 'idle' }, () => { phase = 'failed' }).finally(() => { code = undefined })
        return send(res, 202)
      }
      if (req.method === 'DELETE') {
        if (req.headers['content-type'] !== 'application/json') return send(res, 415)
        if (phase === 'running') {
          ctx.authorization.cancel(accountKey)
          return send(res, 202)
        }
        if (phase === 'signing-out') return send(res, 409)
        phase = 'signing-out'
        invalidate()
        try { await account.signOut() }
        finally { phase = 'idle' }
        return send(res, 204)
      }
      res.setHeader('allow', 'GET, POST, DELETE')
      return send(res, 405)
    } catch {
      return send(res, 500, { error: 'Codex account operation failed' })
    }
  }
  ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: apiPath, handler }))
  ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: modelsPath, handler }))
  ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: fastPath, handler: fastHandler }))
  ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: imageFilePath, handler: createImageDownloadHandler(ctx) }))
}
