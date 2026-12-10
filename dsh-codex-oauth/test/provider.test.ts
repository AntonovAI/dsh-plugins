import assert from 'node:assert/strict'
import test from 'node:test'
import { zstdDecompressSync } from 'node:zlib'
import type { Context } from '@deepseek-ai/cordis'
import { createDeveloperMessage, LlmAdapter, ReasoningEffortId } from '@deepseek-ai/dsh-llm'
import { openaiCodexProvider } from '@earendil-works/pi-ai/providers/openai-codex'
import { connectAccount } from '../src/host/account.ts'
import { Backend, type CatalogModel } from '../src/host/backend.ts'
import { installAdapter, makeModel, route } from '../src/host/provider.ts'
import { Snapshot } from '../src/host/snapshot.ts'
import type { SearchService } from '../src/host/search-request.ts'

declare module '@deepseek-ai/dsh-llm' {
  interface LlmRequestPurposeMap { compaction: true }
}

const row = (name: string) => ({
  slug: name, display_name: name, visibility: 'list',
  default_reasoning_level: 'low', supported_reasoning_levels: [{ effort: 'low' }],
})

function setup(request: typeof fetch, fastEnabled?: (session: string, model: string) => boolean,
  preferences?: () => Record<string, { label?: string; hidden?: boolean }>, getSearch?: () => SearchService | undefined) {
  const catalog = new Snapshot<CatalogModel[]>(60_000)
  let record: ReturnType<typeof grant> | undefined = grant('first')
  function grant(accountId: string) {
    const claims = Buffer.from(JSON.stringify({ 'https://api.openai.com/auth': { chatgpt_account_id: accountId } })).toString('base64url')
    return { kind: 'grant', payload: { type: 'oauth', access: 'e30.' + claims + '.fixture',
      refresh: 'fixture', expires: Date.now() + 60 * 60_000, accountId } }
  }
  let adapter: LlmAdapter | undefined
  const ctx = {
    effect() {}, authorization: { registerFlow() {} },
    credentials: { async readRecord() { return record }, async deleteRecord() { record = undefined } },
    llm: { registerAdapter(routes: string[], provider: LlmAdapter) {
      assert.deepEqual(routes, [route])
      adapter = provider
    } },
  } as unknown as Context
  const clear = () => catalog.clear()
  const account = connectAccount(ctx, clear)
  const backend = new Backend(account.bearer, request)
  const { catalogModels } = installAdapter(ctx, account, backend, catalog, clear, request, fastEnabled, preferences, getSearch)
  assert.ok(adapter)
  return { adapter, account, catalog, catalogModels, useSecondGrant() { record = grant('second') } }
}

test('catalog preferences change selection labels and visibility without changing model IDs or resolution', async () => {
  const preferences: Record<string, { label?: string; hidden?: boolean }> = {}
  const { adapter, catalogModels } = setup(async input => {
    if (new URL(String(input)).pathname.endsWith('/models')) return Response.json({
      models: [row('first'), row('second'), row('new-model')],
    })
    assert.fail('Catalog reads must not request usage')
  }, undefined, () => preferences)
  const entries = async () => (await adapter.listModels(route)).map(({ id, name }) => [id, name])
  assert.deepEqual(await entries(), [['first', 'first'], ['second', 'second'], ['new-model', 'new-model']])
  preferences.first = { label: 'Моя модель' }
  preferences.second = { hidden: true }
  assert.deepEqual(await entries(), [['first', 'Моя модель'], ['new-model', 'new-model']])
  assert.deepEqual((await catalogModels(new AbortController().signal)).map(({ id, name }) => [id, name]),
    [['first', 'first'], ['second', 'second'], ['new-model', 'new-model']])
  assert.equal((await adapter.resolveModel(route, 'second')).id, 'second')
  delete preferences.first
  delete preferences.second
  assert.deepEqual(await entries(), [['first', 'first'], ['second', 'second'], ['new-model', 'new-model']])
})

