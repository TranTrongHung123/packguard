import type { RecorderOutput, RecorderPort } from './types.ts'

export const mimeCandidates = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp8', 'video/webm']
export function supportedMimeTypes(api: Pick<typeof MediaRecorder, 'isTypeSupported'> | undefined): string[] {
  return api ? mimeCandidates.filter((type) => api.isTypeSupported(type)) : []
}
export interface RecorderApi extends EventTarget {
  state: RecordingState
  mimeType: string
  start(timeslice?: number): void
  stop(): void
}

/** Waits for final dataavailable AND stop. A timeout is explicitly incomplete. */
export class RecorderSession implements RecorderPort {
  private recorder: RecorderApi
  private unexpected: () => void
  private clock: () => number
  private timeoutMs: number
  private chunks: Blob[] = []
  private startPromise: Promise<{ startedAt: number; startedMono: number }> | null = null
  private resolveStart?: (result: { startedAt: number; startedMono: number }) => void
  private rejectStart?: (error: Error) => void
  private resolveStop?: (result: RecorderOutput) => void
  private stopPromise: Promise<RecorderOutput>
  private startTimer?: ReturnType<typeof setTimeout>
  private stopTimer?: ReturnType<typeof setTimeout>
  private startedAt = 0
  private startedMono = 0
  private stopRequestedMono: number | null = null
  private done = false
  private failed = false
  private listeners: [string, EventListener][] = []
  private forceRelease: () => void
  constructor(recorder: RecorderApi, unexpected: () => void, clock = () => performance.now(), timeoutMs = 10000, forceRelease = () => {}) {
    this.recorder = recorder; this.unexpected = unexpected; this.clock = clock; this.timeoutMs = timeoutMs
    this.forceRelease = forceRelease
    this.stopPromise = new Promise((resolve) => { this.resolveStop = resolve })
    this.listen('dataavailable', (event) => {
      const data = (event as BlobEvent).data
      if (data?.size) this.chunks.push(data)
    })
    this.listen('start', () => {
      if (this.stopRequestedMono !== null || this.failed) return
      if (this.recorder.state !== 'recording') {
        this.failed = true
        this.rejectStart?.(new Error('Recorder đã ngừng trước khi xác nhận bắt đầu.'))
        void this.stop()
        return
      }
      clearTimeout(this.startTimer)
      this.startedAt = Date.now(); this.startedMono = this.clock()
      this.resolveStart?.({ startedAt: this.startedAt, startedMono: this.startedMono })
    })
    this.listen('error', () => {
      this.failed = true
      this.rejectStart?.(new Error('MediaRecorder báo lỗi.'))
      this.unexpected()
      void this.stop()
    })
    this.listen('stop', () => {
      const unsolicited = this.stopRequestedMono === null
      this.rejectStart?.(new Error('Recorder đã dừng trước khi xác nhận bắt đầu.'))
      if (unsolicited) this.failed = true
      this.finish(true)
      if (unsolicited) this.unexpected()
    })
  }
  private listen(type: string, listener: EventListener) {
    this.recorder.addEventListener(type, listener); this.listeners.push([type, listener])
  }
  private finish(sawStop: boolean) {
    if (this.done) return
    this.done = true
    clearTimeout(this.startTimer); clearTimeout(this.stopTimer)
    const mimeType = this.chunks.find((chunk) => chunk.type)?.type || this.recorder.mimeType
    this.resolveStop?.({
      blob: new Blob(this.chunks, { type: mimeType }), mimeType,
      startedAt: this.startedAt || Date.now(), startedMono: this.startedMono,
      stopRequestedMono: this.stopRequestedMono ?? this.clock(), stoppedMono: this.clock(),
      complete: sawStop && !this.failed && this.startedAt > 0 && this.chunks.length > 0,
    })
    this.listeners.forEach(([type, listener]) => this.recorder.removeEventListener(type, listener))
    this.listeners = []
  }
  start() {
    if (this.startPromise) return this.startPromise
    this.startPromise = new Promise((resolve, reject) => { this.resolveStart = resolve; this.rejectStart = reject })
    this.startTimer = setTimeout(() => {
      this.failed = true; this.rejectStart?.(new Error('Không nhận được xác nhận bắt đầu ghi hình.')); void this.stop()
    }, this.timeoutMs)
    try { this.recorder.start(1000) }
    catch (error) {
      this.failed = true; clearTimeout(this.startTimer)
      this.rejectStart?.(error instanceof Error ? error : new Error('Không thể bắt đầu ghi hình.'))
      if (this.recorder.state === 'inactive') this.finish(false)
      else void this.stop()
    }
    return this.startPromise
  }
  stop() {
    if (this.done || this.stopRequestedMono !== null) return this.stopPromise
    this.stopRequestedMono = this.clock()
    clearTimeout(this.startTimer)
    this.rejectStart?.(new Error('Đã hủy bắt đầu ghi hình.'))
    // Even state=inactive can have final events queued: still wait for stop.
    this.stopTimer = setTimeout(() => { this.failed = true; this.forceRelease(); this.finish(false) }, this.timeoutMs)
    try { if (this.recorder.state !== 'inactive') this.recorder.stop() }
    catch { this.failed = true }
    return this.stopPromise
  }
}

export function createRecorder(stream: MediaStream, unexpected: () => void): RecorderPort {
  if (typeof MediaRecorder === 'undefined') throw new Error('Safari này chưa có MediaRecorder.')
  const types = supportedMimeTypes(MediaRecorder)
  if (!types.length) throw new Error('Không có định dạng video được MediaRecorder hỗ trợ.')
  // Constructor support can differ from isTypeSupported; retry before any recorder starts.
  for (const mimeType of types) {
    try { return new RecorderSession(new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 }), unexpected, undefined, undefined, () => stream.getTracks().forEach((track) => track.stop())) }
    catch { /* try the next supported container */ }
  }
  throw new Error('Không thể tạo MediaRecorder với các định dạng được báo hỗ trợ.')
}
