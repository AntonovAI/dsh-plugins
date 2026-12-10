import { createHash, randomUUID } from 'node:crypto'
import sharp from 'sharp'
import type { StoredImageAttachment } from '@deepseek-ai/dsh-attachment'
import type { QuotaWindow } from '../shared/contract.ts'
import { catalogUrl, editUrl, imageUrl, quotaUrl, searchUrl } from './egress.ts'
import type { SearchRequest, StandaloneSearchResult } from './search-tool.ts'

const routes = {
  catalog: catalogUrl,
  quota: quotaUrl,
  image: imageUrl,
  edit: editUrl,
  search: searchUrl,
}
export const imageModel = 'gpt-image-2'
export const maxEditImageBytes = 10 * 1024 * 1024
export const maxImageInputBytes = 20 * 1024 * 1024
export const maxImageInputs = 5
export const editImageTypes: readonly string[] = ['image/png', 'image/jpeg', 'image/webp']
export type ImageOutput = { format: 'png' } | { format: 'gif'; frame_count?: number; frame_duration_ms?: number }
export interface ImageOptions {
  inputs?: readonly StoredImageAttachment[]
  size?: string
  quality?: 'auto' | 'low' | 'medium' | 'high'
  background?: 'auto' | 'opaque' | 'transparent'
  n?: number
  output?: ImageOutput
  model?: typeof imageModel
}
export interface GeneratedImage {
  data: Buffer
  format: 'png' | 'gif'
  width: number
  height: number
  transparent: boolean
  frameDelays?: number[]
}
export interface ImageResult {
  images: GeneratedImage[]
  quality?: string
  background?: string
  model?: string
}
type ImageRequest = Pick<ImageOptions, 'size' | 'quality' | 'background' | 'n'> & {
  model: string
  prompt: string
  images?: { image_url: string }[]
  output_format?: 'gif'
  frame_count?: number
  frame_duration_ms?: number
}
export interface Bearer { access: string; accountId: string; scope?: AbortSignal }
export interface CatalogModel {
  id: string
  name: string
  input?: ('text' | 'image')[]
  contextWindow?: number
  maxTokens?: number
  efforts: string[]
  defaultEffort?: string
  supportsFast: boolean
}

export function canUseSearch(model: Pick<CatalogModel, 'id'>): boolean {
  // The adapter uses full Codex Responses over SSE. The catalog's Lite flag
  // selects a transport in the Codex client, and supports_search_tool describes tool_search.
  return model.id === 'gpt-6.2-sol' || model.id === 'gpt-6.1-terra'
}
export type { QuotaWindow }

export class AuthError extends Error {}

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
const positive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0
const label = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9][\w.-]{0,127}$/.test(value)

function searchBody({ sessionId, ...payload }: SearchRequest, accountId: string) {
  const digest = createHash('sha256').update(JSON.stringify([sessionId, accountId])).digest('hex')
  const id = `${digest.slice(0, 8)}-${digest.slice(8, 12)}-8${digest.slice(13, 16)}-a${digest.slice(17, 20)}-${digest.slice(20, 32)}`
  return { id, ...payload }
}

function decodeSearch(value: unknown): StandaloneSearchResult {
  if (!object(value) || typeof value.output !== 'string' || !value.output.trim() ||
    (value.results != null && !Array.isArray(value.results))) throw new Error('Codex returned an invalid search response')
  return { output: value.output, ...(value.results && { results: value.results as StandaloneSearchResult['results'] }) }
}

export function decodeCatalog(body: unknown): CatalogModel[] {
  if (!object(body) || !Array.isArray(body.models)) throw new Error('Codex returned an invalid catalog')
  const seen = new Set<string>()
  const models = body.models.filter(row => object(row) && row.visibility === 'list').map(row => {
    if (!label(row.slug) || seen.has(row.slug) || typeof row.display_name !== 'string' ||
      row.display_name.length > 256 || !Array.isArray(row.supported_reasoning_levels)) throw new Error('Codex returned an invalid model')
    seen.add(row.slug)
    const input = Array.isArray(row.input_modalities) ? row.input_modalities.filter((item: unknown): item is 'text' | 'image' => item === 'text' || item === 'image') : undefined
    const supportsFast = (Array.isArray(row.service_tiers) && row.service_tiers.some((tier: unknown) => object(tier) && tier.id === 'priority'))
      || (Array.isArray(row.additional_speed_tiers) && row.additional_speed_tiers.includes('fast'))
    return {
      id: row.slug, name: row.display_name, supportsFast,
      ...(input && { input }),
      ...(positive(row.context_window) && { contextWindow: row.context_window }),
      ...(positive(row.max_output_tokens) && { maxTokens: row.max_output_tokens }),
      efforts: row.supported_reasoning_levels.flatMap((item: unknown) => object(item) && label(item.effort) ? [item.effort] : []),
      ...(label(row.default_reasoning_level) && { defaultEffort: row.default_reasoning_level }),
    }
  })
  if (models.length === 0) throw new Error('Codex returned an empty catalog')
  return models
}

