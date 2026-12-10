import { createHash } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import { defineDomain, domainTable } from '@deepseek-ai/dsh-storage-domain'
import { array, number, object, string } from 'zod'
import type {} from '@deepseek-ai/dsh-agent'
import type { SearchResult } from './search-events.ts'
import type { SearchService } from './search-request.ts'

const metadata = object({
  sessionId: string(), turn: number(), step: number(), messageSeq: number(),
  calls: array(object({ id: string(), action: string(), sources: array(string()) })),
  citations: array(object({ itemId: string(), contentIndex: number(), annotationIndex: number(),
    url: string(), title: string(), start_index: number(), end_index: number() })),
})

const historySpec = defineDomain({
  name: 'codex_oauth_search', version: 1, layout: 'per-record',
  tables: { messages: domainTable(metadata) },
})

export async function installSearchHistory(ctx: Context): Promise<SearchService['capture']> {
  const domain = await ctx.storageDomain.open(historySpec)
  const messages = domain.table('messages')
  const steps = new Map<string, { turn: number; step: number; result?: SearchResult }>()
  ctx.effect(() => () => domain.close().catch(() => ctx.logger.warn('Could not close Codex web search history')))
  ctx.on('session/event', (session, event) => {
    if (event.type === 'step/start') {
      steps.set(session.id, { turn: event.data.turn, step: event.data.step })
      return
    }
    if (event.type === 'turn/end') { steps.delete(session.id); return }
    const current = steps.get(session.id)
    if (!current || (event.type !== 'step/end' && event.type !== 'assistant/attempt' && event.type !== 'assistant/message')
        || current.turn !== event.data.turn || current.step !== event.data.step) return
    if (event.type === 'step/end') { steps.delete(session.id); return }
    const result = current.result
    current.result = undefined
    if (event.type === 'assistant/attempt' || event.data.interrupted || !result) return
    const key = createHash('sha256').update(`${session.id}:${event.seq}`).digest('hex')
    void messages.put(key, { sessionId: session.id, turn: current.turn, step: current.step, messageSeq: event.seq,
      calls: result.calls, citations: result.citations }).catch(() => ctx.logger.warn('Could not save Codex web search history'))
  })

  return (sessionId: string) => {
    const step = steps.get(sessionId)
    if (!step) return undefined
    return result => { if (steps.get(sessionId) === step) step.result = result }
  }
}
