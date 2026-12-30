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

export function RecordingPanel({ state, employeeCode }: { state: RecordingState; employeeCode: string }) {
  const recording = state.status === 'recording'
  if (state.status === 'error') return null
  return (
    <section className="recording-panel" aria-label="Trạng thái quay">
      <div className={`rec-state ${state.status}`}>
        <h2 role="status">
          <span className="rec-dot" aria-hidden="true" />
          {recording ? (
            <>
              <span className="sr-only">Đang quay</span>
              <span aria-hidden="true">REC</span>
            </>
          ) : (
            labels[state.status]
          )}
        </h2>
        {recording && state.startedAt != null && <Timer key={state.startedAt} start={state.startedAt} />}
      </div>
      {recording && state.startedAt != null && (
        <div className="current-shipment" data-long={(state.code?.length ?? 0) > 22 || undefined}>
          <strong aria-label="Mã vận đơn">{state.code}</strong>
          <span>
            {employeeCode} · {formatDate(state.startedAt)}
          </span>
        </div>
      )}
    </section>
  )
}

export function RecordingError({
  state,
  retrySave,
  acknowledgeError,
}: {
  state: RecordingState
  retrySave: () => void
  acknowledgeError: () => void
}) {
  if (state.status !== 'error') return null
  return (
    <section className="recording-error">
      <h2>{labels.error}</h2>
      <p className="auth-alert" role="alert">
        {state.message}
      </p>
      {state.recovery.length > 0 ? (
        <Button className="w-full" variant="outline" onClick={retrySave}>
          Thử lưu lại video khôi phục
        </Button>
      ) : (
        <Button className="w-full" variant="outline" onClick={acknowledgeError}>
          Đã kiểm tra lỗi · Tiếp tục
        </Button>
      )}
    </section>
  )
}
