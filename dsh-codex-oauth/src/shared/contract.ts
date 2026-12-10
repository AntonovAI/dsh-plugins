export const packageName = 'dsh-codex-oauth'
// Harness stores this adapter ID with session model selections.
export const route = 'antonov-codex'
export const toolName = 'codex-generate-image'
export const imageToolNames: readonly string[] = [toolName, 'codex_generate_image', 'antonov_codex_generate_image']
export const imageExtensions = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' } as const
export function isPreviewMediaType(value: string): value is keyof typeof imageExtensions {
  return Object.hasOwn(imageExtensions, value)
}
export const imageWarningPrefix = 'Codex image warning: '
export const savedImagePrefix = 'Saved in workspace: '
const legacySavedImagePrefix = 'Saved in workspace root: '
export function isWorkspaceImagePath(value: string): boolean {
  return /^(?:generated-images\/\d{4}-\d{2}-\d{2}\/)?codex-image-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(?:png|gif)$/.test(value)
}
export function savedImagePath(blocks: readonly { type: string; text?: string }[]) {
  for (const block of blocks) {
    if (block.type !== 'text' || !block.text) continue
    const prefix = [savedImagePrefix, legacySavedImagePrefix].find(candidate => block.text!.startsWith(candidate))
    if (!prefix) continue
    const path = block.text.slice(prefix.length)
    if (isWorkspaceImagePath(path)) return path
  }
}
export const apiPath = `/plugins/${packageName}/account`
export const modelsPath = `/plugins/${packageName}/models`
export const imageFilePath = `/plugins/${packageName}/image-file`
export const quotaPath = `/plugins/${packageName}/quota`
export const fastPath = `/plugins/${packageName}/fast`
export const providerComponent = 'codex-oauth-provider'
export const quotaComponent = 'codex-oauth-quota'
export const searchComponent = 'codex-oauth-search'
export interface ModelPreference { label?: string; hidden?: boolean }
export type ModelPreferences = Record<string, ModelPreference>
export interface CatalogEntry { id: string; name: string }
export interface FastStatus { available: boolean; enabled: boolean }
export interface QuotaWindow { bucket: string; usedPercent: number; durationSeconds: number; resetsAt?: number }
export interface QuotaPace { resetsAt: number; durationSeconds: number; at: number; daily: number }
export interface QuotaSnapshot { windows: QuotaWindow[]; at?: number; pace?: QuotaPace }
export type Phase = 'idle' | 'running' | 'failed' | 'signing-out'
export interface Status {
  signedIn: boolean
  phase: Phase
  code?: string
  verificationUrl?: string
  catalog?: { count: number; at: number }
  quotas?: { windows: number; at: number }
}
export const searchToolName = 'codex_web_search'
