export const demoShipments = ['SPX001', 'SPX002', 'SPX003']
export type ScanResult = { status: 'searching' | 'candidate' | 'accepted' | 'invalid' | 'duplicate'; code: string | null; count: number }

/** Three consecutive reads over >=300ms; a miss, different code or >800ms gap resets evidence. */
export class ScanPolicy {
  private allowed: Set<string>
  private code: string | null = null
  private count = 0
  private firstAt = 0
  private lastAt = 0
  private emitted: string | null = null
  constructor(allowed: readonly string[]) { this.allowed = new Set(allowed) }
  reset() { this.code = null; this.count = 0; this.emitted = null }
  observe(code: string | null, now: number): ScanResult {
    if (!code) {
      this.reset()
      return { status: 'searching', code: null, count: 0 }
    }
    if (!this.allowed.has(code)) {
      this.reset()
      return { status: 'invalid', code, count: 0 }
    }
    if (code !== this.code || now - this.lastAt > 800 || now < this.lastAt) {
      this.code = code; this.count = 0; this.firstAt = now; this.emitted = null
    }
    // Repeated processing of the same timestamp is not independent evidence.
    if (!this.count || now > this.lastAt) this.count++
    this.lastAt = now
    if (this.count < 3 || now - this.firstAt < 300) return { status: 'candidate', code, count: this.count }
    if (this.emitted === code) return { status: 'duplicate', code, count: this.count }
    this.emitted = code
    return { status: 'accepted', code, count: this.count }
  }
}