test('adds hosted search on full Responses for validated models with Lite catalog metadata', async () => {
  const payloads: Record<string, unknown>[] = []
  const sessionId = 'session-search' as NonNullable<Parameters<LlmAdapter['stream']>[0]['sessionId']>
  let mode: 'cached' | 'indexed' | 'live' = 'cached'
  let enabled = true
  let execution: 'hosted' | 'standalone' = 'hosted'
  const { adapter } = setup(async (input, init) => {
    if (new URL(String(input)).pathname.endsWith('/models')) return Response.json({ models: [
      { ...row('gpt-6.2-sol'), supports_search_tool: true, use_responses_lite: true, additional_speed_tiers: ['fast'] },
      { ...row('gpt-6.1-terra'), supports_search_tool: false, use_responses_lite: true },
      { ...row('fixture-lite'), supports_search_tool: true, use_responses_lite: true },
      { ...row('fixture-unknown'), supports_search_tool: true },
    ] })
    assert.equal(new URL(String(input)).pathname, '/backend-api/codex/responses')
    const compressed = new Headers(init?.headers).get('content-encoding') === 'zstd'
    payloads.push(JSON.parse(compressed ? zstdDecompressSync(init?.body as Buffer).toString() : String(init?.body)))
    return new Response(null, { status: 429 })
  }, () => true, undefined, () => enabled ? {
    settings: () => ({ mode, allowed_domains: mode === 'indexed' ? 'nasa.gov' : '',
      blocked_domains: mode === 'indexed' ? 'images.nasa.gov' : '' }),
    capture: () => undefined,
    execution: () => execution,
  } : undefined)
  async function send(model = 'gpt-6.2-sol', purpose?: 'compaction') {
    for await (const _ of adapter.stream({ provider: route, model, sessionId, purpose,
      messages: [
        createDeveloperMessage({ source: { kind: 'system-prompt' }, content: [{ type: 'tool-addition', toolName: 'test_tool' }] }),
        { role: 'user', content: [{ type: 'text', text: 'Fixture' }] },
      ],
      tools: [{ name: 'test_tool', description: 'Another tool', parameters: { type: 'object', properties: {} } }],
    })) { /* drain */ }
  }
  await send()
  mode = 'indexed'
  await send()
  mode = 'live'
  await send()
  await send('gpt-6.2-sol', 'compaction')
  for (const model of ['gpt-6.1-terra', 'fixture-lite', 'fixture-unknown']) await send(model)
  execution = 'standalone'
  await send()
  execution = 'hosted'
  enabled = false
  await send()
  const live = { type: 'web_search', external_web_access: true }
  const expected = [
    { type: 'web_search', external_web_access: false },
    { type: 'web_search', external_web_access: true, indexed_web_access: true,
      filters: { allowed_domains: ['nasa.gov'], blocked_domains: ['images.nasa.gov'] } },
    live, undefined, live,
  ]
  assert.equal(payloads.length, 9)
  for (const [index, payload] of payloads.entries()) {
    const tools = Array.isArray(payload.tools) ? payload.tools : []
    assert.deepEqual(tools.find((tool: { type?: string }) => tool.type === 'web_search'), expected[index])
    if (expected[index]) assert.match(JSON.stringify([tools, payload.input]), /"name":"test_tool"/)
    assert.deepEqual(payload.include, expected[index] ? ['reasoning.encrypted_content', 'web_search_call.action.sources'] : ['reasoning.encrypted_content'])
    assert.equal(payload.tool_choice, 'auto')
  }
  assert.ok(payloads.slice(0, 3).every(payload => payload.service_tier === 'priority'))
})

test('preserves original text on malformed tool calls and stops publishing citations after sign-out', async () => {
  const recorded: unknown[] = []
  const nasa = 'https://www.nasa.gov/'
  const text = 'NASA confirms the launch.'
  const message = { id: 'msg_attempt', type: 'message', role: 'assistant', status: 'completed', content: [
    { type: 'output_text', text, annotations: [{ type: 'url_citation', url: nasa, title: 'NASA', start_index: 0, end_index: 4 }] },
  ] }
  let attempts = 0
  const { adapter, account } = setup(async input => {
    if (new URL(String(input)).pathname.endsWith('/models')) return Response.json({ models: [
      { ...row('gpt-6.2-sol'), supports_search_tool: true, use_responses_lite: true },
    ] })
    const bad = ++attempts === 1
    const second = attempts === 3 ? { ...message, id: 'msg_second' } : undefined
    const tool = { type: 'function_call', id: 'fc_bad', call_id: 'call_bad', name: 'test_tool', arguments: '{"a":]' }
    const events = [
      { type: 'response.output_item.added', output_index: 0, item: { ...message, content: [] } },
      { type: 'response.content_part.added', output_index: 0, part: { type: 'output_text', text: '', annotations: [] } },
      { type: 'response.output_text.delta', output_index: 0, content_index: 0, delta: 'Partial delta' },
      { type: 'response.output_item.done', output_index: 0, item: message },
      ...(bad ? [
        { type: 'response.output_item.added', output_index: 1, item: { ...tool, arguments: '' } },
        { type: 'response.output_item.done', output_index: 1, item: tool },
      ] : []),
      ...(second ? [{ type: 'response.output_item.done', output_index: 1, item: second }] : []),
      { type: 'response.completed', response: { id: 'resp_attempt', status: 'completed',
        output: [message, ...(bad ? [tool] : []), ...(second ? [second] : [])] } },
    ]
    return new Response(Buffer.from(events.map(event => 'data: ' + JSON.stringify(event) + '\n\n').join('')))
  }, undefined, undefined, () => ({ settings: () => ({ mode: 'cached', allowed_domains: '', blocked_domains: '' }), execution: () => 'hosted', capture: () => result => recorded.push(result) }))
  const blocks: string[] = []
  const sessionId = 'session-search' as NonNullable<Parameters<LlmAdapter['stream']>[0]['sessionId']>
  const execute = () => adapter.stream({ provider: route, model: 'gpt-6.2-sol', sessionId,
    messages: [{ role: 'user', content: [{ type: 'text', text: 'Fixture' }] }],
    tools: [{ name: 'test_tool', description: 'Another tool', parameters: { type: 'object', properties: {} } }],
  })
  async function run() {
    for await (const chunk of execute()) if (chunk.type === 'block-end' && chunk.block.type === 'text') blocks.push(chunk.block.text)
  }
  await assert.rejects(run(), { code: 'MALFORMED_RESPONSE' })
  assert.deepEqual(blocks, [text])
  assert.deepEqual(recorded, [])
  await run()
  assert.deepEqual(blocks, [text, `[NASA](<${nasa}>) confirms the launch.`])
  assert.equal(recorded.length, 1)
  const pending = execute()[Symbol.asyncIterator]()
  let next = await pending.next()
  while (!next.done && next.value.type !== 'block-end') next = await pending.next()
  assert.equal(next.done, false)
  await account.signOut()
  await assert.rejects(pending.next(), { name: 'AbortError' })
  assert.equal(recorded.length, 1)
})