export function decodeQuota(body: unknown): QuotaWindow[] {
  if (!object(body)) throw new Error('Codex returned invalid quota data')
  const extra = Array.isArray(body.additional_rate_limits) ? body.additional_rate_limits : []
  return [{ metered_feature: 'codex', rate_limit: body.rate_limit }, ...extra].flatMap(item => {
    if (!object(item) || !label(item.metered_feature) || !object(item.rate_limit)) return []
    return [item.rate_limit.primary_window, item.rate_limit.secondary_window].flatMap(window => {
      if (window === null || window === undefined) return []
      if (!object(window) || typeof window.used_percent !== 'number' || !Number.isFinite(window.used_percent) ||
        window.used_percent < 0 || window.used_percent > 100 || !positive(window.limit_window_seconds)) throw new Error('Codex returned an invalid quota window')
      return [{ bucket: item.metered_feature as string, usedPercent: window.used_percent,
        durationSeconds: window.limit_window_seconds, ...(positive(window.reset_at) && { resetsAt: window.reset_at }) }]
    })
  })
}

async function decodeImage(item: unknown): Promise<GeneratedImage> {
  const encoded = object(item) ? item.b64_json : undefined
  if (typeof encoded !== 'string' || !encoded) throw new Error('Codex returned an invalid image')
  const data = Buffer.from(encoded, 'base64')
  if (data.toString('base64') !== encoded) throw new Error('Codex returned invalid Base64 image data')
  try {
    const image = sharp(data, { animated: true, limitInputPixels: 64_000_000 })
    const { format, width, height, pageHeight, delay, pages } = await image.metadata()
    if ((format !== 'png' && format !== 'gif') || !positive(width) || !positive(height)) throw new Error()
    const frameDelays = format === 'gif' ? delay ?? [0] : undefined
    if (frameDelays && frameDelays.length !== (pages ?? 1)) throw new Error()
    const { isOpaque } = await image.stats()
    return { data, width, height: pageHeight ?? height, format, transparent: !isOpaque,
      ...(frameDelays && { frameDelays }) }
  } catch {
    throw new Error('Codex returned an invalid PNG or GIF image')
  }
}

async function decodeImages(body: unknown, signal?: AbortSignal): Promise<ImageResult> {
  if (!object(body) || !Array.isArray(body.data) || body.data.length === 0) throw new Error('Codex returned no images')
  const images: GeneratedImage[] = []
  // Decode serially to bound native image processing memory for multi-image responses.
  for (const item of body.data) {
    signal?.throwIfAborted()
    images.push(await decodeImage(item))
    signal?.throwIfAborted()
  }
  return { images, ...(label(body.quality) && { quality: body.quality }),
    ...(label(body.background) && { background: body.background }), ...(label(body.model) && { model: body.model }) }
}

async function readJson(response: Response, limit: number): Promise<unknown> {
  if (!response.body || !response.headers.get('content-type')?.startsWith('application/json')) {
    await response.body?.cancel()
    throw new Error('Codex returned an unexpected content type')
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let length = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > limit) throw new Error('Codex response exceeds the byte limit')
      chunks.push(value)
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, length))) }
  catch { throw new Error('Codex returned malformed JSON') }
}

export class Backend {
  private readonly authorize: (signal: AbortSignal) => Promise<Bearer>
  private readonly request: typeof fetch
  private readonly timeout: number
  private readonly userAgent: string
  private readonly unauthorized?: () => void

  constructor(authorize: (signal: AbortSignal) => Promise<Bearer>, request = fetch, timeout = 15_000,
    userAgent = 'dsh-codex-oauth/0.9.0', unauthorized?: () => void) {
    this.authorize = authorize
    this.request = request
    this.timeout = timeout
    this.userAgent = userAgent
    this.unauthorized = unauthorized
  }

