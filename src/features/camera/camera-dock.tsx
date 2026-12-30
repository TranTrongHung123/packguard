import type { RecordingState } from '../recording/types'
import type { CameraTool } from './camera-tools'

interface DockProps {
  status: RecordingState['status']
  ready: boolean
  confirming: boolean
  openTool: (tool: CameraTool) => void
  finish: () => void
  stop: () => void
}

export function CameraDock({ status, ready, confirming, openTool, finish, stop }: DockProps) {
  const capturing = status === 'recording'
  const available = ready && (capturing || status === 'idle')
  const pending = ready && !available
  const label = pending
    ? 'Đang xử lý…'
    : capturing
      ? 'Kết thúc & lưu'
      : ready
        ? 'Dừng camera'
        : 'Hủy mở camera'
  return (
    <div className="camera-dock" role="group" aria-label="Điều khiển camera">
      <button
        type="button"
        className="dock-action"
        disabled={!available || confirming}
        onClick={() => openTool('manual')}
      >
        <span className="action-icon">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <rect x="2" y="5" width="20" height="14" rx="3" />
            <path d="M6 9h.2M10 9h.2M14 9h.2M18 9h.2M6 12h.2M10 12h.2M14 12h.2M18 12h.2M8 15h8" />
          </svg>
        </span>
        Nhập mã
      </button>
      <button
        type="button"
        className={`dock-action shutter${capturing ? ' is-recording' : available ? ' is-idle' : ''}`}
        aria-label={label.toUpperCase()}
        disabled={pending}
        onClick={capturing ? finish : stop}
      >
        <span className="shutter-ring" aria-hidden="true">
          {pending ? (
            <span className="shutter-busy" />
          ) : capturing ? (
            <span className="stop-mark" />
          ) : (
            <svg
              width="26"
              height="26"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinejoin="round"
              strokeLinecap="round"
            >
              {ready ? (
                <path d="m2.5 2.5 19 19M9 5h4a2 2 0 0 1 2 2v3l6-4v11l-3-2M3.3 5.6A2 2 0 0 0 3 7v10a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-2" />
              ) : (
                <path d="m6 6 12 12M6 18 18 6" />
              )}
            </svg>
          )}
        </span>
        {label}
      </button>
      <button
        type="button"
        className="dock-action"
        disabled={!available || confirming}
        onClick={() => openTool('settings')}
      >
        <span className="action-icon">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M3 7h3m5 0h10M3 17h10m5 0h3" />
            <circle cx="8.5" cy="7" r="2.5" />
            <circle cx="15.5" cy="17" r="2.5" />
          </svg>
        </span>
        Tùy chọn
      </button>
    </div>
  )
}
