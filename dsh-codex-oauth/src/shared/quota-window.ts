import type { QuotaWindow } from './contract.ts'

export const day = 86_400
export const paceInterval = 6 * 3_600

export function selectQuotaWindow(windows: readonly QuotaWindow[]) {
  return windows.filter(window => window.bucket === 'codex')
    .reduce<QuotaWindow | undefined>((longest, window) => {
      if (window.durationSeconds === 7 * day) return window
      if (!longest || (longest.durationSeconds !== 7 * day && window.durationSeconds > longest.durationSeconds)) return window
      return longest
    }, undefined)
}
