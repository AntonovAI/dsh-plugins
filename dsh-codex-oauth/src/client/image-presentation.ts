import { fromMarkdown } from 'mdast-util-from-markdown'
import { isWorkspaceImagePath, savedImagePath } from '../shared/contract.ts'

export function imageCallPhase(call: { active: boolean; result?: { isError: boolean } }, turnOpen: boolean) {
  if (call.result) return call.result.isError ? 'hidden' : 'result'
  return call.active && turnOpen ? 'pending' : 'hidden'
}

type MarkdownNode = {
  type: string
  children?: readonly MarkdownNode[]
  url?: string
  identifier?: string
}

export function markdownImageUrls(text: string): string[] {
  const images: string[] = []
  const references: string[] = []
  const definitions = new Map<string, string>()
  const walk = (node: MarkdownNode) => {
    if (node.type === 'image' && node.url !== undefined) images.push(node.url)
    if (node.type === 'imageReference' && node.identifier !== undefined) references.push(node.identifier)
    if (node.type === 'definition' && node.url !== undefined && node.identifier !== undefined && !definitions.has(node.identifier)) {
      definitions.set(node.identifier, node.url)
    }
    node.children?.forEach(walk)
  }
  walk(fromMarkdown(text))
  for (const reference of references) {
    const url = definitions.get(reference)
    if (url !== undefined) images.push(url)
  }
  return images
}

export function workspaceImagePreview(urls: readonly string[], cwd: string | undefined, relativePath: string | undefined) {
  if (!cwd || !relativePath || !isWorkspaceImagePath(relativePath)) return undefined
  const absolutePath = cwd.replace(/[/\\]+$/, '') + '/' + relativePath
  const match = urls.some(url => {
    let path: string
    try { path = decodeURIComponent(url.split(/[?#]/u)[0] ?? '').replaceAll('\\', '/') }
    catch { return false }
    return path === relativePath || path === './' + relativePath || path === absolutePath.replaceAll('\\', '/')
  })
  return match ? absolutePath : undefined
}

export function workspaceImagesIn<T extends { type: string; text?: string; attachment?: unknown }>(content: readonly T[]) {
  return content.flatMap((item, index) => {
    if (item.type !== 'image' || !item.attachment) return []
    const next = content[index + 1]
    return [{ item, path: next ? savedImagePath([next]) : undefined }]
  })
}
