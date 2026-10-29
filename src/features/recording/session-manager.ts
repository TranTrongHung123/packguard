import type { RecorderFactory, RecorderPort, RecordingState, SavedVideo, VideoStore, RecordingIdentity } from './types.ts'

export const initialRecordingState: RecordingState = { status: 'loading', code: null, startedAt: null, message: 'Đang đọc video cục bộ…', videos: [], recovery: [], gaps: [] }
type Current = { id: string; code: string; recorder: RecorderPort }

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
  private clock: () => number
  private identity?: RecordingIdentity
  constructor(store: VideoStore, factory: RecorderFactory, signal: (kind: 'start' | 'switch' | 'warning') => void, notify: (state: RecordingState) => void, clock = () => performance.now(), identity?: RecordingIdentity) {
    this.store = store; this.factory = factory; this.signal = signal; this.notify = notify; this.clock = clock
    this.identity = identity
  }
  private update(patch: Partial<RecordingState>) { this.state = { ...this.state, ...patch }; if (!this.disposed) this.notify(this.state) }
  private beep(kind: 'start' | 'switch' | 'warning') { try { this.signal(kind) } catch { /* Audio failure must not corrupt recording state. */ } }
  async initialize() {
    try {
      const videos = await this.store.list()
      videos.forEach((video) => this.completed.add(video.code))
      this.initialized = true
      this.update({ status: 'idle', videos, message: 'Sẵn sàng nhận mã hợp lệ.' })
    } catch { this.update({ status: 'error', message: 'Không đọc được IndexedDB. Không bắt đầu quay để tránh ghi trùng hoặc mất dữ liệu.' }) }
  }
  configure(allowed: readonly string[]) { this.allowed = new Set(allowed) }
  markCompleted(codes: readonly string[]) { codes.forEach((code) => this.completed.add(code)) }
  attachStream(stream: MediaStream | null) { this.stream = stream }
  private live() { return !!this.stream?.getVideoTracks().some((track) => track.readyState === 'live' && !track.muted) }
  private exclusive(action: () => Promise<void>) {
    if (this.pending) return this.pending
    // Set the lock before executing action, including synchronous callbacks from test/native APIs.
    const work = Promise.resolve().then(action)
    this.pending = work
    void work.finally(() => { if (this.pending === work) this.pending = null }).catch(() => {})
    return work
  }
  accept(code: string): Promise<void> {
    if (this.disposed || this.endRequested || !this.initialized || this.pending || this.state.status === 'error' || !this.live() || !this.allowed.has(code) || code === this.current?.code) return Promise.resolve()
    if (this.completed.has(code)) {
      if (!this.warned.has(code)) { this.warned.add(code); this.beep('warning'); this.update({ message: `Mã ${code} đã xử lý; không tự quay lại.` }) }
      return Promise.resolve()
    }
    return this.exclusive(async () => {
      const previous = this.current?.code
      this.interrupted = false
      try {
        let timing: Awaited<ReturnType<RecordingSessionManager['finalize']>> | undefined
        if (previous) { this.update({ status: 'switching', message: `Đang chốt ${previous} để chuyển sang ${code}…` }); timing = await this.finalize(false) }
        if (this.interrupted || !this.live() || this.disposed) throw new Error('Camera bị gián đoạn; chưa bắt đầu phiên tiếp theo.')
        if (this.endRequested) { this.update({ status: 'idle', code: null, startedAt: null, message: 'Đã kết thúc và lưu phiên cuối.' }); return }
        this.update({ status: 'starting', code, startedAt: null, message: `Đang bắt đầu ${code}…` })
        const recorder = this.factory(this.stream!, () => { void this.interrupt('MediaRecorder bị gián đoạn.') })
        this.current = { id: crypto.randomUUID(), code, recorder }
        // Reserve immediately. A failed/partial session must not auto-repeat this code.
        this.completed.add(code)
        const started = await recorder.start()
        if (this.interrupted || !this.live() || this.disposed) throw new Error('Camera bị gián đoạn khi bắt đầu ghi.')
        if (previous && timing) this.update({ gaps: [...this.state.gaps, {
          from: previous, to: code,
          stopToStartMs: started.startedMono - timing.output.stopRequestedMono,
          stopEventToStartMs: started.startedMono - timing.output.stoppedMono,
          saveMs: timing.saveMs,
        }] })
        this.update({ status: 'recording', code, startedAt: started.startedAt, message: `Đang quay ${code}.` })
        this.beep(previous ? 'switch' : 'start')
      } catch (error) { await this.handleFailure(error) }
    })
  }
  private async finalize(interrupted: boolean) {
    const current = this.current
    if (!current) throw new Error('Không có phiên ghi hình để lưu.')
    const output = await current.recorder.stop()
    this.current = null
    if (!output.blob.size) throw new Error('Không nhận được dữ liệu video. Phiên chưa được lưu.')
    const video: SavedVideo = {
      id: current.id, code: current.code, employeeCode: this.identity?.employeeCode ?? 'DEMO-NV01',
      ...(this.identity ? { shopId: this.identity.shopId, userId: this.identity.userId, syncStatus: 'pending' as const } : {}),
      startedAt: output.startedAt, durationMs: Math.max(0, output.stopRequestedMono - output.startedMono),
      mimeType: output.mimeType, blob: output.blob,
      outcome: !output.complete ? 'incomplete' : interrupted || this.interrupted ? 'interrupted' : 'complete',
    }
    this.update({ status: 'saving', message: `Đang lưu ${current.code} trên thiết bị…` })
    const startSave = this.clock()
    try {
      await this.store.add(video)
      this.update({ videos: [video, ...this.state.videos] })
    } catch {
      this.update({ recovery: [...this.state.recovery, video] })
      throw new Error('Không lưu được video cục bộ (có thể hết dung lượng). Dữ liệu còn trong bộ nhớ: tải ngay hoặc thử lưu lại; không đóng trang.')
    }
    if (!output.complete) throw new Error('Không thu được phiên video hoàn chỉnh. Đã giữ phần dữ liệu nhận được; cần kiểm tra file khôi phục.')
    return { output, saveMs: this.clock() - startSave }
  }
  private async handleFailure(error: unknown) {
    let message = error instanceof Error ? error.message : 'Lỗi chuyển phiên.'
    if (this.current) {
      try { await this.finalize(true) }
      catch (saveError) { message += ` ${saveError instanceof Error ? saveError.message : 'Không lưu được dữ liệu.'}` }
    }
    this.update({ status: 'error', code: null, startedAt: null, message })
    this.beep('warning')
  }
  finish(): Promise<void> {
    this.endRequested = true
    if (this.pending) return this.pending.then(() => this.finish())
    if (!this.current) { this.endRequested = false; return Promise.resolve() }
    return this.exclusive(async () => {
      try {
        await this.finalize(false)
        if (this.interrupted) throw new Error('Camera gián đoạn trong lúc lưu. Kiểm tra video đã giữ lại.')
        this.update({ status: 'idle', code: null, startedAt: null, message: 'Đã lưu phiên cuối trên thiết bị. Chưa đồng bộ cloud.' })
      } catch (error) { await this.handleFailure(error) }
      finally { this.endRequested = false }
    })
  }
  interrupt(message = 'Camera bị gián đoạn. Kiểm tra video trước khi tiếp tục.'): Promise<void> {
    this.interrupted = true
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
          this.update({ videos: [video, ...this.state.videos], recovery: this.state.recovery.filter((item) => item.id !== video.id) })
        } catch { this.update({ message: 'Vẫn chưa lưu được. Hãy tải video khôi phục trước khi đóng trang.' }); return }
      }
      this.update({ message: 'Đã lưu lại dữ liệu cục bộ. Kiểm tra video rồi xác nhận tiếp tục.' })
    })
  }
  acknowledgeError() {
    if (!this.pending && !this.current && !this.state.recovery.length && this.initialized) {
      this.interrupted = false
      this.update({ status: 'idle', code: null, startedAt: null, message: 'Đã xác nhận lỗi. Đưa một mã chưa xử lý vào vùng quét.' })
    }
  }
  // Explicit operator action only; never called by the scanner.
  allowRetake(code: string) {
    if (!this.pending && !this.current && this.state.status === 'idle' && this.allowed.has(code)) {
      this.completed.delete(code); this.warned.delete(code)
      this.update({ message: `Đã cho phép quay lại ${code}. Quét nhãn để bắt đầu phiên mới; video cũ được giữ nguyên.` })
    }
  }
  async dispose() { this.disposed = true; await this.interrupt('Trang đã đóng; video có thể bị gián đoạn.') }
}
