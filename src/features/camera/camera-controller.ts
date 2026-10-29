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
}

function cameraError(error: unknown): string {
  const name = error instanceof Error ? error.name : ''
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Quyền camera bị từ chối hoặc bị chặn. Cho phép Camera trong cài đặt trang web của Safari rồi thử lại.'
    case 'NotFoundError': return 'Không tìm thấy camera. Hãy thử trên iPhone có camera sau.'
    case 'OverconstrainedError': return 'Không tìm thấy camera sau phù hợp. Hãy mở trang trên iPhone có camera sau.'
    case 'NotReadableError':
    case 'AbortError': return 'Không thể truy cập camera. Đóng ứng dụng đang dùng camera rồi thử lại.'
    default: return 'Không thể mở camera. Kiểm tra quyền camera và thử lại trên Safari qua HTTPS.'
  }
}

/** Owns the stream, including streams returned after stop/unmount. No recording. */
export class CameraController {
  private state: CameraState = { ...initialCameraState }
  private stream: MediaStream | null = null
  private generation = 0
  private disposed = false
  private cleanupListeners: (() => void)[] = []
  private video: HTMLVideoElement
  private environment: CameraEnvironment
  private onState: (state: CameraState) => void
  private startupTimeoutMs: number
  private beforeRelease: () => void

  constructor(
    video: HTMLVideoElement,
    environment: CameraEnvironment,
    onState: (state: CameraState) => void,
    startupTimeoutMs = 15000,
    beforeRelease = () => {},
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

  private release() {
    this.beforeRelease()
    this.generation++
    this.cleanupListeners.splice(0).forEach((cleanup) => cleanup())
    this.stream?.getTracks().forEach((track) => track.stop())
    this.stream = null
    this.video.pause()
    this.video.srcObject = null
  }

  private fail(message: string) {
    this.release()
    this.update({ status: 'error', message })
  }

  async start() {
    if (this.disposed || this.state.requestPending || this.state.status === 'starting' || this.state.status === 'ready') return
    const { mediaDevices } = this.environment
    if (!this.environment.isSecureContext) {
      this.fail('Camera cần kết nối bảo mật. Hãy mở địa chỉ HTTPS của PackGuard trên Safari.')
      return
    }
    if (!mediaDevices?.getUserMedia || !mediaDevices.getSupportedConstraints().facingMode) {
      this.fail('Trình duyệt không hỗ trợ truy cập camera sau. Hãy dùng Safari trên iPhone và mở trang trực tiếp.')
      return
    }

    const generation = ++this.generation
    this.update({ status: 'starting', requestPending: true, message: 'Cho phép truy cập camera khi Safari hỏi. Bạn có thể dừng trong lúc chờ.' })
    try {
      let stream: MediaStream
      try {
        stream = await mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { exact: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        })
      } finally {
        // getUserMedia cannot be aborted. Do not stack permission requests.
        this.update({ requestPending: false })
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
      const facing = track.getSettings().facingMode
      if (facing && facing !== 'environment') {
        this.fail('Camera được cấp không phải camera sau. Hãy thử lại trên iPhone.')
        return
      }
      this.listen(track, 'ended', () => this.interrupt())
      this.listen(track, 'mute', () => this.interrupt())
      // track.stop() by a dependent module does not dispatch an ended event.
      const healthTimer = setInterval(() => {
        if (track.readyState === 'ended') this.interrupt()
      }, 1000)
      this.cleanupListeners.push(() => clearInterval(healthTimer))
      this.listen(this.video, 'error', () => this.interrupt())
      this.listen(this.video, 'pause', () => {
        if (this.state.status === 'ready') this.interrupt()
      })
      let playResolved = false
      const checkReady = () => {
        if (generation !== this.generation || !playResolved || this.video.paused || this.video.readyState < 2 || !this.video.videoWidth || !this.video.videoHeight || track.muted) return
        clearTimeout(timeout)
        this.update({ status: 'ready', message: 'Camera đang mở. Căn vùng quét vào vị trí đặt nhãn vận chuyển.' })
      }
      const timeout = setTimeout(() => this.fail('Camera chưa phát được hình ảnh. Hãy dừng, kiểm tra camera rồi mở lại.'), this.startupTimeoutMs)
      this.cleanupListeners.push(() => clearTimeout(timeout))
      this.listen(this.video, 'loadeddata', checkReady)
      this.listen(this.video, 'playing', checkReady)
      this.listen(this.video, 'resize', checkReady)
      this.video.muted = true
      this.video.playsInline = true
      this.video.srcObject = stream
      // Pending permission is over; playback may still need time to initialize.
      this.update({ requestPending: false })
      await this.video.play()
      playResolved = true
      checkReady()
    } catch (error) {
      if (!this.disposed && generation === this.generation) this.fail(cameraError(error))
    }
  }

  stop() {
    this.release()
    this.update({ status: 'idle', message: initialCameraState.message })
  }

  interrupt() {
    if (this.state.status === 'starting' || this.state.status === 'ready') {
      this.fail('Camera bị gián đoạn hoặc Safari đã chuyển nền. Trở lại trang và bấm BẮT ĐẦU CAMERA để mở lại.')
    }
  }

  dispose() {
    this.disposed = true
    this.release()
  }
}
