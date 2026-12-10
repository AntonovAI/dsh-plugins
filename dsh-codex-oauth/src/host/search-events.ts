import { fromMarkdown } from 'mdast-util-from-markdown'

type RecordValue = Record<string, unknown>
const object = (value: unknown): value is RecordValue => value !== null && typeof value === 'object' && !Array.isArray(value)
const index = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const itemId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 128

export interface SearchCitation {
  itemId: string
  contentIndex: number
  annotationIndex: number
  url: string
  title: string
  start_index: number
  end_index: number
}

export interface SearchCall { id: string; action: string; sources: string[] }
export interface SearchResult { completed: boolean; calls: SearchCall[]; citations: SearchCitation[] }

function safeUrl(value: unknown) {
  if (typeof value !== 'string' || value.length > 4096) return undefined
  const url = URL.parse(value)
  if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password) return undefined
  // CommonMark angle destinations and HTML both treat these characters specially.
  return url.href.replace(/[<>]/g, character => character === '<' ? '%3C' : '%3E')
}

function link(label: string, url: string) {
  const safeLabel = label.replace(/\s+/gu, ' ').trim().replace(/[\\[\]`*_<>]/gu, '\\$&').replace(/&/g, '&amp;')
  return `[${safeLabel || new URL(url).hostname}](<${url.replace(/&/g, '&amp;')}>)`
}

interface MessagePart { text: string; contentIndex: number; offset: number; length: number }

interface MarkdownNode {
  type: string
  url?: string
  position?: { start: { offset?: number }; end: { offset?: number } }
  children?: MarkdownNode[]
}

function readMarkdown(text: string) {
  const links = new Set<string>()
  const plain: { start: number; end: number }[] = []
  function visit(node: MarkdownNode) {
    if (node.type === 'link') {
      const url = safeUrl(node.url)
      if (url) links.add(url)
      return
    }
    if (node.type === 'linkReference' || node.type === 'image' || node.type === 'imageReference') return
    const start = node.position?.start.offset
    const end = node.position?.end.offset
    if (node.type === 'text' && start !== undefined && end !== undefined) plain.push({ start, end })
    node.children?.forEach(visit)
  }
  visit(fromMarkdown(text))
  return { links, plain }
}

export function collectSearchEvents() {
  const progress = new Set<string>()
  const calls = new Map<string, SearchCall>()
  const citations = new Map<string, SearchCitation>()
  const messages: { id: string; parts: MessagePart[] }[] = []
  let completed = false

  function annotate(id: string, part: number, ordinal: number, value: unknown) {
    if (!object(value) || value.type !== 'url_citation' || !index(value.start_index) || !index(value.end_index)) return
    const url = safeUrl(value.url)
    if (!url) return
    const key = JSON.stringify([id, part, ordinal])
    if (citations.size >= 200 && !citations.has(key)) return
    citations.set(key, { itemId: id, contentIndex: part, annotationIndex: ordinal, url,
      title: typeof value.title === 'string' ? value.title.slice(0, 512) : '',
      start_index: value.start_index, end_index: value.end_index })
  }

  function finishItem(item: RecordValue) {
    const id = item.id
    if (!itemId(id)) return
    if (item.type === 'web_search_call' && (item.status === 'completed' || progress.has(id))) {
      if (calls.size >= 100 || calls.has(id)) return
      const action = object(item.action) ? item.action : undefined
      const remaining = Math.max(0, 300 - [...calls.values()].reduce((count, call) => count + call.sources.length, 0))
      const sources = Array.isArray(action?.sources) ? action.sources.slice(0, Math.min(remaining, 100)).flatMap(value => {
        const url = safeUrl(object(value) ? value.url : undefined)
        return url ? [url] : []
      }) : []
      calls.set(id, { id, action: typeof action?.type === 'string' ? action.type.slice(0, 64) : '', sources: [...new Set(sources)] })
    }
    if (item.type !== 'message' || messages.length >= 100) return
    const parts: MessagePart[] = []
    let offset = 0
    if (Array.isArray(item.content)) item.content.forEach((value, contentIndex) => {
      if (!object(value)) return
      const text = value.type === 'output_text' ? value.text : value.refusal
      if (typeof text !== 'string') return
      const length = Array.from(text).length
      parts.push({ text, contentIndex, offset, length })
      offset += length
      if (value.type === 'output_text' && Array.isArray(value.annotations)) {
        value.annotations.slice(0, 200).forEach((annotation, ordinal) => annotate(id, contentIndex, ordinal, annotation))
      }
    })
    // pi-ai emits one text_end per done message, in this same order.
    messages.push({ id, parts })
  }

  return {
    accept(event: unknown) {
      if (!object(event)) return
      if (event.type === 'response.web_search_call.completed' && itemId(event.item_id) && progress.size < 100) {
        progress.add(event.item_id)
      } else if (event.type === 'response.output_item.done' && object(event.item)) {
        finishItem(event.item)
      } else if (event.type === 'response.output_text.annotation.added' && itemId(event.item_id)
        && index(event.content_index) && index(event.annotation_index)) {
        annotate(event.item_id, event.content_index, event.annotation_index, event.annotation)
      } else if (event.type === 'response.completed') {
        completed = true
      }
    },
    result(): SearchResult { return { completed, calls: [...calls.values()], citations: [...citations.values()] } },
    renderText(ordinal: number, text: string): string {
      const message = messages[ordinal]
      if (!message || message.parts.map(part => part.text).join('') !== text) return text
      const characters = Array.from(text)
      const ranges = [...citations.values()].filter(citation => citation.itemId === message.id).flatMap(citation => {
        const part = message.parts.find(candidate => candidate.contentIndex === citation.contentIndex)
        return part ? [{ citation, part, start: part.offset + citation.start_index, end: part.offset + citation.end_index }] : []
      }).sort((a, b) => b.start - a.start)
      if (!ranges.length) return text
      const { links, plain } = readMarkdown(text)
      const offsets = [0]
      for (const character of characters) offsets.push(offsets.at(-1)! + character.length)
      const targets = new Map<string, string>()
      let edited = false
      let from = characters.length
      for (const { citation, part, start, end } of ranges) {
        const { url, title } = citation
        if (links.has(url)) continue
        targets.set(url, link(title, url))
        if (end > from || start >= end || citation.end_index > part.length) continue
        const label = characters.slice(start, end).join('')
        if (!plain.some(range => range.start <= offsets[start] && range.end >= offsets[end])
            || /[!\\]/u.test(text.charAt(offsets[start] - 1)) || !label.trim() || /[\\\n`*_\[\]<>]/u.test(label)) continue
        characters.splice(start, end - start, link(label, url))
        edited = true
        from = start
      }
      const rendered = characters.join('')
      const inline = edited ? readMarkdown(rendered).links : links
      const missing = [...targets].filter(([url]) => !inline.has(url))
      if (!missing.length) return rendered
      const footer = missing.map(([, value]) => value).join(' · ')
      const appended = `${rendered}\n\n${footer}`
      const visible = readMarkdown(appended).links
      // An unclosed fence or HTML comment can absorb a footer.
      return missing.every(([url]) => visible.has(url)) ? appended : `${footer}\n\n${rendered}`
    },
  }
}
