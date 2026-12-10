import assert from 'node:assert/strict'
import { fixtureGif } from './fixture-png.mjs'
import sharp from 'sharp'
import test from 'node:test'
import { AttachmentId } from '@deepseek-ai/dsh-attachment'
import { AuthError, Backend, decodeCatalog, decodeQuota } from '../src/host/backend.ts'
import { Snapshot } from '../src/host/snapshot.ts'
import { makeModel } from '../src/host/provider.ts'

test('catalog uses live metadata and excludes hidden models', () => {
  const visible = { slug: 'new-model', display_name: 'New model', visibility: 'list', context_window: 50000,
    input_modalities: ['text', 'image'], default_reasoning_level: 'low', supported_reasoning_levels: [{ effort: 'low' }, { effort: 'ultra' }] }
  assert.deepEqual(decodeCatalog({ models: [visible, { ...visible, slug: 'hidden', visibility: 'hide' }] }), [{
    id: 'new-model', name: 'New model', supportsFast: false, contextWindow: 50000, input: ['text', 'image'], defaultEffort: 'low', efforts: ['low', 'ultra'],
  }])
  assert.throws(() => decodeCatalog({ models: [] }))
  assert.throws(() => decodeCatalog({ models: [{ ...visible, supported_reasoning_levels: 1 }] }))
})

test('quota only includes actual, valid windows', () => {
  assert.deepEqual(decodeQuota({ rate_limit: { primary_window: null,
    secondary_window: { used_percent: 12, limit_window_seconds: 604800, reset_at: 123456 } } }),
  [{ bucket: 'codex', usedPercent: 12, durationSeconds: 604800, resetsAt: 123456 }])
  assert.deepEqual(decodeQuota({ rate_limit: null }), [])
  assert.throws(() => decodeQuota({ rate_limit: { primary_window: { used_percent: 101 } } }))
})

test('catalog can expose a new model before pi-ai knows it', () => {
  const [row] = decodeCatalog({ models: [{ slug: 'new-codex', display_name: 'New Codex', visibility: 'list',
    supported_reasoning_levels: [{ effort: 'low' }, { effort: 'ultra' }], default_reasoning_level: 'low' }] })
  const model = makeModel(row)
  assert.equal(model.id, 'new-codex')
  assert.equal(model.contextWindow, 32_768)
  assert.equal(model.thinkingLevelMap?.low, 'low')
  assert.equal(model.thinkingLevelMap?.max, null)
  assert.ok(!Object.hasOwn(model.thinkingLevelMap ?? {}, 'ultra'))
})

test('requests reject redirects, bound failure messages and honour cancellation', async () => {
  const account = { access: 'fixture', accountId: 'fixture' }
  const backend = new Backend(async () => account, async (request, options) => {
    assert.equal(String(request), 'https://chatgpt.com/backend-api/wham/usage')
    assert.equal(options?.redirect, 'error')
    return new Response('upstream secret', { status: 401 })
  })
  await assert.rejects(backend.quota(), error => error instanceof AuthError && !error.message.includes('secret'))
  const rateLimited = new Backend(async () => account, async () => new Response('private', { status: 429 }))
  await assert.rejects(rateLimited.quota(), /quota HTTP 429/)
  const short = new Backend(async () => account, async (_, options) => {
    assert.ok(options?.signal)
    return new Promise((_, reject) => options.signal!.addEventListener('abort', () => reject(options.signal!.reason), { once: true }))
  }, 10)
  await assert.rejects(short.quota(), /quota timed out/)
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(short.quota(controller.signal), { name: 'AbortError' })
})

test('abandoned account result cannot repopulate the snapshot', async () => {
  let resolve!: (value: string) => void
  const snapshot = new Snapshot<string>(60_000)
  const first = snapshot.load(() => new Promise(r => { resolve = r }))
  snapshot.clear()
  const second = snapshot.load(async () => 'new account')
  resolve('old account')
  await assert.rejects(first, /account changed/)
  assert.equal(await second, 'new account')
  assert.equal(snapshot.current?.value, 'new account')
})

test('clearing a snapshot preserves its safe authentication error', async () => {
  const snapshot = new Snapshot<string>(60_000)
  const error = new AuthError('Codex catalog HTTP 401')
  const load = snapshot.load(async () => { snapshot.clear(); throw error })
  assert.equal(await load.catch(reason => reason), error)
  assert.equal(snapshot.current, undefined)
})

const png64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWNgYGAAAAAEAAGjChXjAAAAAElFTkSuQmCC'
const gif64 = fixtureGif.toString('base64')

