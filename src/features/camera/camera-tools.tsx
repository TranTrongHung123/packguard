import { useState } from 'react'
import { Button } from '../../components/ui/button'
import type { useRecording } from '../recording/use-recording'

type Props = {
  allowed: string[]
  scannerEnabled: boolean
  cameraReady: boolean
  resetRegion: () => void
  recording: ReturnType<typeof useRecording>
}

export function CameraTools({ allowed, scannerEnabled, cameraReady, resetRegion, recording }: Props) {
  const [manualCode, setManualCode] = useState('')
  return <div className="camera-tools space-y-3">
    <details className="panel">
      <summary>Nhập mã / Quay lại</summary>
      <div className="mt-4 space-y-3">
        <label className="field">Mã vận đơn<input value={manualCode} onChange={(event) => setManualCode(event.target.value.trim())} maxLength={80} placeholder="Nhập khi camera không đọc được mã" /></label>
        <Button className="w-full" variant="outline" disabled={!scannerEnabled || !allowed.includes(manualCode)} onClick={() => recording.accept(manualCode)}>Xác nhận mã</Button>
        <Button className="w-full" variant="outline" disabled={recording.state.status !== 'idle' || !allowed.includes(manualCode)} onClick={() => recording.allowRetake(manualCode)}>Cho phép quay lại mã này</Button>
        <p className="text-xs leading-5 text-slate-500">Quay lại tạo phiên mới và giữ nguyên video cũ. Sau khi cho phép, quét nhãn hoặc xác nhận mã để bắt đầu.</p>
      </div>
    </details>
    <details className="panel">
      <summary>Âm thanh & Vùng quét</summary>
      <div className="mt-4 space-y-4">
        <div><p className="text-xs leading-5 text-slate-600" role="status">{recording.sound}</p><Button className="mt-2" variant="outline" onClick={recording.unlockAudio}>Bật âm thanh</Button></div>
        <div className="border-t border-slate-100 pt-3"><p className="text-xs leading-5 text-slate-600">Kéo khung xanh để di chuyển, kéo góc để đổi kích thước. Vùng quét chỉ giữ trong lần mở trang này.</p><Button className="mt-2" variant="outline" disabled={!cameraReady} onClick={resetRegion}>Đặt lại vùng quét</Button></div>
      </div>
    </details>
    <details className="panel">
      <summary>Hướng dẫn đóng hàng</summary>
      <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-6 text-slate-600">
        <li>Cố định điện thoại, mở camera sau và căn khung xanh vào vị trí đặt nhãn.</li>
        <li>Đưa mã vào vùng quét. Chờ một tiếng bíp và trạng thái Đang quay rồi bắt đầu đóng hàng.</li>
        <li>Đưa mã mới vào để chuyển đơn. Hai tiếng bíp xác nhận phiên mới đã bắt đầu.</li>
        <li>Đơn cuối: bấm KẾT THÚC & LƯU. Dừng camera để sang mục Video kiểm tra và tải file.</li>
      </ol>
      <p className="mt-3 text-xs leading-5 text-slate-500">Giữ Safari ở phía trước và màn hình luôn mở. Khi có sự cố, dùng Dừng do sự cố để giữ phần video có thể khôi phục.</p>
      <details className="mt-4 border-t border-slate-100 pt-3 text-xs">
        <summary>Thông tin kiểm tra kỹ thuật</summary>
        <p className="mt-3 break-words">Định dạng hỗ trợ: {recording.formats.join(', ') || 'Không có — không thể ghi video'}</p>
        <p className="mt-2 text-slate-500">Khoảng chuyển phiên đo theo sự kiện ghi hình; cần đối chiếu video thật để kiểm tra phần hình bị thiếu.</p>
        {recording.state.gaps.map((gap, index) => <p className="mt-2 break-words" key={index}>{gap.from} → {gap.to}: {gap.stopToStartMs.toFixed(1)} ms (sau stop: {gap.stopEventToStartMs.toFixed(1)} ms; lưu cục bộ: {gap.saveMs.toFixed(1)} ms)</p>)}
        {recording.state.videos.map((video) => <p className="mt-2 break-all" key={video.id}>{video.code}: {video.mimeType}, {video.blob.size} bytes.</p>)}
      </details>
    </details>
  </div>
}
