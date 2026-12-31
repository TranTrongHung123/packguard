import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/button'
import { localEndpoint, NetworkCameraError, readerEndpoint, type CameraSource } from './network-camera'

type CameraStartProps = {
  start: (source: CameraSource) => void
  source: CameraSource['type']
  changeSource: (source: CameraSource['type']) => void
  endpoint: string
  deviceId: string
  loading: boolean
  requestPending: boolean
  error: string
}

function DevicePicker({ deviceId }: { deviceId: string }) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [selected, setSelected] = useState(deviceId)
  useEffect(() => {
    const api = navigator.mediaDevices
    if (!api?.enumerateDevices) return
    let active = true
    const refresh = () => {
      void api.enumerateDevices().then((list) => {
        if (active) setDevices(list.filter((item) => item.kind === 'videoinput' && item.deviceId))
      }).catch(() => {})
    }
    refresh()
    api.addEventListener?.('devicechange', refresh)
    return () => { active = false; api.removeEventListener?.('devicechange', refresh) }
  }, [])
  return (
    <>
      <label className="field">Thiết bị
        <select name="device" value={selected} onChange={(event) => setSelected(event.target.value)}>
          <option value="">Camera mặc định</option>
          {selected && !devices.some((device) => device.deviceId === selected) &&
            <option value={selected}>Camera đã chọn (chưa tìm thấy)</option>}
          {devices.map((device, index) => (
            <option key={device.deviceId} value={device.deviceId}>{device.label || `Camera ${index + 1}`}</option>
          ))}
        </select>
      </label>
      {!devices.length && <p className="hint">Mở camera để cấp quyền. Sau khi dừng, bạn có thể chọn thiết bị khác.</p>}
    </>
  )
}

export function CameraStart({
  start, source, changeSource, endpoint, deviceId, loading, requestPending, error,
}: CameraStartProps) {
  const [invalid, setInvalid] = useState('')
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading || requestPending) return
    const data = new FormData(event.currentTarget)
    if (source === 'network') {
      try {
        const url = readerEndpoint(String(data.get('endpoint')))
        const key = String(data.get('readerKey')).trim()
        if (!key && url.href === localEndpoint) {
          setInvalid('Nhập mã kết nối hiển thị trên máy tại shop.')
          return
        }
        start({ type: 'network', endpoint: url.href, key })
      } catch (error) {
        setInvalid(error instanceof NetworkCameraError ? error.message : 'Kiểm tra lại địa chỉ kết nối.')
      }
    } else if (source === 'device') start({ type: 'device', deviceId: String(data.get('device') || '') })
    else start({ type: 'rear' })
  }
  return (
    <div className="camera-start">
      <form className="start-content camera-source" data-source={source} onSubmit={submit} autoComplete="off">
        <svg
          className="start-symbol"
          viewBox="0 0 88 88"
          width="88"
          height="88"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path
            d="M6 24v-9a9 9 0 0 1 9-9h9m40 0h9a9 9 0 0 1 9 9v9m0 40v9a9 9 0 0 1-9 9h-9m-40 0h-9a9 9 0 0 1-9-9v-9"
            stroke="#77acff"
            strokeWidth="3.5"
          />
          <path d="m44 17 25 13v28L44 72 19 58V30z" fill="#1d4789" />
          <path d="m44 17 25 13-25 14-25-14z" fill="#3975d5" />
          <path
            d="m44 17 25 13v28L44 72 19 58V30zm0 55V44l25-14M44 44 19 30m13-6 25 13v10"
            stroke="#d0e4ff"
            strokeWidth="2.8"
          />
        </svg>
        <h2>{error ? 'Camera chưa sẵn sàng' : 'Quét mã để quay'}</h2>
        <label className="field">Nguồn hình
          <select
            disabled={requestPending}
            value={source}
            onChange={(event) => {
              setInvalid('')
              changeSource(event.target.value as CameraSource['type'])
            }}
          >
            <option value="rear">Camera sau</option>
            <option value="device">Webcam / USB</option>
            <option value="network">Camera IP / đầu ghi</option>
          </select>
        </label>
        {source === 'device' && <DevicePicker deviceId={deviceId} />}
        {source === 'network' && (
          <>
            <label className="field">Liên kết WHEP
              <input name="endpoint" type="url" required defaultValue={endpoint}
                spellCheck={false} autoCapitalize="none" onChange={() => setInvalid('')} />
            </label>
            <label className="field">Mã kết nối
              <input name="readerKey" type="password" autoComplete="off" placeholder="Mã trên máy tại shop"
                onChange={() => setInvalid('')} />
            </label>
            <details className="hint">
              <summary>Cách kết nối camera có sẵn</summary>
              <p>Xin địa chỉ RTSP của camera hoặc kênh đầu ghi từ người quản lý. Chọn luồng H.264.</p>
              <p>Trên máy Windows cùng mạng với camera, chạy <code>npm run camera</code> trong thư mục PackGuard. Nhập địa chỉ RTSP và tài khoản chỉ xem trên máy đó.</p>
              <p>Dùng liên kết và mã vừa tạo. Địa chỉ 127.0.0.1 chỉ dùng trên chính máy đó. Điện thoại cần liên kết HTTPS riêng của máy tại shop.</p>
            </details>
          </>
        )}
        {(invalid || error) && (
          <p className="auth-alert" role="alert">
            {invalid || error}
          </p>
        )}
        {requestPending && <p role="status">Hãy trả lời yêu cầu cấp quyền camera trước khi thử lại.</p>}
        <Button type="submit" className="start-button" disabled={requestPending || loading}>
          <svg
            viewBox="0 0 24 24"
            width="22"
            height="22"
            stroke="currentColor"
            strokeWidth="1.9"
            fill="none"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="2" y="5" width="14" height="14" rx="3" />
            <path d="m16 10 6-4v12l-6-4z" />
          </svg>
          {source === 'network' ? 'Kết nối camera' : 'Bắt đầu camera'}
        </Button>
      </form>
    </div>
  )
}
