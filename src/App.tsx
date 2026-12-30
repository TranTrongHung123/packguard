import { useEffect, useState } from 'react'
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
import './App.css'

const statusLabels = { idle: 'Chưa mở camera', starting: 'Đang khởi tạo', ready: 'Sẵn sàng quét', error: 'Lỗi camera' }

function CameraIcon({ className = '' }: { className?: string }) {
  return <svg className={className} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M4 7h4l2-3h4l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/></svg>
}

export default function CameraPage({ allowed, completed, identity, onBusy }: { allowed: string[]; completed: string[]; identity: RecordingIdentity; onBusy: (busy: boolean) => void }) {
  const { videoRef, status, message, requestPending, start, stop, setBeforeRelease } = useCamera()
  const [region, setRegion] = useState(defaultRegion)
  const active = status === 'starting' || status === 'ready'
  const recording = useRecording(videoRef, status === 'ready', allowed, identity, completed)
  const { beforeRelease } = recording
  useEffect(() => { setBeforeRelease(beforeRelease) }, [setBeforeRelease, beforeRelease])
  const scannerEnabled = status === 'ready' && ['idle', 'recording'].includes(recording.state.status)
  const scanner = useScanner(videoRef, scannerEnabled, region, allowed, recording.accept)
  const recordingBusy = ['starting', 'recording', 'switching', 'saving'].includes(recording.state.status)
  useEffect(() => { onBusy(active || requestPending || recordingBusy || recording.state.recovery.length > 0); return () => onBusy(false) }, [active, requestPending, recordingBusy, recording.state.recovery.length, onBusy])
  const startCamera = () => { recording.unlockAudio(); start() }
  const stopCamera = async () => { await recording.finish(); stop() }

  return (
      <main className="workspace packing-workspace">
        <div className="page-title-bar"><div><h1>Đóng hàng</h1><p className="subtitle">Quét mã để tự quay. Đưa mã mới vào để chuyển đơn.</p></div></div>
        <div className="packing-layout mt-5">
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white" aria-label="Camera trực tiếp">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-4 sm:px-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold"><CameraIcon />Khung hình camera</h2>
              <span className={`status-badge ${status}`} role="status"><span className="status-dot" />{statusLabels[status]}</span>
            </div>
            <div className="camera-stage">
              <video ref={videoRef} className="camera-video" autoPlay muted playsInline aria-label="Hình ảnh trực tiếp từ camera sau" />
              {status === 'ready'
                ? <ScanOverlay videoRef={videoRef} region={region} onChange={setRegion} />
                : <div className="camera-empty">
                    <span className="empty-icon"><CameraIcon /></span>
                    <p className="mt-4 text-base font-medium text-white">{status === 'starting' ? 'Đang kết nối camera…' : status === 'error' ? 'Không có hình ảnh camera' : 'Camera đang tắt'}</p>
                    <p className="mt-2 max-w-64 text-sm leading-6 text-slate-400">{status === 'starting' ? 'Vui lòng kiểm tra yêu cầu cấp quyền của Safari.' : 'Hình ảnh trực tiếp sẽ xuất hiện sau khi bạn mở camera.'}</p>
                  </div>}
            </div>
            <ScannerStatus enabled={scannerEnabled} {...scanner} />
            <div className="p-4 sm:p-5">
              <div className={`mb-4 text-sm leading-6 ${status === 'error' ? 'text-red-800' : 'text-slate-600'}`} role={status === 'error' ? 'alert' : 'status'}>{message}</div>
              {requestPending && !active && <p className="mb-4 text-sm text-amber-800" role="status">Đã hủy mở camera. Hãy trả lời hộp thoại cấp quyền còn mở trước khi thử lại; camera được cấp muộn sẽ được tắt ngay.</p>}
              {active
                ? <Button variant="outline" className="w-full" onClick={() => { void stopCamera() }}><span aria-hidden="true" className="h-3 w-3 rounded-sm bg-current" />DỪNG CAMERA</Button>
                : <Button className="w-full" disabled={requestPending || recordingBusy} onClick={startCamera}><CameraIcon />BẮT ĐẦU CAMERA</Button>}
              <p id="region-help" className="mt-3 text-xs leading-5 text-slate-500">Kéo khung xanh hoặc các góc để căn vùng quét. Dừng camera sẽ kết thúc và lưu phiên hiện tại.</p>
            </div>
          </section>
          <aside className="space-y-3">
            <RecordingPanel {...recording} employeeCode={identity.employeeCode} />
            {active && !recording.sound.startsWith('Âm thanh đã bật.') && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><p role="status">{recording.sound}</p><Button variant="outline" size="sm" className="mt-2" onClick={recording.unlockAudio}>Bật âm thanh</Button></div>}
            <CameraTools allowed={allowed} scannerEnabled={scannerEnabled} cameraReady={status === 'ready'} resetRegion={() => setRegion({ ...defaultRegion })} recording={recording} />
          </aside>
        </div>
        <RecoveryVideos videos={recording.state.recovery} />
      </main>
  )
}
