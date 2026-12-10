import assert from 'node:assert/strict'
import test from 'node:test'
import * as undici from 'undici'
import { catalogUrl, createModelEgress, editUrl, imageUrl, oauthPaths, quotaUrl, responsesUrl, searchUrl } from '../src/host/egress.ts'

test('gateway accepts only the intended Codex method and URL and uses an explicit dispatcher', async () => {
  const seen: { url: string; method?: string; redirect?: RequestRedirect; dispatcher?: unknown }[] = []
  const request: typeof fetch = async (url, options) => {
    assert.equal(new Headers(options?.headers).get('authorization'), 'Bearer fixture')
    seen.push({ url: String(url), method: options?.method, redirect: options?.redirect,
      dispatcher: options && 'dispatcher' in options ? options.dispatcher : undefined })
    return new Response()
  }
  const gateway = createModelEgress(request, undici)
  try {
    const routes = [
      ['GET', catalogUrl, '/codex/models'],
      ['GET', quotaUrl, '/codex/usage'],
      ['POST', responsesUrl, '/codex/responses'],
      ['POST', searchUrl, '/codex/alpha/search'],
      ['POST', imageUrl, '/codex/images/generations'],
      ['POST', editUrl, '/codex/images/edits'],
      ...oauthPaths.map(path => ['POST', 'https://auth.openai.com' + path, '/codex-auth' + path]),
    ] as const
    for (const [method, url] of routes) {
      await gateway.fetch(url, { method, headers: { authorization: 'Bearer fixture' } })
    }
    for (const [method, url] of [
      ['POST', catalogUrl],
      ['GET', quotaUrl + '?ignored=1'],
      ['GET', searchUrl],
      ['POST', searchUrl + '?ignored=1'],
      ['POST', 'https://chatgpt.com.invalid/backend-api/codex/responses'],
      ['POST', 'http://model-egress:8080/codex/responses'],
      ['POST', 'https://auth.openai.com/device'],
    ]) {
      await assert.rejects(gateway.fetch(url, { method }), /Unexpected Codex gateway route/)
    }
    assert.deepEqual(seen.map(({ url, method }) => [method, url]), routes.map(([method, , path]) =>
      [method, 'http://model-egress:8080' + path]))
    assert.ok(seen.every(call => call.redirect === 'error' && call.dispatcher instanceof undici.Dispatcher1Wrapper))
  } finally { await gateway.close() }
})

test('Node fetch sends a request through the Undici 8 dispatcher', async () => {
  class FixtureAgent extends undici.MockAgent {
    constructor() {
      super()
      this.disableNetConnect()
      this.get('http://model-egress:8080').intercept({ method: 'GET', path: '/codex/models' })
        .reply(200, { models: [] })
    }

    override destroy() { return this.close() }
  }
  const egress = createModelEgress(fetch, { Agent: FixtureAgent, Dispatcher1Wrapper: undici.Dispatcher1Wrapper })
  try {
    const response = await egress.fetch(catalogUrl)
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { models: [] })
  } finally { await egress.close() }
})
