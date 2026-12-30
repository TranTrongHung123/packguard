import { DialogClose } from '../../components/dialog-close'
import { useEffect, useRef, type ReactNode } from 'react'
import { Button } from '../../components/ui/button'
import { formatDate, formatDuration, syncLabels } from './presentation'

export interface VideoSummary {
  code: string
  employeeCode: string
  startedAt: string | number
  durationMs: number
  outcome: string
}

export function VideoTable({ children }: { children: ReactNode }) {
  return (
    <div className="video-table">
      <div className="video-columns" aria-hidden="true">
        <span>Mã vận đơn</span>
        <span>Thời gian quay</span>
        <span>Nhân viên</span>
        <span>Thời lượng</span>
        <span>Đồng bộ</span>
      </div>
      {children}
    </div>
  )
}

export function VideoRow({
  video,
  status,
  open,
}: {
  video: VideoSummary
  status: string
  open?: () => void
}) {
  const label = syncLabels[status as keyof typeof syncLabels]
  return (
    <article className="video-columns video-row">
      <strong className="row-code">{video.code}</strong>
      <span className="row-date">{formatDate(video.startedAt)}</span>
      <span className="row-staff">
        <span className="sr-only">Nhân viên </span>
        {video.employeeCode}
      </span>
      <span className="row-time">{formatDuration(video.durationMs)}</span>
      <div className="row-status">
        <span className={`status-pill ${status}`}>{label || 'Trên thiết bị'}</span>
        {video.outcome !== 'complete' && <span className="status-pill interrupted">Gián đoạn</span>}
      </div>
      {open && (
        <Button
          className="row-action"
          variant="secondary"
          size="sm"
          aria-label={`Xem và tải video ${video.code}`}
          onClick={open}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M3 2v12l11-6Z" />
          </svg>
          Xem
        </Button>
      )}
    </article>
  )
}

export function VideoDialog({
  video,
  onClose,
  children,
  actions,
}: {
  video: VideoSummary
  onClose: () => void
  children: ReactNode
  actions: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  return (
    <dialog ref={dialog} className="player-dialog" onClose={onClose} aria-label={`Video ${video.code}`}>
      <div className="card-header-row">
        <h2>Video đóng hàng</h2>
        <DialogClose close={() => dialog.current?.close()} />
      </div>
      {children}
      <dl className="video-details">
        <div>
          <dt>Mã vận đơn</dt>
          <dd>{video.code}</dd>
        </div>
        <div>
          <dt>Ngày, giờ ghi hình</dt>
          <dd>{formatDate(video.startedAt)}</dd>
        </div>
        <div>
          <dt>Mã nhân viên</dt>
          <dd>{video.employeeCode}</dd>
        </div>
        <div>
          <dt>Thời lượng</dt>
          <dd>{formatDuration(video.durationMs)}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </dialog>
  )
}
