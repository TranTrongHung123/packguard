import { Button } from '../../components/ui/button'

type CameraStartProps = {
  start: () => void
  loading: boolean
  requestPending: boolean
  error: string
}

export function CameraStart({ start, loading, requestPending, error }: CameraStartProps) {
  return (
    <div className="camera-start">
      <div className="start-content">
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
        {error && (
          <p className="auth-alert" role="alert">
            {error}
          </p>
        )}
        {requestPending && <p role="status">Hãy trả lời yêu cầu cấp quyền camera trước khi thử lại.</p>}
        <Button className="start-button" disabled={requestPending || loading} onClick={start}>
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
          Bắt đầu camera
        </Button>
      </div>
    </div>
  )
}
