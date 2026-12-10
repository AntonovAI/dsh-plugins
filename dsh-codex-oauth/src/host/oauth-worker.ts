import { parentPort, workerData } from 'node:worker_threads'
import { createModelEgress, oauthUrls } from './egress.ts'
type ProviderModule = typeof import('@earendil-works/pi-ai/providers/openai-codex')

const undici: typeof import('undici') | undefined = workerData.undiciUrl && await import(workerData.undiciUrl)
const egress = undici ? createModelEgress(fetch, undici) : undefined
const outbound = egress?.fetch ?? fetch
globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input)
  if (!oauthUrls.has(url.href) || init?.method !== 'POST') throw new Error('Unexpected Codex OAuth destination')
  return outbound(url.href, { ...init, redirect: 'error' })
}

try {
  const { openaiCodexProvider }: ProviderModule = await import(workerData.providerUrl)
  const oauth = openaiCodexProvider().auth.oauth!
  const grant = workerData.operation === 'refresh'
    ? await oauth.refresh(workerData.grant, AbortSignal.timeout(15_000))
    : await oauth.login!({
      signal: AbortSignal.timeout(10 * 60_000),
      prompt: async input => {
        if (input.type === 'select' && input.options.some(option => option.id === 'device_code')) return 'device_code'
        throw new Error('Expected device-code sign-in')
      },
      notify(event) {
        if (event.type === 'device_code' && event.verificationUri === 'https://auth.openai.com/codex/device' &&
          /^[A-Z0-9-]{5,24}$/.test(event.userCode)) parentPort!.postMessage({ code: event.userCode })
      },
    })
  parentPort!.postMessage({ grant })
} catch { parentPort!.postMessage({ failed: true }) }
finally { await egress?.close() }
