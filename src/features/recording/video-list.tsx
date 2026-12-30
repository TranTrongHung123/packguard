import { useEffect, useRef, useState } from 'react'
import { liveQuery } from 'dexie'
import type { SavedVideo, RecordingIdentity } from './types'
import { LocalVideoStore } from './video-store'
import { Button } from '../../components/ui/button'

const syncLabels = { pending: 'Chờ đồng bộ', uploading: 'Đang đồng bộ', synced: 'ĐÃ ĐỒNG BỘ', error: 'Đồng bộ lỗi · sẽ thử lại' }

function VideoCard({ video, recovery }: { video: SavedVideo; recovery: boolean }) {
  const playerRef = useRef<HTMLVideoElement>(null)
  const downloadRef = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    const next = URL.createObjectURL(video.blob)
    if (playerRef.current) playerRef.current.src = next
    if (downloadRef.current) downloadRef.current.href = next
    return () => URL.revokeObjectURL(next)
  }, [video.blob])
  const extension = video.mimeType.includes('mp4') ? 'mp4' : video.mimeType.includes('webm') ? 'webm' : 'bin'
  return <article className="rounded-xl border border-slate-200 bg-white p-4">
    <p className={`mb-3 text-sm ${recovery || video.outcome !== 'complete' ? 'text-red-800' : 'text-emerald-800'}`}>
      {recovery ? 'CHƯA LƯU — chỉ còn trong bộ nhớ, tải ngay' : `Đã lưu cục bộ · ${video.syncStatus ? syncLabels[video.syncStatus] : 'PoC cũ · Không tự upload'}`}
      {video.outcome !== 'complete' && ' · Phiên bị gián đoạn / dữ liệu cần kiểm tra'}
    </p>
    <video ref={playerRef} controls playsInline preload="none" className="w-full rounded-lg bg-black" aria-label={`Xem video ${video.code}`} />
    <dl className="my-3 grid grid-cols-2 gap-2 text-sm">
      <div><dt>Mã vận đơn</dt><dd className="break-all font-semibold">{video.code}</dd></div>
      <div><dt>Ngày, giờ ghi hình</dt><dd>{new Date(video.startedAt).toLocaleString('vi-VN')}</dd></div>
      <div><dt>Mã nhân viên</dt><dd>{video.employeeCode}</dd></div>
      <div><dt>Thời lượng</dt><dd>{(video.durationMs / 1000).toFixed(1)} giây</dd></div>
    </dl>
    <a ref={downloadRef} className="inline-block rounded-lg bg-emerald-800 px-4 py-3 text-sm font-semibold text-white" download={`${video.code.replace(/[^A-Za-z0-9_-]/g, '_')}-${video.id}.${extension}`}>Tải video gốc</a>
  </article>
}
export function RecoveryVideos({ videos }: { videos: SavedVideo[] }) {
  if (!videos.length) return null
  return <section className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4" aria-label="Video cần khôi phục">
    <h2 className="mb-2 font-semibold text-red-900">Video chưa lưu được</h2>
    <p className="mb-4 text-sm text-red-800" role="alert">Tải video ngay hoặc thử lưu lại trước khi rời trang. Dữ liệu này hiện chỉ còn trong bộ nhớ.</p>
    <div className="grid gap-4 md:grid-cols-2">{videos.map((video) => <VideoCard key={video.id} video={video} recovery />)}</div>
  </section>
}

export function VideoList({ identity }: { identity: RecordingIdentity }) {
  const [stored, setStored] = useState<SavedVideo[] | null>(null)
  const [error, setError] = useState('')
  const [page, setPage] = useState(0)
  useEffect(() => {
    const store = new LocalVideoStore(undefined, identity)
    const sub = liveQuery(() => store.list()).subscribe({ next: (rows) => { setStored(rows); setError('') }, error: () => setError('Không đọc được video trên thiết bị. Không xóa dữ liệu trình duyệt; hãy thử mở lại trang sau khi đã lưu xong phiên quay.') })
    return () => { sub.unsubscribe(); store.close() }
  }, [identity])
  const rows = stored ?? []
  const lastPage = Math.max(0, Math.ceil(rows.length / 12) - 1)
  const currentPage = Math.min(page, lastPage)
  return <section className="mt-5" aria-label="Video đã quay">
    <p className="mb-4 text-sm leading-6 text-slate-600">Video được lưu trên thiết bị trước khi đồng bộ. Giữ ứng dụng mở để tải lên; bộ nhớ trình duyệt không phải nơi lưu trữ vĩnh viễn.</p>
    {error && <p className="mb-4 text-sm text-red-800" role="alert">{error}</p>}
    {!error && stored === null && <p className="text-sm text-slate-600" role="status">Đang đọc video trên thiết bị…</p>}
    {!error && stored !== null && !rows.length && <div className="panel empty-state"><p className="font-medium text-slate-700">Chưa có video trên thiết bị này.</p><p className="mt-2 text-sm text-slate-500">Video sẽ xuất hiện sau khi bạn kết thúc một phiên đóng hàng.</p></div>}
    <div className="grid gap-4 md:grid-cols-2">
      {rows.slice(currentPage * 12, (currentPage + 1) * 12).map((video) => <VideoCard key={video.id} video={video} recovery={false} />)}
    </div>
    {lastPage > 0 && <nav className="mt-5 flex items-center justify-between gap-3" aria-label="Phân trang video">
      <Button variant="outline" size="sm" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Trang trước</Button>
      <span className="text-xs text-slate-600">Trang {currentPage + 1} / {lastPage + 1}</span>
      <Button variant="outline" size="sm" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Trang sau</Button>
    </nav>}
  </section>
}
