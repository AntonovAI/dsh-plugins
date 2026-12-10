import type { QuotaPace, QuotaWindow } from '../shared/contract.ts'
import { day, paceInterval, selectQuotaWindow } from '../shared/quota-window.ts'

export class QuotaPaceTracker {
  private sample?: QuotaPace & { interval: number }

  clear() { this.sample = undefined }

  read(windows: readonly QuotaWindow[], at: number | undefined): QuotaPace | undefined {
    const window = selectQuotaWindow(windows)
    // A partial response should hide the pace, not erase this interval's sample.
    if (!window || window.resetsAt === undefined || at === undefined) return
    const { resetsAt, durationSeconds, usedPercent } = window
    const elapsed = at / 1000 - (resetsAt - durationSeconds)
    if (elapsed < paceInterval || elapsed >= durationSeconds) {
      this.clear()
      return
    }
    const interval = Math.floor(elapsed / paceInterval)
    if (!this.sample || this.sample.resetsAt !== resetsAt || this.sample.durationSeconds !== durationSeconds ||
        interval > this.sample.interval) {
      this.sample = { interval, resetsAt, durationSeconds, at, daily: usedPercent / (elapsed / day) }
    }
    const { daily, at: assessedAt } = this.sample
    return { resetsAt, durationSeconds, at: assessedAt, daily }
  }
}
