import { useEffect, useRef } from 'react'
import type { SavedVideo } from './types'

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
      {recovery ? 'CHƯA LƯU — chỉ còn trong bộ nhớ, tải ngay' : 'Đã lưu cục bộ · Chưa đồng bộ cloud'}
      {video.outcome !== 'complete' && ' · Phiên bị gián đoạn / dữ liệu cần kiểm tra'}
    </p>
    <video ref={playerRef} controls playsInline preload="metadata" className="w-full rounded-lg bg-black" aria-label={`Xem video ${video.code}`} />
    <dl className="my-3 grid grid-cols-2 gap-2 text-sm">
      <div><dt>Mã vận đơn</dt><dd className="break-all font-semibold">{video.code}</dd></div>
      <div><dt>Ngày, giờ ghi hình</dt><dd>{new Date(video.startedAt).toLocaleString('vi-VN')}</dd></div>
      <div><dt>Mã nhân viên</dt><dd>{video.employeeCode} (demo)</dd></div>
      <div><dt>Thời lượng</dt><dd>{(video.durationMs / 1000).toFixed(1)} giây</dd></div>
    </dl>
    <a ref={downloadRef} className="inline-block rounded-lg bg-emerald-800 px-4 py-3 text-sm font-semibold text-white" download={`${video.code.replace(/[^A-Za-z0-9_-]/g, '_')}-${video.id}.${extension}`}>Tải video gốc</a>
  </article>
}
export function VideoList({ videos, recovery }: { videos: SavedVideo[]; recovery: SavedVideo[] }) {
  return <section className="mt-8" aria-label="Video đã quay">
    <h2 className="mb-3 text-xl font-semibold">Video trên thiết bị này</h2>
    <p className="mb-4 text-sm text-slate-600">Mã nhân viên DEMO-NV01 là dữ liệu demo, chưa có đăng nhập. Lưu trữ trình duyệt không vĩnh viễn; tải các file cần giữ. Không đóng trang khi đang quay hoặc đang lưu.</p>
    {!videos.length && !recovery.length && <p className="text-sm text-slate-600">Chưa có video.</p>}
    <div className="grid gap-4 md:grid-cols-2">
      {recovery.map((video) => <VideoCard key={video.id} video={video} recovery />)}
      {videos.map((video) => <VideoCard key={video.id} video={video} recovery={false} />)}
    </div>
  </section>
}
