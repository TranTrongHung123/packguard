import { leadMs } from './order-video.ts'

const recentMs = 2000
const focusGapMs = 4000
const panWindowMs = 3000

// Timing evidence only. A label outside the scan region cannot authorize a
// shipment, start or stop a recording, or prompt the operator.
export class OrderBoundary {
  private current: string
  private firstSampleAt?: number
  private previousAt?: number
  private movements: number[] = []
  private run?: { code: string; first: number; last: number; panStart?: number; count: number }

  constructor(current: string) { this.current = current }

  observe(at: number, labels: string[], moved: boolean) {
    const previous = this.previousAt
    if (previous !== undefined && at <= previous) return
    this.firstSampleAt ??= at
    this.previousAt = at
    // A well-established label may briefly blur while the operator aligns
    // it. Only join across that gap if the same code is read again.
    if (this.run && at - this.run.last > (this.run.count >= 3 ? focusGapMs : recentMs)) this.run = undefined
    if (labels.includes(this.current) || labels.length > 1) {
      // The original parcel is still present, or the view is ambiguous.
      this.run = undefined
      this.movements = []
      return
    }
    this.movements = this.movements.filter((t) => at - t <= panWindowMs)
    if (moved && previous !== undefined && at - previous < 750) this.movements.push(previous)
    if (!labels.length) return
    const code = labels[0]
    if (this.run?.code === code) {
      this.run.last = at
      this.run.count++
    } else {
      this.run = {
        code, first: at, last: at, count: 1,
        panStart: this.movements.length >= 2 ? this.movements[0] : undefined,
      }
    }
  }

  // Called only after the normal scan policy accepts a code or proposes one
  // for confirmation. Ignore isolated, stale and unrelated sightings.
  switchTime(code: string, scanAt: number) {
    const run = this.run
    if (!run || run.code !== code || run.count < 2 || scanAt - run.last > recentMs || run.first >= scanAt)
      return scanAt
    // A neighbouring label present since the start must not erase an order.
    if (run.first === this.firstSampleAt) return scanAt
    // If the operator panned away and spent time aligning the next label,
    // keep the last frame before the pan. orderTiming already removes leadMs.
    if (run.panStart !== undefined && scanAt - run.first >= 1000)
      return Math.min(run.first, run.panStart + leadMs)
    return run.first
  }
}
