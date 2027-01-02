import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import { useCameraTheme } from './features/theme/theme'
import { EmployeeWorkspace } from './features/employee/employee-workspace'
import { CameraActions } from './features/camera/camera-bar'
import { CameraStart } from './features/camera/camera-start'
import { localEndpoint, type CameraSource } from './features/camera/network-camera'
import { Button } from './components/ui/button'
import { useCamera } from './features/camera/use-camera'
import { CameraPreview } from './features/camera/camera-preview'
import { CameraDock } from './features/camera/camera-dock'
import { defaultRegion, portraitRegion, type ScanRegion } from './features/camera/scan-region'
import type { RecordingIdentity } from './features/recording/types'
import { useScanner } from './features/scanner/use-scanner'
import { ScannerStatus } from './features/scanner/scanner-status'
import { useRecording } from './features/recording/use-recording'
import { useOrderBoundary } from './features/recording/use-order-boundary'
import { RecordingPanel, RecordingError } from './features/recording/recording-panel'
import { RecoveryVideos } from './features/recording/video-list'
import { CameraTools, type CameraTool, type CodeRefresh } from './features/camera/camera-tools'
import { ConfirmCode } from './features/employee/confirm-code'
import { isShipmentCode } from './features/employee/shipment-code'

interface CameraProps {
  navigation?: ReactNode
  allowed: string[]
  completed: string[]
  identity: RecordingIdentity
  onBusy: (busy: boolean) => void
  refresh?: CodeRefresh
  onSyncSlot?: (slot: HTMLDivElement | null) => void
}

export default function CameraPage({
  navigation,
  allowed,
  completed,
  identity,
  onBusy,
  refresh,
  onSyncSlot,
}: CameraProps) {
  const { videoRef, status, message, requestPending, start, stop, setBeforeRelease } = useCamera()
  const [source, setSource] = useState<CameraSource['type']>('rear')
  const [endpoint, setEndpoint] = useState(localEndpoint)
  const [deviceId, setDeviceId] = useState('')
  const [portrait, setPortrait] = useState(false)
  const [customRegion, setCustomRegion] = useState<ScanRegion | null>(null)
  const region = customRegion ?? (portrait ? portraitRegion : defaultRegion)
  const [tool, setTool] = useState<CameraTool | null>(null)
  const [added, setAdded] = useState<string[]>([])
  const [proposal, setProposal] = useState<{ code: string; firstSeenAt?: number } | null>(null)
  const [confirming, setConfirming] = useState(false)
  const codes = useMemo(() => [...new Set([...allowed, ...added])], [allowed, added])
  const ready = status === 'ready'
  const active = status === 'starting' || ready
  useCameraTheme(active)
  const recording = useRecording(videoRef, ready, codes, identity, completed)
  const { beforeRelease, state } = recording
  useEffect(() => {
    setBeforeRelease(beforeRelease)
  }, [setBeforeRelease, beforeRelease])
  const capturing = state.status === 'recording'
  const switchTime = useOrderBoundary(videoRef, capturing ? state.code : null)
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
    setTool(null)
  }
  function submitCode(code: string, firstSeenAt?: number) {
    if (confirming || !canScan || !isShipmentCode(code) || code === state.code) return
    const boundary = firstSeenAt === undefined ? undefined : switchTime(code, firstSeenAt)
    if (codes.includes(code)) {
      dismiss()
      recording.accept(code, boundary)
    } else setProposal({ code, firstSeenAt: boundary })
  }
  const scanner = useScanner(videoRef, canScan && !confirming && !tool, region, codes, submitCode, (code, firstSeenAt) => {
    if (proposal) return code === proposal.code
    submitCode(code, firstSeenAt)
    return true
  })
  const startCamera = (selection: CameraSource) => {
    if (selection.type === 'device') {
      if (selection.deviceId !== deviceId) setCustomRegion(null)
      setDeviceId(selection.deviceId ?? '')
    }
    if (selection.type === 'network') {
      if (selection.endpoint !== endpoint) setCustomRegion(null)
      setEndpoint(selection.endpoint)
    }
    scanner.ignoreUntilMoved(null)
    dismiss()
    recording.unlockAudio()
    start(selection)
  }
  const stopCamera = () => {
    dismiss()
    stop()
  }
  const showProposal = proposal && (canScan || (confirming && ready))
  const problem = state.status === 'error' || recovery
  const finish = () => {
    scanner.ignoreUntilMoved(proposal?.code ?? state.code)
    dismiss()
    void recording.finish()
  }

  return (
    <EmployeeWorkspace
      title="Đóng hàng"
      employeeCode={capturing ? undefined : identity.employeeCode}
      onSyncSlot={onSyncSlot}
      actions={
        <CameraActions
          onEnableSound={ready && !recording.soundEnabled ? recording.unlockAudio : undefined}
          onIncident={capturing ? () => setTool('incident') : undefined}
          onHelp={!busy && !problem ? () => setTool('help') : undefined}
          confirming={confirming}
        />
      }
      controls={
        active && !problem ? (
          <CameraDock
            status={state.status}
            ready={ready}
            confirming={confirming}
            openTool={setTool}
            finish={finish}
            stop={stopCamera}
          />
        ) : !busy ? (
          navigation
        ) : null
      }
    >
      <CameraPreview
        videoRef={videoRef}
        source={source}
        status={status}
        problem={problem}
        region={region}
        onChange={setCustomRegion}
        onPortrait={setPortrait}
      >
        {ready && !problem && <RecordingPanel state={state} employeeCode={identity.employeeCode} />}
        {showProposal && !problem ? (
          <ConfirmCode
            key={proposal.code}
            code={proposal.code}
            firstSeenAt={proposal.firstSeenAt}
            recording={recording}
            busy={confirming}
            setBusy={setConfirming}
            dismiss={() => {
              scanner.ignoreUntilMoved(proposal.code)
              dismiss()
            }}
            onConfirmed={(code) => {
              setAdded((previous) => [...previous, code])
              dismiss()
            }}
          />
        ) : (
          canScan &&
          !problem && (
            <div className="scan-caption">
              <ScannerStatus key={state.notice} {...scanner} recording={capturing} notice={state.notice} />
            </div>
          )
        )}

        {!active && !problem && (
          <CameraStart
            start={startCamera}
            source={source}
            endpoint={endpoint}
            deviceId={deviceId}
            changeSource={(type) => {
              stop()
              setCustomRegion(null)
              setSource(type)
            }}
            loading={state.status !== 'idle'}
            requestPending={requestPending}
            error={status === 'error' ? message : ''}
          />
        )}
        {problem && (
          <div className="station-controls">
            <div className="station-panel">
              <RecordingError
                state={state}
                retrySave={recording.retrySave}
                acknowledgeError={() => {
                  dismiss()
                  recording.acknowledgeError()
                }}
              />
              <RecoveryVideos videos={state.recovery} />
              {status === 'error' && (
                <p className="auth-alert" role="alert">
                  {message}
                </p>
              )}
              {active && (
                <Button className="w-full" variant="outline" onClick={stopCamera}>
                  Dừng camera
                </Button>
              )}
            </div>
          </div>
        )}
      </CameraPreview>

      {tool && (canScan || (tool === 'help' && !busy)) && !problem && (
        <CameraTools
          tool={tool}
          close={() => setTool(null)}
          recording={recording}
          allowed={codes}
          refresh={refresh}
          submitCode={submitCode}
          interrupt={() => {
            dismiss()
            recording.interrupt()
          }}
          resetRegion={() => setCustomRegion(null)}
        />
      )}
    </EmployeeWorkspace>
  )
}
