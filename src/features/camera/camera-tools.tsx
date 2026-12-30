import { useState } from 'react'
import { Button } from '../../components/ui/button'
import type { useRecording } from '../recording/use-recording'
import { isShipmentCode } from '../employee/shipment-code'

type Props = {
  submitCode: (code: string) => void
  refresh?: { reload: () => void; loading: boolean; error: string }
  allowed: string[]
  scannerEnabled: boolean
  cameraReady: boolean
  resetRegion: () => void
  recording: ReturnType<typeof useRecording>
}

export function CameraTools({
  allowed,
  scannerEnabled,
  cameraReady,
  resetRegion,
  recording,
  submitCode,
  refresh,
}: Props) {
  const [manualCode, setManualCode] = useState('')
  return (
    <div className="camera-tools">
      {cameraReady && (
        <details className="panel">
          <summary>Nhập mã hoặc quay lại</summary>
          <div className="mt-4 space-y-3">
            <label className="field">
              Mã vận đơn
              <input
                value={manualCode}
                onChange={(event) => setManualCode(event.target.value.trim())}
                autoCapitalize="none"
                autoCorrect="off"
                maxLength={80}
                placeholder="Nhập khi camera không đọc được mã"
              />
            </label>
            {manualCode && !isShipmentCode(manualCode) && (
              <p role="alert" className="auth-alert">
                Chỉ nhập chữ không dấu, số, dấu - hoặc _.
              </p>
            )}
            <Button
              className="w-full"
              variant="outline"
              disabled={!scannerEnabled || !isShipmentCode(manualCode) || recording.state.code === manualCode}
              onClick={(event) => {
                event.currentTarget.closest('details')?.removeAttribute('open')
                setManualCode('')
                submitCode(manualCode)
                window.scrollTo(0, 0)
              }}
            >
              {allowed.includes(manualCode) ? 'Xác nhận mã' : 'Kiểm tra mã'}
            </Button>
            <Button
              className="w-full"
              variant="outline"
              disabled={!scannerEnabled || recording.state.status !== 'idle' || !allowed.includes(manualCode)}
              onClick={() => {
                recording.allowRetake(manualCode)
                window.scrollTo(0, 0)
              }}
            >
              Cho phép quay lại mã này
            </Button>
            <p className="text-xs leading-5 text-slate-500">
              Quay lại tạo phiên mới và giữ nguyên video cũ. Sau khi cho phép, quét nhãn hoặc xác nhận mã để
              bắt đầu.
            </p>
          </div>
        </details>
      )}
      {cameraReady && (
        <details className="panel">
          <summary>Âm thanh và vùng quét</summary>
          <div className="mt-4 space-y-4">
            <div>
              <p className="text-xs leading-5 text-slate-600" role="status">
                {recording.sound}
              </p>
              <Button className="mt-2" variant="outline" onClick={recording.unlockAudio}>
                Bật âm thanh
              </Button>
            </div>
            <div className="border-t border-slate-100 pt-3">
              <p className="text-xs leading-5 text-slate-600">
                Kéo khung xanh để di chuyển, kéo góc để đổi kích thước. Vùng quét chỉ giữ trong lần mở trang
                này.
              </p>
              <Button className="mt-2" variant="outline" disabled={!cameraReady} onClick={resetRegion}>
                Đặt lại vùng quét
              </Button>
            </div>
          </div>
        </details>
      )}
      <details className="panel">
        <summary>Hướng dẫn đóng hàng</summary>
        <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-6 text-slate-600">
          <li>Cố định điện thoại, mở camera sau và căn khung xanh vào vị trí đặt nhãn.</li>
          <li>Đưa mã vào vùng quét. Chờ một tiếng bíp và trạng thái Đang quay rồi bắt đầu đóng hàng.</li>
          <li>
            Quét nhãn tiếp theo để chuyển đơn. Mã chưa có trong danh sách cần xác nhận khi có mạng. Hai tiếng
            bíp xác nhận phiên mới đã bắt đầu.
          </li>
          <li>Bấm KẾT THÚC & LƯU sau đơn cuối. Dừng camera để sang mục Video kiểm tra và tải file.</li>
        </ol>
        <p className="mt-3 text-xs leading-5 text-slate-500">
          Giữ Safari ở phía trước và màn hình luôn mở. Khi có sự cố, dùng Dừng do sự cố để giữ phần video có
          thể khôi phục.
        </p>
      </details>
      {refresh && recording.state.status === 'idle' && (
        <div className="refresh-codes">
          <Button variant="ghost" disabled={refresh.loading} onClick={refresh.reload}>
            {refresh.loading ? 'Đang tải…' : 'Tải lại danh sách mã'}
          </Button>
          {refresh.error && <p role="alert">{refresh.error}</p>}
        </div>
      )}
    </div>
  )
}
