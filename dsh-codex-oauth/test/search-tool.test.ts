import assert from 'node:assert/strict'
import test from 'node:test'
import type { Message } from '@deepseek-ai/dsh-llm'
import { Backend, AuthError } from '../src/host/backend.ts'
import { recentSearchInput } from '../src/host/search-context.ts'
import { effectiveSearchExecution } from '../src/host/search-request.ts'
import { searchToolName, standaloneSettings, validateSearchCommands } from '../src/host/search-tool.ts'
import { searchUrl } from '../src/host/egress.ts'

test('domain restrictions keep the established hosted path', () => {
  const noDomains = { allowed_domains: '', blocked_domains: '' }
  assert.equal(effectiveSearchExecution(noDomains), 'standalone')
  assert.equal(effectiveSearchExecution({ ...noDomains, allowed_domains: 'nasa.gov' }), 'hosted')
  assert.equal(effectiveSearchExecution({ ...noDomains, blocked_domains: 'science.nasa.gov' }), 'hosted')
  assert.equal(effectiveSearchExecution({ allowed_domains: 'nasa.gov', blocked_domains: 'science.nasa.gov' }), 'hosted')
})

test('standalone commands can be batched and settings use the Codex wire format', () => {
  assert.equal(searchToolName, 'codex_web_search')
  const commands = { search_query: [{ q: 'AI интегратор', recency: 7, domains: ['hh.ru'] }],
    open: [{ ref_id: 'turn0search0' }], find: [{ ref_id: 'turn0search0', pattern: 'n8n' }],
    click: [{ ref_id: 'turn0view0', id: 1 }], response_length: 'medium' }
  assert.doesNotThrow(() => validateSearchCommands(commands))
  assert.throws(() => validateSearchCommands({}), /команд/)
  assert.throws(() => validateSearchCommands({ unsupported: [] }), /аргумент/)
  assert.throws(() => validateSearchCommands({ search_query: Array(4).fill({ q: 'x' }) }), /medium/)
  assert.throws(() => validateSearchCommands({ open: [{ ref_id: 'file:///private/path' }] }), /URL/)
  assert.deepEqual(standaloneSettings('cached', {}),
    { external_web_access: false, allowed_callers: ['direct'] })
  const scoped = { ...commands, user_location: { country: ' us ', city: ' Boston ' }, search_context_size: 'high' }
  validateSearchCommands(scoped)
  assert.deepEqual(standaloneSettings('indexed', scoped), {
    external_web_access: 'indexed', allowed_callers: ['direct'],
    user_location: { type: 'approximate', country: 'US', city: 'Boston' }, search_context_size: 'high',
  })
  assert.deepEqual(standaloneSettings('live', { user_location: { city: 'Москва' } }), {
    external_web_access: true, allowed_callers: ['direct'], user_location: { type: 'approximate', city: 'Москва' },
  })
  assert.deepEqual(standaloneSettings('cached', { user_location: { country: ' ru ' } }).user_location,
    { type: 'approximate', country: 'RU' })
  for (const extra of [{ external_web_access: true }, { allowed_domains: ['hh.ru'] }, { blocked_domains: ['hh.ru'] },
    { search_context_size: 'wide' }, { user_location: {} }, { user_location: { country: 'RUS' } },
    { user_location: { city: ' ' } }, { user_location: { city: 'x'.repeat(101) } },
    { user_location: { city: 'Москва', region: 'Москва' } }]) {
    assert.throws(() => validateSearchCommands({ ...commands, ...extra }))
  }
  assert.throws(() => validateSearchCommands({ user_location: { city: 'Москва' } }), /команд/)
})

test('search history includes at most two visible user messages and bounded assistant text', () => {
  const text = (value: string) => ({ type: 'text', text: value })
  const user = (kind: string, value: string) => ({ role: 'user', source: { kind }, content: [text(value), { type: 'file' }] })
  const assistant = (value: string) => ({ role: 'assistant',
    content: [{ type: 'reasoning', text: 'private trace' }, text(value)],
  })
  const messages = [user('user', 'old'), assistant('old answer'), user('user', 'previous'),
    assistant('Д'.repeat(2500)), { role: 'tool', content: [text('hidden tool output')] },
    user('context', 'hidden context'), user('user', 'current')] as unknown as Message[]
  const input = recentSearchInput(messages)
  assert.deepEqual(input.map(item => [item.role, item.content[0].type]), [
    ['user', 'input_text'], ['assistant', 'output_text'], ['user', 'input_text'],
  ])
  assert.deepEqual([input[0].content[0].text, input[2].content[0].text], ['previous', 'current'])
  assert.ok(Buffer.byteLength(input[1].content[0].text) <= 4000)
  assert.match(input[1].content[0].text, /^Д+(?:…Д+)?$/u)
})

test('search uses one authorized JSON endpoint, keeping references and text unchanged', async () => {
  let currentAccount = 'first'
  let status = 200
  let result: unknown = { output: 'карточка [turn0search0]', results: [{ ref_id: 'turn0search0' }] }
  const payloads: Record<string, unknown>[] = []
  const backend = new Backend(async () => ({ access: 'fixture', accountId: currentAccount }), async (url, options) => {
    assert.equal(url, searchUrl)
    assert.equal(options?.method, 'POST')
    assert.equal(options?.redirect, 'error')
    assert.equal(new Headers(options?.headers).get('chatgpt-account-id'), currentAccount)
    payloads.push(JSON.parse(String(options?.body)))
    return Response.json(result, { status })
  })
  const request = { sessionId: 'session-a', model: 'gpt-6.1-terra', commands: { search_query: [{ q: 'AI' }] },
    settings: { external_web_access: false as const, allowed_callers: ['direct' as const] }, max_output_tokens: 10000 }
  assert.deepEqual(await backend.search(request), result)
  await backend.search({ ...request, commands: { open: [{ ref_id: 'turn0search0' }] },
    settings: { ...request.settings, search_context_size: 'medium', user_location: { type: 'approximate', city: 'Москва' } } })
  await backend.search(request)
  currentAccount = 'second'
  await backend.search(request)
  await backend.search({ ...request, sessionId: 'session-b' })
  assert.ok(payloads[0].id)
  assert.equal(payloads[0].id, payloads[1].id)
  assert.equal(payloads[1].id, payloads[2].id)
  assert.deepEqual(payloads[2].settings, request.settings)
  assert.notEqual(payloads[0].id, payloads[3].id)
  assert.notEqual(payloads[3].id, payloads[4].id)
  assert.deepEqual(payloads[1].commands, { open: [{ ref_id: 'turn0search0' }] })
  assert.deepEqual(payloads[1].settings, { ...request.settings, search_context_size: 'medium',
    user_location: { type: 'approximate', city: 'Москва' } })
  assert.ok(payloads.every(body => !('sessionId' in body) && !('reasoning' in body)))
  for (const [code, error] of [[401, AuthError], [403, AuthError], [429, Error], [503, Error]] as const) {
    status = code
    await assert.rejects(backend.search(request), error)
  }
  status = 200
  result = { results: [] }
  await assert.rejects(backend.search(request), /invalid search response/)
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(backend.search(request, controller.signal), { name: 'AbortError' })
})
