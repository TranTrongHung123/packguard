export type CameraSource =
  | { type: 'rear' }
  | { type: 'device'; deviceId?: string }
  | { type: 'network'; endpoint: string; key: string }

export const localEndpoint = 'http://127.0.0.1:8889/packguard/whep'
export class NetworkCameraError extends Error {}

// Only the shop's WebRTC reader endpoint belongs in the browser. The camera
// address and camera login stay on the machine running the RTSP bridge.
export function readerEndpoint(value: string) {
  if (/^rtsps?:/i.test(value.trim())) {
    throw new NetworkCameraError('Nhập địa chỉ RTSP trên máy kết nối camera. Dùng liên kết WHEP trên màn hình này.')
  }
  let url: URL
  try { url = new URL(value) } catch {
    throw new NetworkCameraError('Địa chỉ camera không hợp lệ. Kiểm tra lại liên kết WHEP.')
  }
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    throw new NetworkCameraError('Dùng liên kết HTTPS nếu camera kết nối qua máy khác.')
  }
  if (url.username || url.password || url.search || url.hash || !url.pathname.endsWith('/whep')) {
    throw new NetworkCameraError('Liên kết cần kết thúc bằng /whep và không chứa thông tin đăng nhập.')
  }
  return url
}

// Send a single complete offer instead of requiring trickle ICE or a public
// STUN service. The reader and the bridge are on the same computer or LAN.
async function gather(peer: RTCPeerConnection, signal: AbortSignal) {
  if (peer.iceGatheringState === 'complete') return
  await new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', done)
      peer.removeEventListener('icegatheringstatechange', check)
      resolve()
    }
    const check = () => { if (peer.iceGatheringState === 'complete') done() }
    const timer = setTimeout(done, 2500)
    peer.addEventListener('icegatheringstatechange', check)
    signal.addEventListener('abort', done, { once: true })
    if (signal.aborted) done()
  })
}

export async function openNetworkCamera(
  source: Extract<CameraSource, { type: 'network' }>,
  signal: AbortSignal,
  lost: () => void,
): Promise<MediaStream> {
  const endpoint = readerEndpoint(source.endpoint)
  if (typeof RTCPeerConnection === 'undefined') {
    throw new NetworkCameraError('Trình duyệt chưa hỗ trợ xem camera qua WebRTC.')
  }
  const headers: Record<string, string> = {}
  if (source.key) {
    if (!/^[a-zA-Z0-9_-]+$/.test(source.key)) throw new NetworkCameraError('Kiểm tra lại mã kết nối.')
    headers.Authorization = 'Basic ' + btoa('packguard:' + source.key)
  }
  signal.throwIfAborted()
  const peer = new RTCPeerConnection({ iceServers: [] })
  let session: URL | undefined
  const close = () => {
    peer.onconnectionstatechange = null
    if (session) {
      // Give the server a short window to release its reader. The controller
      // stops the track immediately, without waiting for the DELETE response.
      void fetch(session, {
        method: 'DELETE', headers, redirect: 'error', credentials: 'omit',
        referrerPolicy: 'no-referrer', keepalive: true,
        signal: AbortSignal.timeout(1200),
      }).catch(() => {}).finally(() => peer.close())
    } else peer.close()
  }
  signal.addEventListener('abort', close, { once: true })
  peer.onconnectionstatechange = () => {
    if (peer.connectionState === 'failed' || peer.connectionState === 'closed') lost()
  }
  try {
    const transceiver = peer.addTransceiver('video', { direction: 'recvonly' })
    await peer.setLocalDescription(await peer.createOffer())
    await gather(peer, signal)
    signal.throwIfAborted()
    const response = await fetch(endpoint, {
      method: 'POST', signal, body: peer.localDescription!.sdp, redirect: 'error',
      credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
      headers: { ...headers, 'Content-Type': 'application/sdp' },
    })
    if (response.status === 401 || response.status === 403) {
      throw new NetworkCameraError('Mã kết nối không đúng hoặc đã hết hiệu lực. Kiểm tra mã trên máy tại shop.')
    }
    if (response.status !== 201) {
      throw new NetworkCameraError('Chưa nhận được hình. Kiểm tra kênh RTSP, tài khoản camera và luồng H.264 trên máy tại shop.')
    }
    const location = response.headers.get('Location')
    if (location) {
      const resource = new URL(location, endpoint)
      // Never forward the code to another host or delete an unrelated path.
      if (resource.origin === endpoint.origin && resource.pathname.startsWith(endpoint.pathname + '/')
        && !resource.username && !resource.password) session = resource
    }
    const sdp = await response.text()
    signal.throwIfAborted()
    await peer.setRemoteDescription({ type: 'answer', sdp })
    if (transceiver.currentDirection !== 'recvonly') {
      throw new NetworkCameraError('Luồng video không tương thích. Hãy chọn H.264 trên camera hoặc đầu ghi.')
    }
    return new MediaStream([transceiver.receiver.track])
  } catch (error) {
    signal.removeEventListener('abort', close)
    if (!signal.aborted) close()
    if (error instanceof NetworkCameraError) throw error
    throw new NetworkCameraError('Không kết nối được camera mạng. Kiểm tra máy tại shop, liên kết WHEP và quyền truy cập mạng nội bộ.')
  }
}