  async catalog(signal?: AbortSignal) { return this.read('catalog', decodeCatalog, signal) }
  async quota(signal?: AbortSignal) { return this.read('quota', decodeQuota, signal) }
  async search(input: SearchRequest, signal?: AbortSignal) { return this.read('search', decodeSearch, signal, input) }
  async image(prompt: string, signal?: AbortSignal, options: ImageOptions = {}) {
    signal?.throwIfAborted()
    const { inputs = [], model = imageModel, output, size, quality, background, n } = options
    if (inputs.length > maxImageInputs) throw new Error('Codex accepts up to five input images')
    let bytesTotal = 0
    for (const { ref, data } of inputs) {
      if (!editImageTypes.includes(ref.mediaType) || !ref.bytes || ref.bytes !== data.byteLength || ref.bytes > maxEditImageBytes) {
        throw new Error('Codex requires each input to be a valid PNG, JPEG, or WebP image within the byte limit')
      }
      bytesTotal += ref.bytes
    }
    if (bytesTotal > maxImageInputBytes) throw new Error('Codex image inputs exceed the combined byte limit')
    const images = inputs.map(({ ref, data }) => ({
      image_url: `data:${ref.mediaType};base64,${Buffer.from(data).toString('base64')}`,
    }))
    const gif = output?.format === 'gif' ? output : undefined
    return this.read(images.length ? 'edit' : 'image', decodeImages, signal, {
      model, prompt, size, quality, background, n,
      ...(images.length && { images }),
      ...(gif && { output_format: 'gif', frame_count: gif.frame_count, frame_duration_ms: gif.frame_duration_ms }),
    })
  }

  private async read<T>(operation: keyof typeof routes, decode: (value: unknown, signal: AbortSignal) => T | Promise<T>,
    signal?: AbortSignal, body?: ImageRequest | SearchRequest): Promise<T> {
    const timeout = AbortSignal.timeout(body ? 110_000 : this.timeout)
    const limit = signal ? AbortSignal.any([signal, timeout]) : timeout
    const id = randomUUID()
    let requestSignal: AbortSignal | undefined
    try {
      limit.throwIfAborted()
      const account = await this.authorize(limit)
      account.scope?.throwIfAborted()
      requestSignal = account.scope ? AbortSignal.any([limit, account.scope]) : limit
      requestSignal.throwIfAborted()
      const payload = body && ('commands' in body ? searchBody(body, account.accountId) : body)
      const response = await this.request(routes[operation], {
        method: body ? 'POST' : 'GET', redirect: 'error', signal: requestSignal,
        headers: { accept: 'application/json', authorization: 'Bearer ' + account.access,
          'chatgpt-account-id': account.accountId, 'x-client-request-id': id, 'user-agent': this.userAgent,
          originator: 'deepseek-harness', ...(body && { 'content-type': 'application/json' }) },
        ...(payload && { body: JSON.stringify(payload) }),
      })
      if (!response.ok) {
        if (body && 'output_format' in body && body.output_format === 'gif' && response.status === 400) {
          const error = await readJson(response, 4096).catch(() => undefined)
          requestSignal.throwIfAborted()
          if (object(error) && error.detail === 'GIF output is not enabled for this request.') {
            throw new Error('Codex GIF output is not enabled for this request.')
          }
        } else await response.body?.cancel()
        requestSignal.throwIfAborted()
        const message = `Codex ${operation} HTTP ${response.status} (${id})`
        if (response.status === 401 || response.status === 403) {
          this.unauthorized?.()
          throw new AuthError(message)
        }
        throw new Error(message)
      }
      const value = await readJson(response, body && operation !== 'search' ? 32 * 1024 * 1024 : 4 * 1024 * 1024)
      requestSignal.throwIfAborted()
      const decoded = await decode(value, requestSignal)
      requestSignal.throwIfAborted()
      return decoded
    } catch (error) {
      signal?.throwIfAborted()
      if (timeout.aborted) throw new Error(`Codex ${operation} timed out (${id})`)
      requestSignal?.throwIfAborted()
      if (error instanceof AuthError || (error instanceof Error && error.message.startsWith('Codex '))) throw error
      throw new Error(`Codex ${operation} connection failed (${id})`)
    }
  }
}
