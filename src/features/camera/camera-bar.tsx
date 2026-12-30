type CameraActionsProps = {
  onEnableSound?: () => void
  onIncident?: () => void
  onHelp?: () => void
  confirming?: boolean
}

export function CameraActions({ onEnableSound, onIncident, onHelp, confirming }: CameraActionsProps) {
  return (
    <>
      {onEnableSound && (
        <button className="sound-action" type="button" onClick={onEnableSound} aria-label="Bật âm thanh">
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            stroke="currentColor"
            strokeWidth="1.8"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 9h4l5-5v16l-5-5H3zM16 10l5 5m0-5-5 5" />
          </svg>
        </button>
      )}
      {onIncident && (
        <button
          type="button"
          className="incident-action"
          disabled={confirming}
          aria-label="Dừng do sự cố"
          onClick={onIncident}
        >
          <svg
            viewBox="0 0 24 24"
            width="17"
            height="17"
            stroke="currentColor"
            strokeWidth="1.9"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M10.2 4a2 2 0 0 1 3.6 0l8 14a2 2 0 0 1-1.8 3H4a2 2 0 0 1-1.8-3zM12 9v4m0 4h.01" />
          </svg>
          Sự cố
        </button>
      )}
      {onHelp && (
        <button type="button" className="help-action" aria-label="Hướng dẫn đóng hàng" onClick={onHelp}>
          <svg
            viewBox="0 0 24 24"
            width="21"
            height="21"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M9.3 9a2.8 2.8 0 1 1 4 2.55c-.8.44-1.3.85-1.3 2.15M12 17h.01" />
          </svg>
          Hướng dẫn
        </button>
      )}
    </>
  )
}
