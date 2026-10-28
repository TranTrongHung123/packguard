import { useState } from 'react'
import { Button } from './components/ui/button'
import { useCamera } from './features/camera/use-camera'
import { ScanOverlay } from './features/camera/scan-overlay'
import { defaultRegion } from './features/camera/scan-region'
import './App.css'

const statusLabels = { idle: 'Chưa mở camera', starting: 'Đang khởi tạo', ready: 'Sẵn sàng quét', error: 'Lỗi camera' }

function CameraIcon({ className = '' }: { className?: string }) {
  return <svg className={className} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M4 7h4l2-3h4l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/></svg>
}

export default function App() {
  const { videoRef, status, message, requestPending, start, stop } = useCamera()
  const [region, setRegion] = useState(defaultRegion)
  const active = status === 'starting' || status === 'ready'

  return (
    <div className="app-shell">
      <header className="flex items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <a href="/" className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-emerald-950" aria-label="PackGuard – trang camera">
          <span className="brand-mark" aria-hidden="true">P</span>PackGuard
        </a>
        <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600">PoC · Camera</span>
      </header>
      <main className="py-7 sm:py-10">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-emerald-800">Khu vực nhân viên</p>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Camera đóng hàng</h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-slate-600">Đặt điện thoại cố định để camera sau nhìn rõ toàn bộ bàn đóng gói, rồi căn vùng quét vào vị trí đặt nhãn.</p>
        <div className="camera-layout mt-7">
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
            <div className="p-4 sm:p-5">
              <div className={`mb-4 text-sm leading-6 ${status === 'error' ? 'text-red-800' : 'text-slate-600'}`} role={status === 'error' ? 'alert' : 'status'}>{message}</div>
              {requestPending && !active && <p className="mb-4 text-sm text-amber-800" role="status">Đã hủy mở camera. Hãy trả lời hộp thoại cấp quyền còn mở trước khi thử lại; camera được cấp muộn sẽ được tắt ngay.</p>}
              <div className="flex flex-col gap-3 min-[400px]:flex-row">
                <Button className="flex-1" disabled={active || requestPending} onClick={start}><CameraIcon />BẮT ĐẦU CAMERA</Button>
                <Button variant="outline" className="flex-1" disabled={!active} onClick={stop}><span aria-hidden="true" className="h-3 w-3 rounded-sm bg-current" />DỪNG CAMERA</Button>
              </div>
              <p className="mt-4 text-xs leading-5 text-slate-500">Bản PoC chỉ xem camera và căn vùng quét. Chưa nhận diện mã, ghi hình hay lưu video.</p>
            </div>
          </section>
          <aside className="space-y-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <span className="step-label">01 / CHUẨN BỊ</span>
              <h2 className="mt-3 text-lg font-semibold">Góc nhìn bao quát</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">Cố định điện thoại, hướng camera sau xuống bàn. Đảm bảo sản phẩm, thao tác đóng gói và vị trí đặt nhãn đều nằm trong hình.</p>
            </section>
            <section className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 sm:p-6">
              <span className="step-label">02 / VÙNG QUÉT</span>
              <h2 className="mt-3 text-lg font-semibold">Căn khung vào nhãn</h2>
              <p id="region-help" className="mt-2 text-sm leading-6 text-slate-600">Kéo bên trong khung xanh để di chuyển. Kéo một trong bốn góc để đổi kích thước. Với bàn phím, chọn khung hoặc góc rồi dùng phím mũi tên.</p>
              <Button variant="outline" className="mt-5 w-full bg-white/80" disabled={status !== 'ready'} onClick={() => setRegion({ ...defaultRegion })}>Đặt lại vùng quét</Button>
              <p className="mt-3 text-xs leading-5 text-slate-600">Vùng quét luôn nằm trong hình ảnh camera. Cấu hình chỉ giữ trong lần mở trang này.</p>
            </section>
            <p className="px-1 text-xs leading-5 text-slate-500">Giữ Safari ở phía trước và màn hình luôn mở khi kiểm thử. Nếu camera gián đoạn, hãy bấm bắt đầu để mở lại.</p>
          </aside>
        </div>
      </main>
      <footer className="border-t border-slate-200 py-5 text-xs text-slate-500">PackGuard <span aria-hidden="true">/</span> Kiểm thử camera & vùng quét</footer>
    </div>
  )
}
