import type { Context } from '@deepseek-ai/cordis'
import { defineTool, validateArgs, type InferArgs, type InferValue, type ToolActivationContext } from '@deepseek-ai/dsh-tools'
import type {} from './index.ts'
import { recentSearchInput, type SearchMessage } from './search-context.ts'
import { parseSearchCountry, type SearchSettings } from '../shared/search-settings.ts'
import { searchToolName } from '../shared/contract.ts'

export { searchToolName }

const parameters = {
  search_query: { type: 'array', description: 'До трёх параллельных запросов с short, до четырёх с medium или long. Остальные отправляй отдельно.',
    items: { type: 'object', additionalProperties: false, properties: {
      q: { type: 'string', required: true, description: 'Текст точного поискового запроса.' },
      recency: { type: 'integer', description: 'Необязательное окно свежести в днях.' },
      domains: { type: 'array', items: { type: 'string' }, description: 'Доменный фильтр для этого запроса.' },
    } } },
  open: { type: 'array', description: 'Открыть страницы или перейти к строке.',
    items: { type: 'object', additionalProperties: false, properties: {
      ref_id: { type: 'string', required: true, description: 'Идентификатор из выдачи или URL.' },
      lineno: { type: 'integer', description: 'Номер строки.' },
    } } },
  find: { type: 'array', description: 'Найти фрагмент текста на странице.',
    items: { type: 'object', additionalProperties: false, properties: {
      ref_id: { type: 'string', required: true, description: 'Идентификатор из выдачи или URL.' },
      pattern: { type: 'string', required: true, description: 'Текст для поиска на странице.' },
    } } },
  click: { type: 'array', description: 'Перейти по нумерованной ссылке из открытой страницы.',
    items: { type: 'object', additionalProperties: false, properties: {
      ref_id: { type: 'string', required: true, description: 'Идентификатор страницы из выдачи.' },
      id: { type: 'integer', required: true, description: 'Номер ссылки на странице.' },
    } } },
  user_location: { type: 'object', additionalProperties: false, description: 'География для конкретного поиска.',
    properties: {
      country: { type: 'string', description: 'Двухбуквенный код страны, например RU.' },
      city: { type: 'string', description: 'Город, например Москва.' },
    } },
  search_context_size: { type: 'string', enum: ['low', 'medium', 'high'],
    description: 'Необязательный объём поискового контекста. Полезен для сложного поиска.' },
  response_length: { type: 'string', enum: ['short', 'medium', 'long'], description: 'Объём выдачи. По умолчанию short. Для четырёх запросов укажи medium или long.' },
} as const

const outputSchema = { type: 'object', additionalProperties: false, properties: {
  output: { type: 'string', required: true }, results: { type: 'array' },
} } as const

type SearchToolArgs = InferArgs<typeof parameters>
type QuerySettings = Pick<SearchToolArgs, 'user_location' | 'search_context_size'>
type SearchCommands = Omit<SearchToolArgs, keyof QuerySettings>
export type StandaloneSearchResult = InferValue<typeof outputSchema>
export interface SearchRequest {
  sessionId: string
  model: string
  commands: SearchCommands
  settings: ReturnType<typeof standaloneSettings>
  input?: SearchMessage[]
  max_output_tokens: number
}

export interface StandaloneSearchStep {
  model: string
  settings: SearchSettings
  signal: AbortSignal
}

export function standaloneSettings(mode: SearchSettings['mode'], { user_location, search_context_size }: QuerySettings) {
  const country = user_location?.country && parseSearchCountry(user_location.country)
  const city = user_location?.city?.trim()
  return {
    external_web_access: mode === 'indexed' ? 'indexed' as const : mode === 'live',
    allowed_callers: ['direct' as const],
    ...((country || city) && { user_location: { type: 'approximate', ...(country && { country }), ...(city && { city }) } }),
    ...(search_context_size && { search_context_size }),
  }
}

export function validateSearchCommands(args: unknown): asserts args is SearchToolArgs {
  if (validateArgs(parameters, args).length || !args || typeof args !== 'object' ||
      Object.keys(args).some(key => !Object.hasOwn(parameters, key))) throw new Error('Недопустимый аргумент поиска.')
  const { search_query = [], open = [], find = [], click = [], response_length, user_location } = args as SearchToolArgs
  if (![search_query, open, find, click].some(commands => commands.length)) throw new Error('Добавьте команду поиска.')
  if (user_location) {
    const country = parseSearchCountry(user_location.country ?? '')
    const city = user_location.city?.trim() ?? ''
    if ((!country && !city) || city.length > 100) throw new Error('Укажите страну или город до 100 символов.')
  }
  if (search_query.length > 4) throw new Error('Один вызов принимает до четырёх запросов.')
  if (search_query.length === 4 && (!response_length || response_length === 'short')) {
    throw new Error('Для четырёх запросов выберите response_length medium или long.')
  }
  for (const { ref_id } of [...open, ...find, ...click]) {
    if (!ref_id.trim() || (/^[a-z][a-z\d+.-]*:/iu.test(ref_id) && !/^https?:\/\//iu.test(ref_id))) {
      throw new Error('Нужен идентификатор выдачи или URL с HTTP(S).')
    }
  }
  const numbers = [...search_query.map(query => query.recency), ...open.map(op => op.lineno), ...click.map(op => op.id)]
  if (numbers.some(n => n !== undefined && (!Number.isSafeInteger(n) || n < 0))) throw new Error('Недопустимое число в аргументе поиска.')
  if (search_query.some(query => !query.q.trim()) || find.some(op => !op.pattern.trim())) {
    throw new Error('Укажите непустой поисковый запрос или фрагмент.')
  }
}

export function installSearchTool(ctx: Context, stepFor: (sessionId: string) => StandaloneSearchStep | undefined,
  captureStep: (activation: ToolActivationContext) => StandaloneSearchStep | undefined) {
  ctx.tools.register(defineTool({
    name: searchToolName,
    description: 'Веб-поиск и чтение веб-страниц. Используй для актуальной информации, явных просьб поискать '
      + 'и проверки источников. Загрузи навык codex-web-search, если он доступен и ещё не загружен. '
      + 'Объединяй независимые запросы в пакет. Используй open для чтения страницы, find для нужного фрагмента '
      + 'и click для нумерованной ссылки. Передавай ref_id из выдачи в последующих вызовах. '
      + 'Указывай user_location или search_context_size, когда они помогают конкретному поиску. '
      + 'Ставь в ответ прямые Markdown-ссылки на проверенные источники.',
    parameters,
    output: {
      schema: outputSchema,
      render: (_args, result) => [{ type: 'text', text: result.output }],
      presentationMeta: (_args, result) => ({ results: result.results ?? [] }),
    },
    timeoutMs: 120_000,
    async execute(args, exec) {
      validateSearchCommands(args)
      const session = exec.agent?.session
      const step = session && stepFor(session.id)
      if (!session || !step) {
        throw new Error('Веб-поиск доступен в чате с поддерживаемой моделью Codex OAuth.')
      }
      const signal = AbortSignal.any([exec.signal, step.signal])
      signal.throwIfAborted()
      const input = recentSearchInput(session.deriveMessages())
      const { user_location, search_context_size, ...commands } = args
      return ctx.antonovCodex.runWebSearch({ sessionId: session.id, model: step.model, commands,
        ...(input.length && { input }), settings: standaloneSettings(step.settings.mode, { user_location, search_context_size }),
        max_output_tokens: 10_000 }, signal)
    },
  }), { when: activation => !!captureStep(activation) })
}
