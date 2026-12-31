import { isShipmentCode, type ShipmentCheck } from '../employee/shipment-code.ts'
import { orderTiming } from './order-video.ts'
import type {
  RecorderFactory,
  RecorderPort,
  RecordingState,
  SavedVideo,
  VideoStore,
  RecordingIdentity,
} from './types.ts'

export const initialRecordingState: RecordingState = {
  status: 'loading',
  code: null,
  startedAt: null,
  message: 'Đang tải video trên máy…',
  videos: [],
  recovery: [],
  gaps: [],
}
type Current = { id: string; code: string; recorder: RecorderPort; lastFrameAt?: number }

export class RecordingSessionManager {
  private state: RecordingState = { ...initialRecordingState }
  private store: VideoStore
  private factory: RecorderFactory
  private signal: (kind: 'start' | 'switch' | 'warning') => void
  private notify: (state: RecordingState) => void
  private allowed = new Set<string>()
  private completed = new Set<string>()
  private warned = new Set<string>()
  private stream: MediaStream | null = null
  private current: Current | null = null
  private pending: Promise<void> | null = null
  private interrupted = false
  private disposed = false
  private initialized = false
  private endRequested = false
  private confirmation: symbol | null = null
  private clock: () => number
  private identity?: RecordingIdentity
  constructor(
    store: VideoStore,
    factory: RecorderFactory,
    signal: (kind: 'start' | 'switch' | 'warning') => void,
    notify: (state: RecordingState) => void,
    clock = () => performance.now(),
    identity?: RecordingIdentity,
  ) {
    this.store = store
    this.factory = factory
    this.signal = signal
    this.notify = notify
    this.clock = clock
    this.identity = identity
  }
  private update(patch: Partial<RecordingState>) {
    this.state = { ...this.state, ...(patch.status ? { notice: undefined } : {}), ...patch }
    if (!this.disposed) this.notify(this.state)
  }
  private beep(kind: 'start' | 'switch' | 'warning') {
    try {
      this.signal(kind)
    } catch {
      /* Audio failure must not corrupt recording state. */
    }
  }
  async initialize() {
    try {
      const videos = await this.store.list()
      videos.forEach((video) => this.completed.add(video.code))
      this.initialized = true
      this.update({ status: 'idle', videos, message: 'Sẵn sàng nhận mã hợp lệ.' })
    } catch {
      this.update({
        status: 'error',
        message: 'Không mở được bộ nhớ video. Kiểm tra dung lượng thiết bị và tải lại trang.',
      })
    }
  }
  configure(allowed: readonly string[]) {
    this.allowed = new Set(allowed)
  }
  markCompleted(codes: readonly string[]) {
    codes.forEach((code) => this.completed.add(code))
  }
  attachStream(stream: MediaStream | null) {
    if (stream !== this.stream) this.confirmation = null
    this.stream = stream
  }

