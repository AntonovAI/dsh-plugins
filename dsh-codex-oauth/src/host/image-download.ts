import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import type { SessionQueryEngine } from '@deepseek-ai/dsh-session-query'
import { imageFilePath } from '../shared/contract.ts'
import { findGeneratedGif, imageIdPattern } from './image-source.ts'

export function createImageDownloadHandler(ctx: Context) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader('cache-control', 'private, no-store')
    const admission = ctx.connection.admit(req)
    if ('rejection' in admission) { res.writeHead(admission.rejection).end(); return }
    if (admission.peer.principal.kind !== 'owner') { res.writeHead(403).end(); return }
    if (req.method !== 'GET') { res.writeHead(405, { allow: 'GET' }).end(); return }

    const params = new URL(req.url ?? imageFilePath, 'http://local').searchParams
    const id = params.get('id') ?? ''
    const session = params.get('session') ?? ''
    if (!imageIdPattern.test(id) || !/^[a-zA-Z0-9][\w.-]{0,127}$(?![\s\S])/.test(session)) {
      res.writeHead(400).end()
      return
    }
    const history = ctx.get('sessionQuery')
    const attachments = ctx.get('attachments')
    if (!history || !attachments) { res.writeHead(503).end(); return }
    const sessionId = session as Parameters<SessionQueryEngine['observeSession']>[0]
    const controller = new AbortController()
    const onClose = () => controller.abort()
    res.once('close', onClose)
    try {
      using observation = await history.observeSession(sessionId, { signal: controller.signal, projectionMode: 'none' })
      const ref = findGeneratedGif(observation.events, id)
      if (!ref || ref.bytes < 1 || ref.bytes > attachments.imageLimits.maxImageBytes) {
        res.writeHead(404).end()
        return
      }
      // The attachment store verifies the digest after the last chunk. Buffer within the
      // image limit so a corrupt object cannot be served before that check.
      const data = Buffer.alloc(ref.bytes)
      let offset = 0
      for await (const chunk of attachments.readFileStream(ref, controller.signal)) {
        if (offset + chunk.byteLength > data.length) throw new Error('Invalid GIF size')
        data.set(chunk, offset)
        offset += chunk.byteLength
      }
      controller.signal.throwIfAborted()
      if (offset !== data.length) throw new Error('Incomplete GIF')
      res.writeHead(200, {
        'content-type': 'image/gif',
        'content-length': String(data.length),
        'content-disposition': 'attachment; filename="codex-image.gif"',
        'x-content-type-options': 'nosniff',
      }).end(data)
    } catch {
      if (!controller.signal.aborted) res.writeHead(404).end()
    } finally {
      res.off('close', onClose)
    }
  }
}