test('image transport sends exact defaults and preserves input order and explicit options', async () => {
  const captures: { url: string; body: unknown }[] = []
  const backend = new Backend(async () => ({ access: 'fixture', accountId: 'fixture' }), async (url, options) => {
    assert.equal(options?.redirect, 'error')
    captures.push({ url: String(url), body: JSON.parse(String(options?.body)) })
    return Response.json({ data: [{ b64_json: png64 }, { b64_json: png64 }], quality: 'low', background: 'opaque' })
  })
  const input = (value: string) => {
    const data = Buffer.from(value)
    return { data, ref: { attachmentId: AttachmentId(value), mediaType: 'image/png' as const, bytes: data.length, width: 1, height: 1 } }
  }
  const target = input('target'), reference = input('reference')
  const result = await backend.image('Draw')
  assert.equal(result.images.length, 2)
  assert.deepEqual(result.images.map(item => [item.format, item.width, item.height]), [['png', 1, 1], ['png', 1, 1]])
  assert.equal(result.quality, 'low')
  await backend.image('Edit', undefined, { inputs: [target, reference], size: '1536x1024', quality: 'high',
    background: 'transparent', n: 2, output: { format: 'gif', frame_count: 3, frame_duration_ms: 300 } })
  await assert.rejects(backend.image('Too many', undefined, { inputs: Array(6).fill(target) }), /up to five/)
  await assert.rejects(backend.image('Bad input', undefined, { inputs: [{ ...target, data: Buffer.alloc(0) }] }), /valid PNG/)
  assert.deepEqual(captures, [
    { url: 'https://chatgpt.com/backend-api/codex/images/generations', body: { model: 'gpt-image-2', prompt: 'Draw' } },
    { url: 'https://chatgpt.com/backend-api/codex/images/edits', body: { model: 'gpt-image-2', prompt: 'Edit',
      size: '1536x1024', quality: 'high', background: 'transparent', n: 2, output_format: 'gif', frame_count: 3, frame_duration_ms: 300,
      images: [target, reference].map(({ data }) => ({ image_url: 'data:image/png;base64,' + data.toString('base64') })) } },
  ])
})

test('image transport verifies the whole batch and measures GIF frame durations', async () => {
  let payload: unknown = { data: [{ b64_json: gif64 }] }
  const backend = new Backend(async () => ({ access: 'fixture', accountId: 'fixture' }), async () => Response.json(payload))
  const result = await backend.image('Animate')
  assert.deepEqual(result.images[0], { data: Buffer.from(gif64, 'base64'), format: 'gif',
    width: 1, height: 1, transparent: false, frameDelays: [200, 300] })
  for (const data of [[], [{ b64_json: 'bad-' }], [{ b64_json: png64 }, { b64_json: 'dGV4dA==' }]]) {
    payload = { data }
    await assert.rejects(backend.image('Draw'), /image|PNG or GIF/)
  }
})

test('measures actual PNG transparency even when response metadata claims an opaque background', async () => {
  const png = await sharp({ create: { width: 2, height: 1, channels: 4,
    background: { r: 20, g: 30, b: 40, alpha: 0.5 } } }).png().toBuffer()
  const backend = new Backend(async () => ({ access: 'fixture', accountId: 'fixture' }), async () =>
    Response.json({ data: [{ b64_json: png.toString('base64') }], background: 'opaque' }))
  const result = await backend.image('Draw')
  assert.equal(result.background, 'opaque')
  assert.equal(result.images[0].transparent, true)
})

test('revoking OAuth after the body is read aborts image decoding', async () => {
  const scope = new AbortController()
  const bytes = Buffer.from(png64, 'base64')
  const body = Buffer.from(JSON.stringify({ data: Array.from({ length: 8 }, () => ({ b64_json: bytes.toString('base64') })) }))
  const backend = new Backend(async () => ({ access: 'fixture', accountId: 'fixture', scope: scope.signal }), async () =>
    new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(body)
        controller.close()
        setImmediate(() => scope.abort())
      },
    }), { headers: { 'content-type': 'application/json' } }))
  await assert.rejects(backend.image('Draw'), { name: 'AbortError' })
})

test('GIF not enabled produces a safe actionable error', async () => {
  const backend = new Backend(async () => ({ access: 'fixture', accountId: 'fixture' }), async () =>
    Response.json({ detail: 'GIF output is not enabled for this request.' }, { status: 400 }))
  await assert.rejects(backend.image('Animate', undefined, { output: { format: 'gif' } }), /GIF output is not enabled/)
})

test('only catalog models with an explicit Fast capability advertise priority', () => {
  const model = { display_name: 'Fixture', visibility: 'list', supported_reasoning_levels: [] }
  const models = decodeCatalog({ models: [
    { ...model, slug: 'priority', service_tiers: [{ id: 'priority' }] },
    { ...model, slug: 'legacy', additional_speed_tiers: ['fast'] },
    { ...model, slug: 'standard', service_tiers: [{ id: 'ultrafast' }, 'priority'] },
  ] })
  assert.deepEqual(models.map(row => row.supportsFast === true), [true, true, false])
})
