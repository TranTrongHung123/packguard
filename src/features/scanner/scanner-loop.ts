import { ScanPolicy, type ScanResult } from './scan-policy.ts'

export interface ScanScheduler { schedule(callback: () => void): unknown; cancel(handle: unknown): void; now(): number }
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
  private report: (result: ScanResult) => void
  private onError: (error: unknown) => void
  private clock: ScanScheduler
  constructor(read: () => string | null | undefined, allowed: readonly string[], report: (result: ScanResult) => void, onError: (error: unknown) => void, clock = scheduler) {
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
      const code = this.read()
      // Polling faster than the camera must neither count an old frame nor erase evidence.
      // null means a fresh miss/reset; undefined means no new camera frame yet.
      if (code !== undefined) this.report(this.policy.observe(code, this.clock.now()))
    }
    catch (error) { this.stop(); this.onError(error); return }
    if (this.running) this.handle = this.clock.schedule(() => this.tick())
  }
  stop() { this.running = false; this.clock.cancel(this.handle); this.policy.reset() }
}
