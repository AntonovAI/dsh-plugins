import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type {} from '@deepseek-ai/dsh-agent'
import type { ToolActivationContext } from '@deepseek-ai/dsh-tools'
import type {} from '@deepseek-ai/dsh-settings'
import { readFileSync } from 'node:fs'
import type {} from './index.ts'
import { route, searchComponent } from '../shared/contract.ts'
import { parseDomainLines, type SearchSettings } from '../shared/search-settings.ts'
import { parseSearchSkill } from './image-skill-content.ts'
import { installSearchHistory } from './search-history.ts'
import { installSearchSkill } from './search-skill.ts'
import { installSearchTool, type StandaloneSearchStep } from './search-tool.ts'
import { canUseSearch } from './backend.ts'
import { effectiveSearchExecution } from './search-request.ts'

export const name = searchComponent
export const inject = ['antonovCodex', 'storageDomain']

declare const __CODEX_SEARCH_SKILL__: string
const bundledSkill = typeof __CODEX_SEARCH_SKILL__ === 'string' ? __CODEX_SEARCH_SKILL__
  : readFileSync(new URL('../../skills/codex-web-search/SKILL.md', import.meta.url), 'utf8')

function validatedText(max: number, initial: string, transform: (value: string) => string) {
  const schema = z.string().max(max)
  const projected = schema.default(initial).volatile()
  const field = z.transform(schema, transform, true).default(initial).volatile()
  // Cordis projects each volatile field to a browser form. Validation stays on the Host.
  field.toJSON = () => projected.toJSON()
  return field
}

const domains = () => validatedText(26_000, '', value => parseDomainLines(value).join('\n'))

export const Config = z.object({
  mode: z.union(['cached', 'indexed', 'live'] as const).default('cached').volatile(),
  allowed_domains: domains(),
  blocked_domains: domains(),
  skillMarkdown: validatedText(65_536, bundledSkill, markdown => { parseSearchSkill(markdown); return markdown }),
})

export async function apply(ctx: Context, config = Config()) {
  ctx.inject(['settings'], scope => { scope.effect(() => scope.settings.configure({ auto: false }, ctx.fiber)) })
  const capture = await installSearchHistory(ctx)
  const settings = (): SearchSettings => ({ mode: config.mode.get(), allowed_domains: config.allowed_domains.get(),
    blocked_domains: config.blocked_domains.get() })
  const lifetime = new AbortController()
  const steps = new Map<string, { execution: ReturnType<typeof effectiveSearchExecution>; search: StandaloneSearchStep }>()
  const executionFor = (session: string) => steps.get(session)?.execution ?? effectiveSearchExecution(settings())
  const captureStep = ({ agent, modelSelection, signal }: ToolActivationContext) => {
    if (modelSelection.provider !== route || !canUseSearch({ id: modelSelection.model })) return
    const searchSettings = settings()
    const step = { execution: effectiveSearchExecution(searchSettings), search: {
      model: modelSelection.model, settings: searchSettings,
      signal: AbortSignal.any([lifetime.signal, signal, ctx.antonovCodex.searchAccountSignal()]),
    } }
    // Tool admission precedes agent/pre-step in Harness rc.5.
    steps.set(agent.session.id, step)
    return step.execution === 'standalone' ? step.search : undefined
  }
  ctx.on('session/event', (session, event) => {
    if (event.type === 'step/end' || event.type === 'turn/end') steps.delete(session.id)
  })
  ctx.on('agent/disposed', ({ agent }) => { steps.delete(agent.session.id) })
  ctx.effect(() => () => { lifetime.abort(); steps.clear() })
  ctx.effect(() => ctx.antonovCodex.registerSearch({ capture,
    settings: session => steps.get(session)?.search.settings ?? settings(),
    execution: executionFor,
  }))
  ctx.inject(['skills'], scope => installSearchSkill(scope, () => config.skillMarkdown.get()))
  ctx.inject(['tools'], scope => installSearchTool(scope, session => {
    const step = steps.get(session)
    return step?.execution === 'standalone' ? step.search : undefined
  }, captureStep))
}
