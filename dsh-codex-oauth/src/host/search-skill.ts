import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { createScope } from '@deepseek-ai/dsh-scope'
import type {} from '@deepseek-ai/dsh-skill'
import type {} from './index.ts'
import { packageName, route, searchComponent } from '../shared/contract.ts'
import { parseSearchSkill } from './image-skill-content.ts'

export function installSearchSkill(ctx: Context, readMarkdown: () => string) {
  const lifetime = new AbortController()
  const registrations = new Map<Agent, { model: string; remove: () => void }>()
  const pending = new WeakMap<Agent, { model: string; promise: Promise<void> }>()
  let markdown = readMarkdown()
  let definition = parseSearchSkill(markdown)

  function remove(agent: Agent) {
    registrations.get(agent)?.remove()
    registrations.delete(agent)
  }

  async function update(agent: Agent, selection: { provider: string; model: string } | undefined) {
    if (lifetime.signal.aborted) return
    if (selection?.provider !== route) { pending.delete(agent); remove(agent); return }
    const model = selection.model
    const previous = pending.get(agent)
    if (previous?.model === model) return previous.promise
    if (registrations.get(agent)?.model !== model) remove(agent)
    const promise = ctx.antonovCodex.supportsSearch(model, lifetime.signal).catch(() => false).then(supported => {
      if (lifetime.signal.aborted || pending.get(agent)?.promise !== promise) return
      if (!supported) { remove(agent); return }
      if (registrations.has(agent)) return
      const scope = createScope(ctx, agent)
      const unregister = scope.ctx.skills.register({ ...definition, source: 'bundled', provider: packageName })
      registrations.set(agent, { model, remove() {
        unregister()
        void scope.dispose().catch(() => ctx.logger.warn('Could not dispose the Codex web search skill scope'))
      } })
    }).catch(() => ctx.logger.warn('Could not register the Codex web search skill')).finally(() => {
      if (pending.get(agent)?.promise === promise) pending.delete(agent)
    })
    pending.set(agent, { model, promise })
    return promise
  }

  function sync() {
    for (const agent of ctx.get('agents')?.list() ?? []) void update(agent, agent.model.current())
  }

  ctx.on('agent/created', ({ agent }) => { void update(agent, agent.model.current()); return undefined })
  ctx.on('session/event', (session, event) => {
    if (event.type !== 'model/selection' && event.type !== 'step/end' && event.type !== 'turn/end') return
    const agent = ctx.get('agents')?.get(session.id)
    if (agent) void update(agent, event.type === 'model/selection' ? event.data : agent.model.current())
  })
  ctx.on('agent/pre-step', async ({ agent, modelSelection }, next) => {
    await update(agent, modelSelection)
    return next()
  })
  ctx.on('agent/disposed', ({ agent }) => { pending.delete(agent); remove(agent) })
  ctx.on('settings/document-updated', ns => {
    if (ns !== searchComponent) return
    const next = readMarkdown()
    if (next !== markdown) {
      definition = parseSearchSkill(next)
      markdown = next
      for (const agent of registrations.keys()) remove(agent)
    }
    sync()
  })
  ctx.effect(() => () => {
    lifetime.abort()
    for (const agent of registrations.keys()) remove(agent)
  })
  sync()
}
