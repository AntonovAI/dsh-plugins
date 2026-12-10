import { createModels, type CredentialStore, type OAuthCredential } from '@earendil-works/pi-ai'
import { Worker } from 'node:worker_threads'
import { openaiCodexProvider } from '@earendil-works/pi-ai/providers/openai-codex'
import { credentialKey } from '@deepseek-ai/dsh-credentials'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-authorization'
import { AuthError } from './backend.ts'

// Preserve the existing Harness credential when the installed package is renamed.
export const accountKey = credentialKey('antonov-codex', 'chatgpt')
export const nativeProvider = 'openai-codex'
export const verificationUrl = 'https://auth.openai.com/codex/device'

function runOAuth(useModelEgress: boolean, operation: 'login' | 'refresh', signal: AbortSignal, grant?: OAuthCredential, notify?: (code: string) => void) {
  signal.throwIfAborted()
  return new Promise<OAuthCredential>((resolve, reject) => {
    const providerUrl = import.meta.resolve('@earendil-works/pi-ai/providers/openai-codex')
    // A Worker started from an installed archive has no access to the Host's plugin resolver.
    const undiciUrl = useModelEgress ? import.meta.resolve('undici') : undefined
    const worker = new Worker(new URL('./oauth.js', import.meta.url), { workerData: { operation, grant, providerUrl, undiciUrl } })
    const stop = () => finish(signal.reason)
    function finish(error?: unknown, value?: OAuthCredential) {
      signal.removeEventListener('abort', stop)
      void worker.terminate()
      if (value) resolve(value)
      else reject(error ?? new AuthError('Codex OAuth operation failed'))
    }
    signal.addEventListener('abort', stop, { once: true })
    worker.on('message', message => {
      if (message.code) notify?.(message.code)
      else finish(undefined, message.grant)
    })
    worker.once('error', () => finish())
    worker.once('exit', () => finish())
  })
}

function credential(record?: { kind: string; payload?: unknown }): (OAuthCredential & { accountId: string }) | undefined {
  if (record?.kind !== 'grant' || !record.payload || typeof record.payload !== 'object') return undefined
  const value = record.payload as Record<string, unknown>
  if (value.type !== 'oauth' || typeof value.access !== 'string' || !value.access ||
    typeof value.refresh !== 'string' || !value.refresh || typeof value.accountId !== 'string' ||
    !value.accountId || typeof value.expires !== 'number' || !Number.isFinite(value.expires)) return undefined
  return record.payload as OAuthCredential & { accountId: string }
}

export function connectAccount(ctx: Context, changed: () => void, useModelEgress = () => false) {
  const provider = openaiCodexProvider()
  const oauth = provider.auth.oauth!
  const safeProvider = { ...provider, auth: { ...provider.auth, oauth: {
    ...oauth, refresh: (grant: OAuthCredential, signal: AbortSignal) => runOAuth(useModelEgress(), 'refresh', signal, grant),
  } } }
  let membership = new AbortController()
  let signingOut = false
  const renewMembership = () => {
    membership.abort()
    membership = new AbortController()
  }
  ctx.effect(() => () => membership.abort())
  const read = async () => credential(await ctx.credentials.readRecord(accountKey))
  const store: CredentialStore = {
    read: id => id === nativeProvider ? read() : Promise.resolve(undefined),
    list: async () => await read() ? [{ providerId: nativeProvider, type: 'oauth' }] : [],
    async modify(id, update, options) {
      if (id !== nativeProvider) throw new AuthError('Codex account is unavailable')
      const result = await ctx.credentials.modifyRecord(accountKey, async record => {
        options?.signal?.throwIfAborted()
        const value = await update(credential(record))
        return value === undefined ? undefined : { kind: 'grant', payload: JSON.parse(JSON.stringify(value)) }
      })
      return credential(result)
    },
    async delete(id) {
      if (id !== nativeProvider) throw new AuthError('Codex account is unavailable')
      await ctx.credentials.deleteRecord(accountKey)
    },
  }
  const auth = { credentials: store, authContext: { env: async () => undefined, fileExists: async () => false } }
  const models = createModels(auth)
  models.setProvider(safeProvider)

  ctx.authorization.registerFlow({
    key: accountKey, label: 'ChatGPT (Antonov Codex)',
    methods: [{ id: 'device-code', label: 'Вход по коду' }],
    async run(session) {
      try {
        const grant = await runOAuth(useModelEgress(), 'login', session.signal, undefined, code => session.notify({
          message: 'Введите код в ChatGPT', url: verificationUrl, code,
        }))
        if (!credential({ kind: 'grant', payload: grant })) throw new Error('Codex returned an invalid grant')
        renewMembership()
        await session.commit({ kind: 'grant', payload: JSON.parse(JSON.stringify(grant)) })
        changed()
      } catch {
        session.signal.throwIfAborted()
        throw new AuthError('Codex device sign-in failed')
      }
    },
  })

  return {
    auth, native: safeProvider,
    scope: () => membership.signal,
    async signedIn() { return !signingOut && (await read()) !== undefined && !signingOut },
    async signOut() {
      signingOut = true
      renewMembership()
      try { await ctx.credentials.deleteRecord(accountKey) }
      finally { signingOut = false; changed() }
    },
    async bearer(signal: AbortSignal, identity = membership.signal) {
      try {
        if (signingOut) throw new Error()
        identity.throwIfAborted()
        const result = await models.getAuth(nativeProvider, { signal: AbortSignal.any([signal, identity]) })
        const grant = await read()
        signal.throwIfAborted()
        identity.throwIfAborted()
        if (!grant || result?.auth.apiKey !== grant.access) throw new Error()
        return { access: grant.access, accountId: grant.accountId, scope: identity }
      } catch {
        signal.throwIfAborted()
        throw new AuthError('Codex account requires sign-in')
      }
    },
  }
}
