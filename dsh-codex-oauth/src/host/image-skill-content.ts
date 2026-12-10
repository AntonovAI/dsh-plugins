import { parse } from 'yaml'

function parseCodexSkill<Name extends string>(markdown: string, name: Name) {
  const invalid = () => new Error(`Навык ${name} должен содержать корректный YAML-заголовок, описание и текст`)
  const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n([\s\S]*)$/.exec(markdown)
  if (!match) throw invalid()
  let header: { name?: unknown; description?: unknown } | null
  try { header = parse(match[1], { maxAliasCount: 0, logLevel: 'error' }) }
  catch { throw invalid() }
  const content = match[2].trim()
  if (header?.name !== name || typeof header.description !== 'string' || !header.description.trim() || !content) {
    throw invalid()
  }
  return { name, description: header.description.trim(), content }
}

export const parseImageSkill = (markdown: string) => parseCodexSkill(markdown, 'codex-images')
export const parseSearchSkill = (markdown: string) => parseCodexSkill(markdown, 'codex-web-search')
