import { NetworkCameraError, openNetworkCamera, type CameraSource } from './network-camera.ts'

export type CameraStatus = 'idle' | 'starting' | 'ready' | 'error'
export type CameraState = {
  status: CameraStatus
  message: string
  requestPending: boolean
}

export const initialCameraState: CameraState = {
  status: 'idle', message: 'Đặt điện thoại lên giá đỡ và hướng camera sau về bàn đóng gói.', requestPending: false,
}

export interface CameraEnvironment {
  isSecureContext: boolean
  mediaDevices?: Pick<MediaDevices, 'getUserMedia' | 'getSupportedConstraints'>
  openNetwork?: typeof openNetworkCamera
}

function cameraError(error: unknown, source: CameraSource): string {
  if (error instanceof NetworkCameraError) return error.message
  if (source.type === 'network') return 'Không phát được camera mạng. Kiểm tra kết nối và chọn luồng H.264.'
  const name = error instanceof Error ? error.name : ''
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Quyền camera đang bị chặn. Hãy cho phép PackGuard dùng camera trong cài đặt trang web.'
    case 'NotFoundError': return 'Không tìm thấy camera. Hãy kiểm tra thiết bị rồi thử lại.'
    case 'OverconstrainedError': return source.type === 'device'
      ? 'Không tìm thấy camera đã chọn. Kiểm tra cáp và chọn lại thiết bị.'
      : 'Không tìm thấy camera sau phù hợp. Hãy dùng thiết bị có camera sau.'
    case 'NotReadableError':
    case 'AbortError': return 'Không thể truy cập camera. Đóng ứng dụng đang dùng camera rồi thử lại.'
    default: return 'Không thể mở camera. Kiểm tra quyền truy cập rồi thử lại.'
  }
}

/** Owns the stream, including streams returned after stop/unmount. No recording. */
export class CameraController {
  private state: CameraState = { ...initialCameraState }
  private stream: MediaStream | null = null
  private generation = 0
  private rearDeviceId?: string
  private disposed = false
  private cleanupListeners: (() => void)[] = []
  private video: HTMLVideoElement
  private environment: CameraEnvironment
  private onState: (state: CameraState) => void
  private startupTimeoutMs: number
  private beforeRelease: (lastFrameAt?: number) => void

  constructor(
    video: HTMLVideoElement,
    environment: CameraEnvironment,
    onState: (state: CameraState) => void,
    startupTimeoutMs = 15000,
    beforeRelease: (lastFrameAt?: number) => void = () => {},
  ) {
    this.video = video
    this.environment = environment
    this.onState = onState
    this.startupTimeoutMs = startupTimeoutMs
    this.beforeRelease = beforeRelease
  }

  private update(patch: Partial<CameraState>) {
    this.state = { ...this.state, ...patch }
    if (!this.disposed) this.onState(this.state)
  }

  private listen(target: EventTarget, event: string, handler: () => void) {
    target.addEventListener(event, handler)
    this.cleanupListeners.push(() => target.removeEventListener(event, handler))
  }

  private release(lastFrameAt?: number) {
    this.beforeRelease(lastFrameAt)
    this.generation++
    this.cleanupListeners.splice(0).forEach((cleanup) => cleanup())
    this.stream?.getTracks().forEach((track) => track.stop())
    this.stream = null
    this.video.pause()
    this.video.srcObject = null
  }

  private fail(message: string, lastFrameAt?: number) {
    this.release(lastFrameAt)
    this.update({ status: 'error', message })
  }

