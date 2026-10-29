import { useEffect, useState, useRef, type FormEvent } from 'react'
import { backend } from '../../lib/supabase'
import type { Tables } from '../../lib/database.types'
import { useProfile } from '../auth/auth-context'
import { Button } from '../../components/ui/button'
import { videoBucket } from '../sync/supabase-cloud'

type SessionRow = Tables<'packing_sessions'> & { shipments: { tracking_code: string }; videos: Tables<'videos'>[] }
const labels: Record<string, string> = { pending: 'Chờ đồng bộ', uploading: 'Đang tải', synced: 'Đã đồng bộ', error: 'Đồng bộ lỗi' }
const pageSize = 30
export function Dashboard() {
  const profile = useProfile()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(0)
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState<{ rows: SessionRow[]; total: number; counts: Record<string, number>; loading: boolean; error: string }>({ rows: [], total: 0, counts: {}, loading: true, error: '' })
  const [selected, setSelected] = useState<SessionRow | null>(null)
  useEffect(() => {
    let cancelled = false
    async function load() {
      setState((s) => ({ ...s, loading: true, error: '' }))
      let request = backend().from('packing_sessions').select('*, shipments!inner(tracking_code), videos(*)', { count: 'exact' })
        .eq('shop_id', profile.shop_id).order('started_at', { ascending: false }).order('id').range(page * pageSize, (page + 1) * pageSize - 1)
      if (filter) request = request.eq('shipments.tracking_code', filter)
      const [result, ...counts] = await Promise.all([request, ...['pending', 'uploading', 'synced', 'error'].map((status) =>
        backend().from('videos').select('id', { count: 'exact', head: true }).eq('shop_id', profile.shop_id).eq('sync_status', status))])
      if (cancelled) return
      const error = result.error || counts.find((c) => c.error)?.error
      setState({ rows: (result.data ?? []) as SessionRow[], total: result.count ?? 0,
        counts: Object.fromEntries(['pending', 'uploading', 'synced', 'error'].map((key, index) => [key, counts[index].count ?? 0])), loading: false,
        error: error ? 'Không tải được danh sách. Kiểm tra kết nối rồi thử lại.' : '' })
    }
    void load().catch(() => { if (!cancelled) setState((s) => ({ ...s, loading: false, error: 'Không kết nối được máy chủ.' })) })
    return () => { cancelled = true }
  }, [profile.shop_id, filter, page, revision])
  return <main className="workspace">
    <p className="eyebrow">KHU VỰC CHỦ SHOP</p><h1>Video đóng hàng</h1><p className="intro">Tra cứu các phiên quay và tải video gốc của shop.</p>
    <div className="stats-grid">
      <div className="panel"><strong>{Object.values(state.counts).reduce((sum, n) => sum + n, 0)}</strong><span>Tổng số phiên</span></div>
      <div className="panel"><strong>{state.counts.synced ?? 0}</strong><span>Đã đồng bộ</span></div>
      <div className="panel"><strong>{(state.counts.pending ?? 0) + (state.counts.uploading ?? 0)}</strong><span>Chờ / đang đồng bộ</span></div>
      <div className="panel"><strong>{state.counts.error ?? 0}</strong><span>Cần thử lại</span></div>
    </div>
    <p className="my-4 text-xs text-slate-500">Số liệu chỉ gồm metadata đã đến máy chủ. Video chưa kết nối mạng vẫn nằm trên điện thoại nhân viên; trạng thái “đang tải” có thể chưa cập nhật nếu điện thoại mất mạng.</p>
    <form className="search-bar" onSubmit={(e: FormEvent) => { e.preventDefault(); setFilter(query.trim()); setPage(0); setRevision((n) => n + 1) }}>
      <label className="field flex-1">Mã vận đơn<input value={query} onChange={(e) => setQuery(e.target.value)} maxLength={80} placeholder="Nhập chính xác mã vận đơn" /></label>
      <Button disabled={state.loading}>Tìm kiếm</Button><Button type="button" variant="outline" onClick={() => { setFilter(''); setQuery(''); setPage(0); setRevision((n) => n + 1) }}>Làm mới</Button>
    </form>
    {state.error && <p role="alert" className="my-4 text-red-800">{state.error}</p>}
    <p className="my-4 text-sm" role="status">{state.loading ? 'Đang tải…' : `${state.total} phiên${filter ? ` cho ${filter}` : ''}`}</p>
    <div className="session-grid">
      {state.rows.map((row) => <article key={row.id} className="panel">
        <p className="mb-3 text-xs font-semibold text-emerald-800">{labels[row.videos[0]?.sync_status ?? 'pending']}{row.outcome !== 'complete' && ' · Phiên gián đoạn'}</p>
        <VideoDetails row={row} />
        <Button className="mt-4" disabled={row.videos[0]?.sync_status !== 'synced'} onClick={() => setSelected(row)}>Xem / tải video</Button>
      </article>)}
    </div>
    {!state.loading && !state.error && !state.rows.length && <div className="panel">Chưa có phiên quay phù hợp.</div>}
    <div className="mt-5 flex items-center gap-4"><Button variant="outline" disabled={page === 0 || state.loading} onClick={() => setPage((p) => p - 1)}>Trước</Button><span>Trang {page + 1}</span><Button variant="outline" disabled={(page + 1) * pageSize >= state.total || state.loading} onClick={() => setPage((p) => p + 1)}>Sau</Button></div>
    {selected && <CloudPlayer key={selected.id} row={selected} onClose={() => setSelected(null)} />}
  </main>
}
function VideoDetails({ row }: { row: SessionRow }) {
  return <dl className="video-details">
    <div><dt>Mã vận đơn</dt><dd>{row.shipments.tracking_code}</dd></div>
    <div><dt>Ngày, giờ ghi hình</dt><dd>{new Date(row.started_at).toLocaleString('vi-VN')}</dd></div>
    <div><dt>Mã nhân viên</dt><dd>{row.employee_code}</dd></div>
    <div><dt>Thời lượng</dt><dd>{(row.duration_ms / 1000).toFixed(1)} giây</dd></div>
  </dl>
}
function CloudPlayer({ row, onClose }: { row: SessionRow; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [url, setUrl] = useState('')
  const [download, setDownload] = useState('')
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => { dialog.current?.showModal() }, [])
  useEffect(() => {
    let cancelled = false
    async function sign() {
      const path = row.videos[0].object_path
      const name = `${row.shipments.tracking_code}-${row.id}.${path.endsWith('.mp4') ? 'mp4' : 'webm'}`
      const [play, save] = await Promise.all([
        backend().storage.from(videoBucket).createSignedUrl(path, 900),
        backend().storage.from(videoBucket).createSignedUrl(path, 900, { download: name }),
      ])
      if (cancelled) return
      if (play.error || save.error) { setError('Không cấp được quyền xem video. Kiểm tra quyền truy cập rồi thử lại.'); setUrl(''); setDownload(''); return }
      setUrl(play.data.signedUrl); setDownload(save.data.signedUrl); setError('')
    }
    void sign().catch(() => { if (!cancelled) setError('Không kết nối được kho video.') })
    return () => { cancelled = true }
  }, [row, revision])
  return <dialog ref={dialog} className="player-dialog" onCancel={onClose} onClose={onClose} aria-label={`Video ${row.shipments.tracking_code}`}>
    <div className="mb-4 flex items-center justify-between gap-3"><h2>Video đóng hàng</h2><Button variant="outline" onClick={onClose}>Đóng</Button></div>
    {url && <video src={url} controls playsInline preload="metadata" className="w-full rounded-lg bg-black" onError={() => setError('Video chưa phát được hoặc liên kết đã hết hạn. Thử cấp lại liên kết.')} />}
    <VideoDetails row={row} />
    {error && <p role="alert" className="my-3 text-red-800">{error}</p>}
    <div className="mt-4 flex flex-wrap gap-3">{download && <a href={download} className="download-link" referrerPolicy="no-referrer">Tải video gốc</a>}<Button variant="outline" onClick={() => setRevision((n) => n + 1)}>Cấp lại liên kết</Button></div>
    <p className="mt-3 text-xs text-slate-500">Liên kết có hiệu lực 15 phút. Không chia sẻ liên kết nếu người nhận chưa được phép xem.</p>
  </dialog>
}
