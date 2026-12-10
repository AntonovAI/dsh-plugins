import { parseDomainLines, type SearchSettings } from '../shared/search-settings.ts'
import type { SearchResult } from './search-events.ts'

type SearchExecution = 'hosted' | 'standalone'

export interface SearchService {
  settings(sessionId: string): SearchSettings
  capture(sessionId: string): ((result: SearchResult) => void) | undefined
  execution(sessionId: string): SearchExecution
}

export function effectiveSearchExecution(settings: Pick<SearchSettings, 'allowed_domains' | 'blocked_domains'>): SearchExecution {
  // alpha/search filters its search hits, but open can read a URL outside the allowlist.
  return settings.allowed_domains.trim() || settings.blocked_domains.trim() ? 'hosted' : 'standalone'
}

export function addWebSearch(payload: Record<string, unknown>, settings: SearchSettings) {
  const allowed = parseDomainLines(settings.allowed_domains)
  const blocked = parseDomainLines(settings.blocked_domains)
  const filters = { ...(allowed.length && { allowed_domains: allowed }), ...(blocked.length && { blocked_domains: blocked }) }
  const tools = Array.isArray(payload.tools) ? payload.tools : []
  const include = Array.isArray(payload.include) ? payload.include : []
  return { ...payload,
    tools: [...tools, {
      type: 'web_search', external_web_access: settings.mode !== 'cached',
      ...(settings.mode === 'indexed' && { indexed_web_access: true }),
      ...((allowed.length || blocked.length) && { filters }),
    }],
    include: [...new Set([...include, 'web_search_call.action.sources'])],
  }
}
