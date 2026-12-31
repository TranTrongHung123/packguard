import { ScanPolicy, type ScanResult } from './scan-policy.ts'

export interface ScanScheduler { schedule(callback: () => void): unknown; cancel(handle: unknown): void; now(): number }
type ScanReport = (result: ScanResult, firstSeenAt: number) => void
const scheduler: ScanScheduler = {
  schedule: (callback) => setTimeout(callback, 50),
  cancel: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  now: () => performance.now(),
}

/** One decode per tick, schedules only after decoding; never acquires/stops camera tracks. */
export class ScannerLoop {
  private running = false
  private handle: unknown
  private read: () => string | null | undefined
  private policy: ScanPolicy
  private report: ScanReport
  private firstSeenAt = 0
  private onError: (error: unknown) => void
  private clock: ScanScheduler
  constructor(read: () => string | null | undefined, allowed: readonly string[], report: ScanReport, onError: (error: unknown) => void, clock = scheduler) {
    this.read = read; this.policy = new ScanPolicy(allowed); this.report = report; this.onError = onError; this.clock = clock
  }
  start() {
    if (this.running) return
    this.running = true
    this.handle = this.clock.schedule(() => this.tick())
  }
  private tick() {
    if (!this.running) return
    try {
      // Timestamp the frame before decoding it. Confirmation may arrive much later.
      const frameAt = this.clock.now()
      const code = this.read()
      // Polling faster than the camera must neither count an old frame nor erase evidence.
      // null means a fresh miss/reset; undefined means no new camera frame yet.
      if (code !== undefined) {
        const scan = this.policy.observe(code, frameAt)
        if (scan.count === 1) this.firstSeenAt = frameAt
        this.report(scan, this.firstSeenAt)
      }
    }
    catch (error) { this.stop(); this.onError(error); return }
    if (this.running) this.handle = this.clock.schedule(() => this.tick())
  }
  stop() { this.running = false; this.clock.cancel(this.handle); this.policy.reset() }
}
