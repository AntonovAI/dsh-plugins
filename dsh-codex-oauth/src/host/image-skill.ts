import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { createScope } from '@deepseek-ai/dsh-scope'
import type {} from '@deepseek-ai/dsh-skill'
import type {} from '@deepseek-ai/dsh-settings'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import { route } from '../shared/contract.ts'
import { parseImageSkill } from './image-skill-content.ts'

export function installImageSkill(ctx: Context, imageTool: ToolDefinition, readMarkdown: () => string) {
  let markdown = readMarkdown()
  let definition = parseImageSkill(markdown)
  const registrations = new Map<Agent, () => void>()

  function unregister(agent: Agent) {
    registrations.get(agent)?.()
    registrations.delete(agent)
  }

  function update(agent: Agent, provider: string | undefined) {
    if (provider !== route || ctx.tools.get(imageTool.name, agent) !== imageTool) {
      unregister(agent)
      return
    }
    if (registrations.has(agent)) return
    const scope = createScope(ctx, agent)
    const remove = scope.ctx.skills.register({ ...definition, source: 'bundled', provider: 'dsh-codex-oauth' })
    registrations.set(agent, () => {
      remove()
      void scope.dispose().catch(error => ctx.logger.warn('Could not dispose the Codex image skill scope: %s', String(error)))
    })
  }

  function syncActiveAgents() {
    for (const agent of ctx.get('agents')?.list() ?? []) update(agent, agent.model.current()?.provider)
  }

  ctx.on('agent/created', ({ agent }) => {
    update(agent, agent.model.current()?.provider)
    return undefined
  })
  ctx.on('session/event', (session, event) => {
    if (event.type !== 'model/selection') return
    const agent = ctx.get('agents')?.get(session.id)
    if (agent) update(agent, event.data.provider)
  })
  ctx.on('agent/pre-step', ({ agent, modelSelection }, next) => {
    update(agent, modelSelection.provider)
    return next()
  })
  ctx.on('agent/disposed', ({ agent }) => unregister(agent))
  ctx.on('tools/change', syncActiveAgents)
  ctx.on('settings/document-updated', () => {
    const next = readMarkdown()
    if (next === markdown) return
    definition = parseImageSkill(next)
    markdown = next
    for (const agent of registrations.keys()) unregister(agent)
    syncActiveAgents()
  })
  ctx.effect(() => () => {
    for (const agent of registrations.keys()) unregister(agent)
  })
  syncActiveAgents()
}