  async start(source: CameraSource = { type: 'rear' }) {
    if (this.disposed || this.state.requestPending || this.state.status === 'starting' || this.state.status === 'ready') return
    const { mediaDevices } = this.environment
    if (!this.environment.isSecureContext) {
      this.fail('Mở PackGuard bằng liên kết HTTPS để dùng camera.')
      return
    }
    if (source.type !== 'network' && (!mediaDevices?.getUserMedia ||
      (source.type === 'rear' && !mediaDevices.getSupportedConstraints().facingMode))) {
      this.fail('Không truy cập được camera. Hãy mở PackGuard bằng trình duyệt khác.')
      return
    }

    const generation = ++this.generation
    const network = source.type === 'network'
    this.update({ status: 'starting', requestPending: !network, message: network
      ? 'Đang kết nối camera mạng…' : 'Cho phép PackGuard dùng camera để quét mã.' })
    try {
      let stream: MediaStream
      if (network) {
        const connection = new AbortController()
        const timer = setTimeout(() => {
          this.fail('Hết thời gian kết nối. Kiểm tra máy tại shop và kênh camera.')
        }, this.startupTimeoutMs)
        this.cleanupListeners.push(() => { clearTimeout(timer); connection.abort() })
        const open = this.environment.openNetwork ?? openNetworkCamera
        stream = await open(source, connection.signal, () => {
          if (generation === this.generation) this.interrupt()
        })
        clearTimeout(timer)
      } else {
        const video: MediaTrackConstraints = { width: { ideal: 1920 }, height: { ideal: 1080 } }
        if (source.type === 'rear') {
          video.facingMode = { exact: 'environment' }
          // Prefer the last working lens, but allow a different rear camera if its ID changed.
          if (this.rearDeviceId) video.deviceId = { ideal: this.rearDeviceId }
        } else if (source.deviceId) {
          video.deviceId = { exact: source.deviceId }
        }
        try {
          stream = await mediaDevices!.getUserMedia({ audio: false, video })
        } finally {
          // getUserMedia cannot be aborted. Do not stack permission requests.
          this.update({ requestPending: false })
        }
      }
      if (this.disposed || generation !== this.generation) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      this.stream = stream
      const track = stream.getVideoTracks()[0]
      if (!track || track.readyState !== 'live') {
        this.fail('Camera không cung cấp hình ảnh. Hãy mở lại camera.')
        return
      }
      const { facingMode: facing, deviceId } = track.getSettings()
      if (source.type === 'rear' && facing && facing !== 'environment') {
        this.fail('Không mở được camera sau. Hãy kiểm tra camera rồi thử lại.')
        return
      }
      this.listen(track, 'ended', () => this.interrupt())
      this.listen(track, 'mute', () => this.interrupt())
      if (network) this.watchFrames()
      this.listen(this.video, 'error', () => this.interrupt())
      this.listen(this.video, 'pause', () => {
        if (this.state.status === 'ready') this.interrupt()
      })
      let playResolved = false
      const checkReady = () => {
        if (generation !== this.generation || this.state.status !== 'starting' || !playResolved || this.video.paused ||
          this.video.readyState < 2 || !this.video.videoWidth || !this.video.videoHeight || track.muted) return
        clearTimeout(timeout)
        if (source.type === 'rear') this.rearDeviceId = deviceId
        this.update({ status: 'ready', message: 'Camera đang mở. Căn vùng quét vào vị trí đặt nhãn vận chuyển.' })
      }
      // Catch a late first image with no resize event, and track.stop()
      // from another module (which does not dispatch an ended event).
      const healthTimer = setInterval(() => {
        if (track.readyState === 'ended') this.interrupt()
        else if (this.state.status === 'starting') checkReady()
      }, 1000)
      this.cleanupListeners.push(() => clearInterval(healthTimer))
      const timeout = setTimeout(() => this.fail('Camera chưa phát được hình ảnh. Hãy dừng, kiểm tra camera rồi mở lại.'), this.startupTimeoutMs)
      this.cleanupListeners.push(() => clearTimeout(timeout))
      this.listen(this.video, 'loadeddata', checkReady)
      this.listen(this.video, 'playing', checkReady)
      this.listen(this.video, 'resize', checkReady)
      this.listen(track, 'unmute', checkReady)
      this.video.muted = true
      this.video.playsInline = true
      this.video.srcObject = stream
      // Pending permission is over; playback may still need time to initialize.
      this.update({ requestPending: false })
      await this.video.play()
      playResolved = true
      checkReady()
    } catch (error) {
      if (!this.disposed && generation === this.generation) this.fail(cameraError(error, source))
    }
  }

  // A remote track can stay live while its last frame is frozen.
  private watchFrames() {
    let lastFrame = performance.now()
    let callback: number | undefined
    if (this.video.requestVideoFrameCallback) {
      const seen = () => {
        lastFrame = performance.now()
        callback = this.video.requestVideoFrameCallback(seen)
      }
      seen()
    } else {
      this.listen(this.video, 'timeupdate', () => { lastFrame = performance.now() })
    }
    const timer = setInterval(() => {
      if (this.state.status === 'ready' && performance.now() - lastFrame > 5000) {
        this.fail('Camera mạng ngừng gửi hình. Kiểm tra kết nối rồi mở lại camera.', lastFrame)
      }
    }, 1000)
    this.cleanupListeners.push(() => {
      clearInterval(timer)
      if (callback !== undefined) this.video.cancelVideoFrameCallback(callback)
    })
  }

  stop() {
    this.release()
    this.update({ status: 'idle', message: initialCameraState.message })
  }

  interrupt() {
    if (this.state.status === 'starting' || this.state.status === 'ready') {
      this.fail('Camera đã dừng. Kiểm tra kết nối rồi mở lại camera.')
    }
  }

  dispose() {
    this.disposed = true
    this.release()
  }
}
