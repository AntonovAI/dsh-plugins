import type { Dispatcher } from 'undici'

const gateway = 'http://model-egress:8080'
const chat = 'https://chatgpt.com/backend-api'
const auth = 'https://auth.openai.com'

export const catalogVersion = '0.171.0-alpha.13'
export const catalogUrl = `${chat}/codex/models?client_version=${catalogVersion}`
export const quotaUrl = chat + '/wham/usage'
export const responsesUrl = chat + '/codex/responses'
export const searchUrl = chat + '/codex/alpha/search'
export const imageUrl = chat + '/codex/images/generations'
export const editUrl = chat + '/codex/images/edits'

export const oauthPaths = ['/oauth/token', '/api/accounts/deviceauth/usercode', '/api/accounts/deviceauth/token']
export const oauthUrls = new Set(oauthPaths.map(path => auth + path))

const routes = new Map([
  ['GET ' + catalogUrl, '/codex/models'],
  ['GET ' + quotaUrl, '/codex/usage'],
  ['POST ' + responsesUrl, '/codex/responses'],
  ['POST ' + searchUrl, '/codex/alpha/search'],
  ['POST ' + imageUrl, '/codex/images/generations'],
  ['POST ' + editUrl, '/codex/images/edits'],
  ...oauthPaths.map(path => ['POST ' + auth + path, '/codex-auth' + path] as const),
])

type GatewayTransport = Pick<typeof import('undici'), 'Dispatcher1Wrapper'> & { Agent: new () => Dispatcher }

export function createModelEgress(request: typeof fetch, undici: GatewayTransport) {
  // Node 24's fetch uses the legacy handler contract, while the installed Agent uses Undici 8.
  const dispatcher = new undici.Dispatcher1Wrapper(new undici.Agent())
  const routedFetch: typeof fetch = async (input, options) => {
    const path = typeof input === 'string' || input instanceof URL
      ? routes.get((options?.method ?? 'GET') + ' ' + String(input))
      : undefined
    if (!path) throw new Error('Unexpected Codex gateway route')
    // An explicit dispatcher keeps the internal hop outside ambient HTTP proxy settings.
    const init = { ...options, redirect: 'error' as const, dispatcher }
    return request(gateway + path, init)
  }
  return { fetch: routedFetch, close: () => dispatcher.destroy() }
}
