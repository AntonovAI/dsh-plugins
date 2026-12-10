import type { Context } from '@deepseek-ai/cordis'
import type {} from './index.ts'
import { quotaComponent, quotaPath } from '../shared/contract.ts'

export const name = quotaComponent
export const inject = ['antonovCodex', 'connection', 'webServer']

export function apply(ctx: Context) {
  const lifecycle = new AbortController()
  const provider = ctx.antonovCodex
  ctx.effect(() => {
    const unregister = ctx.webServer.register({ kind: 'exact', path: quotaPath, async handler(req, res) {
      const admission = ctx.connection.admit(req)
      if ('rejection' in admission) { res.writeHead(admission.rejection).end(); return }
      if (admission.peer.principal.kind !== 'owner') { res.writeHead(403).end(); return }
      if (req.method !== 'GET') { res.writeHead(405, { allow: 'GET' }).end(); return }
      try {
        const result = await provider.readQuota(lifecycle.signal)
        res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(result))
      } catch { res.writeHead(503).end() }
    } })
    return () => {
      unregister()
      lifecycle.abort()
      provider.clearQuota()
    }
  })
}
