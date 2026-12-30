import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/button'
import { formatDate, formatDuration } from './presentation'
import type { RecordingState } from './types'

const labels = {
  loading: 'Đang đọc dữ liệu',
  idle: 'Sẵn sàng quét',
  starting: 'Đang bắt đầu',
  recording: 'Đang quay',
  switching: 'Đang chuyển đơn',
  saving: 'Đang lưu trên máy',
  error: 'Cần kiểm tra video',
}

function Timer({ start }: { start: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [])
  return <time aria-label="Thời lượng">{formatDuration(now - start)}</time>
}

export function RecordingPanel({
  state,
  finish,
  retrySave,
  acknowledgeError,
  employeeCode,
  interrupt,
  cameraReady = true,
}: {
  state: RecordingState
  finish: () => Promise<void>
  retrySave: () => void
  acknowledgeError: () => void
  employeeCode: string
  interrupt: () => void
  cameraReady?: boolean
}) {
  const recording = state.status === 'recording'
  const error = state.status === 'error'
  const idle = state.status === 'idle'
  if (!cameraReady && idle) return null
  return (
    <section className="recording-panel" aria-label="Phiên đang quay">
      <div className="rec-heading">
        <h2 role="status" className={`rec-state ${state.status}`}>
          {recording && <span aria-hidden="true">● REC</span>}
          {labels[state.status]}
        </h2>
        {recording && state.startedAt != null && <Timer key={state.startedAt} start={state.startedAt} />}
      </div>
      {recording && state.startedAt != null && (
        <div className="current-shipment">
          <strong aria-label="Mã vận đơn">{state.code}</strong>
          <p>
            {employeeCode} · {formatDate(state.startedAt)}
          </p>
        </div>
      )}
      {(error || (!idle && !recording)) && (
        <p className={error ? 'auth-alert' : 'recording-notice'} role={error ? 'alert' : 'status'}>
          {state.message}
        </p>
      )}
      {recording && (
        <div className="recording-actions">
          <Button onClick={() => void finish()}>KẾT THÚC &amp; LƯU</Button>
          <Button variant="dangerOutline" onClick={interrupt}>
            Dừng do sự cố
          </Button>
        </div>
      )}
      {state.notice && (
        <p className="rec-notice" role="status">
          {state.notice}
        </p>
      )}
      {state.recovery.length > 0 && (
        <Button className="w-full" variant="outline" onClick={retrySave}>
          Thử lưu lại video khôi phục
        </Button>
      )}
      {error && !state.recovery.length && (
        <Button className="w-full" variant="outline" onClick={acknowledgeError}>
          Đã kiểm tra lỗi · Tiếp tục
        </Button>
      )}
    </section>
  )
}
