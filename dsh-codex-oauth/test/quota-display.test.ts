import assert from 'node:assert/strict'
import test from 'node:test'
import { quotaDisplay } from '../src/client/quota-display.ts'
import { QuotaPaceTracker } from '../src/host/quota-pace.ts'
import { selectQuotaWindow } from '../src/shared/quota-window.ts'

const day = 86_400
const start = 1_800_000_000
const resetsAt = start + 7 * day
const week = { bucket: 'codex', durationSeconds: 7 * day, resetsAt, usedPercent: 2 }
const hoursAfter = (hours: number) => (start + hours * 3_600) * 1000

function sample(tracker: QuotaPaceTracker, hours: number, usedPercent: number) {
  return tracker.read([{ ...week, usedPercent }], hoursAfter(hours))
}

test('98% remaining stays neutral before the first six-hour assessment', () => {
  const tracker = new QuotaPaceTracker()
  for (const hours of [0, 2, 5.99]) {
    const at = hoursAfter(hours)
    assert.deepEqual(quotaDisplay(week, sample(tracker, hours, 2), at), {
      remaining: 98, days: 7, tone: 'neutral', assessed: undefined, firstAssessmentPending: true,
    })
  }
  assert.equal(sample(tracker, 6, 2)?.daily, 8)
})

test('quota refreshes independently of the assessment, which changes at the next six-hour mark', () => {
  const tracker = new QuotaPaceTracker()
  const first = sample(tracker, 6, 2)
  for (const hours of [6.01, 11.99]) {
    const pace = sample(tracker, hours, 12)
    assert.deepEqual(pace, first)
    const display = quotaDisplay({ ...week, usedPercent: 12 }, pace, hoursAfter(hours))
    assert.equal(display.remaining, 88)
    assert.equal(display.tone, 'neutral')
  }
  const second = sample(tracker, 12, 12)
  assert.equal(second?.daily, 24)
  assert.equal(second?.at, hoursAfter(12))
  assert.equal(quotaDisplay(week, second, hoursAfter(12)).tone, 'danger')
})

test('incomplete quota replies hide the assessment without replacing it mid-interval', () => {
  const tracker = new QuotaPaceTracker()
  const first = sample(tracker, 6, 2)
  assert.equal(tracker.read([{ ...week, resetsAt: undefined }], hoursAfter(7)), undefined)
  assert.equal(tracker.read([], hoursAfter(7)), undefined)
  assert.equal(tracker.read([week], undefined), undefined)
  assert.deepEqual(sample(tracker, 8, 14), first)
  assert.equal(sample(tracker, 12, 14)?.daily, 28)
})

test('a cold start uses the actual sample time and preserves the colour thresholds', () => {
  for (const [usedPercent, tone] of [[29.8, 'neutral'], [30, 'warning'], [40, 'warning'], [40.2, 'danger']] as const) {
    const pace = sample(new QuotaPaceTracker(), 48, usedPercent)
    assert.equal(quotaDisplay(week, pace, hoursAfter(60)).tone, tone)
  }
  assert.equal(sample(new QuotaPaceTracker(), 9, 3)?.daily, 8)
})

test('quota prefers the weekly window and drops assessments when the cycle changes or is unknown', () => {
  const tracker = new QuotaPaceTracker()
  assert.equal(selectQuotaWindow([{ ...week, durationSeconds: 18_000 }, week]), week)
  const pace = sample(tracker, 6, 10)
  const next = { ...week, resetsAt: resetsAt + 7 * day }
  assert.equal(tracker.read([next], hoursAfter(170)), undefined)
  assert.equal(tracker.read([next], hoursAfter(174))?.daily, 8)
  assert.equal(quotaDisplay(next, pace, hoursAfter(170)).tone, 'neutral')
  assert.equal(quotaDisplay(week, pace, resetsAt * 1000).tone, 'neutral')
  assert.equal(tracker.read([{ ...week, resetsAt: undefined }], hoursAfter(6)), undefined)
  assert.equal(tracker.read([{ ...week, durationSeconds: 18_000 }], (resetsAt - 60) * 1000), undefined)
  sample(tracker, 48, 40)
  tracker.clear()
  assert.equal(sample(tracker, 49, 0)?.daily, 0)
})