  // Keep the current recorder running during the request. Finish and interrupt
  // can cancel immediately, even if the server responds after the camera reopens.
  async confirmNew(code: string, check: ShipmentCheck, firstSeenAt?: number) {
    if (
      this.disposed ||
      !this.initialized ||
      this.pending ||
      this.confirmation ||
      this.endRequested ||
      !this.live() ||
      this.state.status === 'error' ||
      !isShipmentCode(code)
    )
      return 'cancelled'
    if (this.completed.has(code)) return 'processed'
    const token = Symbol()
    this.confirmation = token
    try {
      const status = await check(code)
      if (this.confirmation !== token || !this.live() || this.disposed) return 'cancelled'
      if (status !== 'pending' || this.completed.has(code)) {
        this.completed.add(code)
        this.beep('warning')
        return 'processed'
      }
      this.confirmation = null
      this.allowed.add(code)
      await this.accept(code, firstSeenAt)
      return 'confirmed'
    } catch {
      return this.confirmation === token ? 'failed' : 'cancelled'
    } finally {
      if (this.confirmation === token) this.confirmation = null
    }
  }
  private live() {
    return !!this.stream?.getVideoTracks().some((track) => track.readyState === 'live' && !track.muted)
  }
  private exclusive(action: () => Promise<void>) {
    if (this.pending) return this.pending
    // Set the lock before executing action, including synchronous callbacks from test/native APIs.
    const work = Promise.resolve().then(action)
    this.pending = work
    void work
      .finally(() => {
        if (this.pending === work) this.pending = null
      })
      .catch(() => {})
    return work
  }
  accept(code: string, firstSeenAt?: number): Promise<void> {
    if (
      this.disposed ||
      this.confirmation ||
      this.endRequested ||
      !this.initialized ||
      this.pending ||
      this.state.status === 'error' ||
      !this.live() ||
      !this.allowed.has(code) ||
      code === this.current?.code
    )
      return Promise.resolve()
    if (this.completed.has(code)) {
      if (!this.warned.has(code)) {
        this.warned.add(code)
        this.beep('warning')
        this.update({ notice: `Mã ${code} đã xử lý. Không tự quay lại.` })
      }
      return Promise.resolve()
    }
    return this.exclusive(async () => {
      const previous = this.current?.code
      this.interrupted = false
      try {
        let timing: Awaited<ReturnType<RecordingSessionManager['finalize']>> | undefined
        if (previous) {
          this.update({ status: 'switching', message: `Đang chốt ${previous} để chuyển sang ${code}…` })
          timing = await this.finalize(false, firstSeenAt)
        }
        if (this.interrupted || !this.live() || this.disposed)
          throw new Error('Camera bị gián đoạn. Chưa bắt đầu phiên tiếp theo.')
        if (this.endRequested) {
          this.update({
            status: 'idle',
            code: null,
            startedAt: null,
            message: 'Đã kết thúc và lưu phiên cuối.',
          })
          return
        }
        this.update({ status: 'starting', code, startedAt: null, message: `Đang bắt đầu ${code}…` })
        const recorder = this.factory(this.stream!, () => {
          void this.interrupt('Quá trình ghi hình bị gián đoạn.')
        })
        this.current = { id: crypto.randomUUID(), code, recorder }
        // Reserve immediately. A failed/partial session must not auto-repeat this code.
        this.completed.add(code)
        const started = await recorder.start()
        if (this.interrupted || !this.live() || this.disposed)
          throw new Error('Camera bị gián đoạn khi bắt đầu ghi.')
        if (previous && timing)
          this.update({
            gaps: [
              ...this.state.gaps,
              {
                from: previous,
                to: code,
                stopToStartMs: started.startedMono - timing.output.stopRequestedMono,
                stopEventToStartMs: started.startedMono - timing.output.stoppedMono,
                saveMs: timing.saveMs,
              },
            ],
          })
        this.update({
          status: 'recording',
          code,
          startedAt: started.startedAt,
          message: `Đang quay ${code}.`,
        })
        this.beep(previous ? 'switch' : 'start')
      } catch (error) {
        await this.handleFailure(error)
      }
    })
  }
  private async finalize(interrupted: boolean, firstSeenAt?: number) {
    const current = this.current
    if (!current) throw new Error('Không có phiên ghi hình để lưu.')
    const output = await current.recorder.stop()
    this.current = null
    if (!output.blob.size) throw new Error('Không nhận được dữ liệu video. Phiên chưa được lưu.')
    const video: SavedVideo = {
      id: current.id,
      code: current.code,
      employeeCode: this.identity?.employeeCode ?? 'DEMO-NV01',
      ...(this.identity
        ? { shopId: this.identity.shopId, userId: this.identity.userId, syncStatus: 'pending' as const }
        : {}),
      startedAt: output.startedAt,
      // Exclude the time spent detecting a frozen feed from the duration.
      // The interrupted source is still recoverable in full.
      ...orderTiming(current.lastFrameAt === undefined || firstSeenAt !== undefined ? output : {
        startedMono: output.startedMono,
        stopRequestedMono: Math.min(output.stopRequestedMono, current.lastFrameAt),
      }, firstSeenAt),
      mimeType: output.mimeType,
      blob: output.blob,
      outcome: !output.complete ? 'incomplete' : interrupted || this.interrupted ? 'interrupted' : 'complete',
    }
    this.update({ status: 'saving', message: `Đang lưu ${current.code} trên thiết bị…` })
    const startSave = this.clock()
    try {
      await this.store.add(video)
      this.update({ videos: [video, ...this.state.videos] })
    } catch {
      this.update({ recovery: [...this.state.recovery, video] })
      throw new Error(
        'Không lưu được video trên máy. Hãy tải video hoặc thử lưu lại trước khi đóng trang.',
      )
    }
    if (!output.complete)
      throw new Error(
        'Video bị gián đoạn. Hãy kiểm tra phần đã lưu trong mục Video.',
      )
    return { output, saveMs: this.clock() - startSave }
  }
  private async handleFailure(error: unknown) {
    let message = error instanceof Error ? error.message : 'Lỗi chuyển phiên.'
    if (this.current) {
      try {
        await this.finalize(true)
      } catch (saveError) {
        message += ` ${saveError instanceof Error ? saveError.message : 'Không lưu được dữ liệu.'}`
      }
    }
    this.update({ status: 'error', code: null, startedAt: null, message })
    this.beep('warning')
  }
  finish(): Promise<void> {
    this.confirmation = null
    this.endRequested = true
    if (this.pending) return this.pending.then(() => this.finish())
    if (!this.current) {
      this.endRequested = false
      return Promise.resolve()
    }
    return this.exclusive(async () => {
      try {
        await this.finalize(false)
        if (this.interrupted) throw new Error('Camera gián đoạn trong lúc lưu. Kiểm tra video đã giữ lại.')
        this.update({
          status: 'idle',
          code: null,
          startedAt: null,
          notice: 'Đã lưu video trên thiết bị.',
          message: 'Đã lưu video trên thiết bị.',
        })
      } catch (error) {
        await this.handleFailure(error)
      } finally {
        this.endRequested = false
      }
    })
  }
  interrupt(message = 'Camera bị gián đoạn. Kiểm tra video trước khi tiếp tục.', lastFrameAt?: number): Promise<void> {
    this.confirmation = null
    this.interrupted = true
    if (this.current && lastFrameAt !== undefined) this.current.lastFrameAt = lastFrameAt
    // Request stop synchronously, before the camera owner releases tracks.
    if (this.current) void this.current.recorder.stop()
    if (this.pending) return this.pending
    if (!this.current) return Promise.resolve()
    return this.exclusive(() => this.handleFailure(new Error(message)))
  }
  async retrySave() {
    if (this.pending || !this.state.recovery.length) return
    await this.exclusive(async () => {
      for (const video of [...this.state.recovery]) {
        try {
          await this.store.add(video)
          this.update({
            videos: [video, ...this.state.videos],
            recovery: this.state.recovery.filter((item) => item.id !== video.id),
          })
        } catch {
          this.update({ message: 'Vẫn chưa lưu được. Hãy tải video khôi phục trước khi đóng trang.' })
          return
        }
      }
      this.update({ message: 'Đã lưu video trên máy. Hãy kiểm tra video trước khi tiếp tục.' })
    })
  }
  acknowledgeError() {
    if (!this.initialized && this.state.status === 'error') {
      this.update({ status: 'loading', message: initialRecordingState.message })
      void this.initialize()
    } else if (!this.pending && !this.current && !this.state.recovery.length && this.initialized) {
      this.interrupted = false
      this.update({
        status: 'idle',
        code: null,
        startedAt: null,
        message: 'Đã xác nhận lỗi. Đưa một mã chưa xử lý vào vùng quét.',
      })
    }
  }
  // Explicit operator action only; never called by the scanner.
  allowRetake(code: string) {
    if (
      !this.confirmation &&
      !this.pending &&
      !this.current &&
      this.state.status === 'idle' &&
      this.allowed.has(code)
    ) {
      this.completed.delete(code)
      this.warned.delete(code)
      this.update({
        notice: `Quét lại mã ${code} để quay thêm.`,
      })
    }
  }
  async dispose() {
    this.disposed = true
    await this.interrupt('Trang đã đóng. Video có thể bị gián đoạn.')
  }
}