test('adapter rejects unknown model and unknown effort before opening Responses', async () => {
  const { adapter } = setup(async input => {
    const url = new URL(String(input))
    if (url.pathname.endsWith('/models')) return Response.json({ models: [row('fixture-model')] })
    assert.fail('Resolving models must not request usage')
  })
  await assert.rejects(adapter.resolveModel(route, 'does-not-exist'), { code: 'UNKNOWN_MODEL' })
  const stream = adapter.stream({ provider: route, model: 'fixture-model', messages: [],
    reasoningEffort: ReasoningEffortId('ultra') })
  await assert.rejects(stream[Symbol.asyncIterator]().next(), { code: 'UNSUPPORTED_REASONING_EFFORT' })
})

test('catalog cannot override an explicit transport prohibition', () => {
  const base = openaiCodexProvider().getModels().find(model => model.id === 'gpt-6.2-sol')
  assert.ok(base)
  const model = makeModel({ id: base.id, name: base.name, efforts: ['low', 'max'], defaultEffort: 'low', supportsFast: false },
    { ...base, thinkingLevelMap: { ...base.thinkingLevelMap, max: null } })
  assert.equal(model.thinkingLevelMap?.max, null)
  assert.equal(model.thinkingLevelMap?.low, base.thinkingLevelMap?.low ?? 'low')
})

test('priority is sent only on normal calls for the enabled session and supported model', async () => {
  const requests: unknown[] = []
  const sessionId = 'session-enabled' as NonNullable<Parameters<LlmAdapter['stream']>[0]['sessionId']>
  const { adapter } = setup(async (input, init) => {
    const path = new URL(String(input)).pathname
    if (path.endsWith('/models')) return Response.json({ models: [
      { ...row('fixture-fast'), service_tiers: [{ id: 'priority' }] }, row('fixture-standard'),
    ] })
    assert.ok(!path.endsWith('/usage'), 'Sending Responses must not request usage')
    const compressed = new Headers(init?.headers).get('content-encoding') === 'zstd'
    const payload = compressed ? zstdDecompressSync(init?.body as Buffer).toString() : String(init?.body)
    requests.push(JSON.parse(payload).service_tier)
    return new Response('fixture refused', { status: 429 })
  }, session => session === sessionId)
  for (const options of [
    { model: 'fixture-fast', sessionId }, { model: 'fixture-fast' },
    { model: 'fixture-standard', sessionId }, { model: 'fixture-fast', sessionId, purpose: 'compaction' },
  ] as const) {
    for await (const _chunk of adapter.stream({ provider: route,
      messages: [{ role: 'user', content: [{ type: 'text', text: 'Fixture' }] }], ...options })) { /* drain */ }
  }
  assert.deepEqual(requests, ['priority', undefined, undefined, undefined])
})

test('delayed catalog responses cannot cross a sign-out', async () => {
  const stale = Promise.withResolvers<Response>()
  const catalogStarted = Promise.withResolvers<void>()
  let firstCatalogReads = 0
  const { adapter, account, catalog, useSecondGrant } = setup(async (input, init) => {
    assert.ok(new URL(String(input)).pathname.endsWith('/models'))
    const owner = new Headers(init?.headers).get('chatgpt-account-id')
    if (owner === 'first') {
      if (++firstCatalogReads > 1) { catalogStarted.resolve(); return stale.promise }
      return Response.json({ models: [row('first')] })
    }
    assert.equal(owner, 'second')
    return Response.json({ models: [row('second')] })
  })
  assert.equal((await adapter.listModels(route))[0]?.id, 'first')
  catalog.clear()
  const old = adapter.listModels(route)
  const refused = assert.rejects(old)
  await catalogStarted.promise
  await account.signOut()
  useSecondGrant()
  assert.equal((await adapter.listModels(route))[0]?.id, 'second')
  stale.resolve(Response.json({ models: [row('late')] }))
  await refused
  assert.equal(catalog.current?.value[0]?.id, 'second')
})
