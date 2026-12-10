import type { QuotaPace, QuotaWindow } from '../shared/contract.ts'
import { day, paceInterval } from '../shared/quota-window.ts'

export function quotaDisplay(window: QuotaWindow, pace: QuotaPace | undefined, nowMs: number) {
  const { resetsAt, durationSeconds, usedPercent } = window
  const secondsLeft = resetsAt === undefined ? undefined : resetsAt - nowMs / 1000
  const days = secondsLeft === undefined ? undefined : Math.max(0, Math.ceil(secondsLeft / day))
  const assessed = pace && (secondsLeft ?? 0) > 0 && pace.resetsAt === resetsAt &&
    pace.durationSeconds === durationSeconds ? pace : undefined
  const daily = assessed?.daily
  const firstAssessmentPending = durationSeconds > paceInterval && secondsLeft !== undefined &&
    secondsLeft <= durationSeconds && secondsLeft > durationSeconds - paceInterval
  const tone: 'danger' | 'warning' | 'neutral' = daily === undefined || daily < 15 ? 'neutral' : daily <= 20 ? 'warning' : 'danger'
  return { remaining: 100 - usedPercent, days, tone, assessed, firstAssessmentPending }
}
