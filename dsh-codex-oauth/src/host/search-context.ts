import type { Message } from '@deepseek-ai/dsh-llm'

export interface SearchMessage {
  type: 'message'
  role: 'user' | 'assistant'
  content: { type: 'input_text' | 'output_text'; text: string }[]
}

// The pinned Codex client estimates four UTF-8 bytes per token.
const assistantBudget = 4000

export function recentSearchInput(messages: readonly Message[]): SearchMessage[] {
  const tail: SearchMessage[] = []
  let users = 0
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i]
    if (message.role === 'user' && ['user', 'retry'].includes(message.source.kind)) {
      const content = message.content.flatMap(part => part.type === 'text' && part.text
        ? [{ type: 'input_text' as const, text: part.text }] : [])
      if (!content.length) continue
      tail.push({ type: 'message', role: 'user', content })
      if (++users === 2) break
    } else if (message.role === 'assistant') {
      const content = message.content.flatMap(part => part.type === 'text' && part.text
        ? [{ type: 'output_text' as const, text: part.text }] : [])
      if (content.length) tail.push({ type: 'message', role: 'assistant', content })
    }
  }
  if (users < 2) {
    // With one user message, discard any earlier assistant-only history.
    while (tail.at(-1)?.role === 'assistant') tail.pop()
  }
  let remaining = assistantBudget
  return tail.reverse().flatMap(message => {
    if (message.role === 'user') return [message]
    const content = message.content.flatMap(part => {
      if (!remaining) return []
      const text = utf8Prefix(part.text, remaining)
      remaining -= Buffer.byteLength(text)
      return text ? [{ ...part, text }] : []
    })
    return content.length ? [{ ...message, content }] : []
  })
}

function utf8Prefix(text: string, maximum: number) {
  const bytes = Buffer.from(text)
  if (bytes.length <= maximum) return text
  let end = maximum
  while (end > 0 && (bytes[end] & 0xc0) === 0x80) end--
  return bytes.toString('utf8', 0, end)
}
