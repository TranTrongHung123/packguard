import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { Button } from './components/ui/button'
import { useCamera } from './features/camera/use-camera'
import { ScanOverlay } from './features/camera/scan-overlay'
import { defaultRegion } from './features/camera/scan-region'
import type { RecordingIdentity } from './features/recording/types'
import { useScanner } from './features/scanner/use-scanner'
import { ScannerStatus } from './features/scanner/scanner-status'
import { useRecording } from './features/recording/use-recording'
import { RecordingPanel } from './features/recording/recording-panel'
import { RecoveryVideos } from './features/recording/video-list'
import { CameraTools } from './features/camera/camera-tools'
import { ConfirmCode } from './features/employee/confirm-code'
import { isShipmentCode } from './features/employee/shipment-code'

function CameraIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      className={className}
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden="true"
    >
      <path d="M4 7h4l2-3h4l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  )
}

interface CameraProps {
  allowed: string[]
  completed: string[]
  identity: RecordingIdentity
  onBusy: (busy: boolean) => void
  refresh?: { reload: () => void; loading: boolean; error: string }
}

export default function CameraPage({ allowed, completed, identity, onBusy, refresh }: CameraProps) {
  const { videoRef, status, message, requestPending, start, stop, setBeforeRelease } = useCamera()
  const [region, setRegion] = useState(defaultRegion)
  const [added, setAdded] = useState<string[]>([])
  const [proposal, setProposal] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const codes = useMemo(() => [...new Set([...allowed, ...added])], [allowed, added])
  const ready = status === 'ready'
  const active = status === 'starting' || ready
  const recording = useRecording(videoRef, ready, codes, identity, completed)
  const { beforeRelease, state } = recording
  useEffect(() => {
    setBeforeRelease(beforeRelease)
  }, [setBeforeRelease, beforeRelease])
  const capturing = state.status === 'recording'
  const canScan = ready && (state.status === 'idle' || capturing)
  const recovery = state.recovery.length > 0
  const busy =
    active ||
    requestPending ||
    recovery ||
    ['starting', 'recording', 'switching', 'saving'].includes(state.status)
  useLayoutEffect(() => {
    onBusy(busy)
  }, [busy, onBusy])
  useLayoutEffect(() => () => onBusy(false), [onBusy])
  useLayoutEffect(() => {
    if (active || recovery) window.scrollTo(0, 0)
  }, [active, capturing, recovery, proposal])

  function dismiss() {
    setProposal(null)
    setConfirming(false)
  }
  function submitCode(code: string) {
    if (confirming || !canScan || !isShipmentCode(code) || code === state.code) return
    if (codes.includes(code)) {
      dismiss()
      recording.accept(code)
    } else setProposal(code)
  }
  const scanner = useScanner(videoRef, canScan && !confirming, region, codes, submitCode, (code) => {
    if (proposal) return code === proposal
    submitCode(code)
    return true
  })
  const startCamera = () => {
    scanner.ignoreUntilMoved(null)
    dismiss()
    recording.unlockAudio()
    start()
  }
  const stopCamera = () => {
    dismiss()
    stop()
  }
  const showProposal = proposal && (canScan || (confirming && ready))
  return (
    <main
      className={`workspace packing-workspace${recovery ? ' has-recovery' : ''}${showProposal ? ' checking-code' : ''}`}
    >
      {!busy && (
        <div className="page-title-bar">
          <h1>Đóng hàng</h1>
        </div>
      )}
      <div className="capture-grid">
        <section aria-label="Camera trực tiếp">
          <div className="camera-stage">
            <video
              ref={videoRef}
              className="camera-video"
              autoPlay
              muted
              playsInline
              aria-label="Hình ảnh trực tiếp từ camera sau"
            />
            {ready ? (
              <ScanOverlay videoRef={videoRef} region={region} onChange={setRegion} />
            ) : (
              <div className="camera-empty">
                <CameraIcon />
                <p>
                  {status === 'starting'
                    ? 'Đang kết nối camera…'
                    : status === 'error'
                      ? 'Camera bị gián đoạn'
                      : 'Camera đang tắt'}
                </p>
              </div>
            )}
          </div>
          <span className="sr-only" id="region-help">
            Kéo khung để di chuyển, kéo góc để đổi kích thước.
          </span>
        </section>
        <div className="station-controls">
          <div className="panel station-panel">
            <RecordingPanel
              {...recording}
              cameraReady={ready}
              employeeCode={identity.employeeCode}
              finish={() => {
                scanner.ignoreUntilMoved(proposal ?? state.code)
                dismiss()
                return recording.finish()
              }}
              interrupt={() => {
                dismiss()
                recording.interrupt()
              }}
              acknowledgeError={() => {
                dismiss()
                recording.acknowledgeError()
              }}
            />
            <RecoveryVideos videos={state.recovery} />
            {showProposal && (
              <ConfirmCode
                key={proposal}
                code={proposal}
                recording={recording}
                busy={confirming}
                setBusy={setConfirming}
                dismiss={() => {
                  scanner.ignoreUntilMoved(proposal)
                  dismiss()
                }}
                onConfirmed={(code) => {
                  setAdded((previous) => [...previous, code])
                  dismiss()
                }}
              />
            )}
            {canScan && !showProposal && <ScannerStatus {...scanner} recording={capturing} />}
            {status === 'error' && (
              <p className="auth-alert" role="alert">
                {message}
              </p>
            )}
            {requestPending && !active && (
              <p role="status">Hãy trả lời yêu cầu cấp quyền camera trước khi thử lại.</p>
            )}
            {!active && !recovery && ['idle', 'loading'].includes(state.status) && (
              <>
                <h2>Quét mã để bắt đầu quay</h2>
                <p className="subtitle">
                  Cố định điện thoại để thấy trọn bàn đóng hàng. Với mã mới, kiểm tra nhãn và xác nhận ngay
                  trên màn hình.
                </p>
                <Button
                  className="w-full"
                  disabled={requestPending || state.status === 'loading'}
                  onClick={startCamera}
                >
                  <CameraIcon />
                  BẮT ĐẦU CAMERA
                </Button>
              </>
            )}
            {active && ['loading', 'idle', 'error'].includes(state.status) && (
              <Button className="w-full" variant="outline" onClick={stopCamera}>
                {ready ? 'DỪNG CAMERA' : 'Hủy mở camera'}
              </Button>
            )}
          </div>
          {ready && !recording.soundEnabled && (
            <div className="recording-notice">
              <p role="status">{recording.sound}</p>
              <Button variant="outline" size="sm" className="mt-2" onClick={recording.unlockAudio}>
                Bật âm thanh
              </Button>
            </div>
          )}
          {!recovery && (
            <CameraTools
              allowed={codes}
              scannerEnabled={canScan && !confirming}
              submitCode={submitCode}
              refresh={refresh}
              cameraReady={ready}
              resetRegion={() => setRegion({ ...defaultRegion })}
              recording={recording}
            />
          )}
        </div>
      </div>
    </main>
  )
}
