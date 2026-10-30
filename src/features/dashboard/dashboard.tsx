import { useEffect, useState, useRef, type FormEvent } from 'react'
import { backend } from '../../lib/supabase'
import type { Tables } from '../../lib/database.types'
import { useProfile } from '../auth/auth-context'
import { Button } from '../../components/ui/button'
import { videoBucket } from '../sync/supabase-cloud'

type SessionRow = Tables<'packing_sessions'> & {
  shipments: { tracking_code: string }
  videos: Tables<'videos'>[]
}

const labels: Record<string, string> = {
  pending: 'Chờ đồng bộ',
  uploading: 'Đang tải lên',
  synced: 'Đã đồng bộ',
  error: 'Đồng bộ lỗi',
}

const badgeStyles: Record<string, string> = {
  pending: 'badge-amber',
  uploading: 'badge-amber',
  synced: 'badge-emerald',
  error: 'badge-red',
}

const pageSize = 30

function formatDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.round(durationMs / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':')
}

function RefreshIcon({ spinning = false }: { spinning?: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      className={spinning ? 'animate-spin' : ''}
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <polyline points="21 3 21 9 15 9" />
    </svg>
  )
}

function PlayIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5.14v13.72a1 1 0 0 0 1.55.83l10.29-6.86a1 1 0 0 0 0-1.66L9.55 4.31A1 1 0 0 0 8 5.14Z" />
    </svg>
  )
}

export function Dashboard() {
  const profile = useProfile()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(0)
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState<{
    rows: SessionRow[]
    total: number
    counts: Record<string, number>
    loading: boolean
    error: string
  }>({ rows: [], total: 0, counts: {}, loading: true, error: '' })
  const [selected, setSelected] = useState<SessionRow | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      setState((s) => ({ ...s, loading: true, error: '' }))
      let request = backend()
        .from('packing_sessions')
        .select('*, shipments!inner(tracking_code), videos(*)', { count: 'exact' })
        .eq('shop_id', profile.shop_id)
        .order('started_at', { ascending: false })
        .order('id')
        .range(page * pageSize, (page + 1) * pageSize - 1)
      if (filter) request = request.eq('shipments.tracking_code', filter)
      const [result, ...counts] = await Promise.all([
        request,
        ...['pending', 'uploading', 'synced', 'error'].map((status) =>
          backend()
            .from('videos')
            .select('id', { count: 'exact', head: true })
            .eq('shop_id', profile.shop_id)
            .eq('sync_status', status),
        ),
      ])
      if (cancelled) return
      const error = result.error || counts.find((c) => c.error)?.error
      setState({
        rows: (result.data ?? []) as SessionRow[],
        total: result.count ?? 0,
        counts: Object.fromEntries(
          ['pending', 'uploading', 'synced', 'error'].map((key, index) => [
            key,
            counts[index].count ?? 0,
          ]),
        ),
        loading: false,
        error: error ? 'Không tải được danh sách. Kiểm tra kết nối rồi thử lại.' : '',
      })
    }
    void load().catch(() => {
      if (!cancelled)
        setState((s) => ({ ...s, loading: false, error: 'Không kết nối được máy chủ.' }))
    })
    return () => {
      cancelled = true
    }
  }, [profile.shop_id, filter, page, revision])

  const totalSessions = Object.values(state.counts).reduce((sum, n) => sum + n, 0)

  return (
    <main className="workspace">
      <div className="page-title-bar">
        <div>
          <h1>Tra cứu video đóng hàng</h1>
          <p className="subtitle">
            Tìm kiếm theo mã vận đơn, phát lại quá trình đóng gói và tải video đối soát.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={state.loading}
          onClick={() => setRevision((n) => n + 1)}
        >
          <RefreshIcon spinning={state.loading} />
          <span>Làm mới</span>
        </Button>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <span className="stat-label">Tổng phiên quay</span>
          <strong className="stat-value">{totalSessions}</strong>
        </div>
        <div className="stat-card stat-card-emerald">
          <span className="stat-label">Đã đồng bộ</span>
          <strong className="stat-value text-emerald-800">{state.counts.synced ?? 0}</strong>
        </div>
        <div className="stat-card stat-card-amber">
          <span className="stat-label">Chờ / đang tải</span>
          <strong className="stat-value text-amber-700">
            {(state.counts.pending ?? 0) + (state.counts.uploading ?? 0)}
          </strong>
        </div>
        <div className="stat-card stat-card-red">
          <span className="stat-label">Đồng bộ lỗi</span>
          <strong className="stat-value text-red-700">{state.counts.error ?? 0}</strong>
        </div>
      </div>

      <section className="panel mt-4">
        <form
          className="search-bar"
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            setFilter(query.trim())
            setPage(0)
            setRevision((n) => n + 1)
          }}
        >
          <label className="field flex-1">
            <span>Tìm theo mã vận đơn</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={80}
              placeholder="Nhập mã vận đơn cần tra cứu (ví dụ: SPX001)…"
            />
          </label>
          <div className="search-actions">
            <Button className="flex-1 sm:flex-none" disabled={state.loading}>
              Tìm kiếm
            </Button>
            {filter && (
              <Button
                type="button"
                variant="outline"
                className="flex-1 sm:flex-none"
                onClick={() => {
                  setFilter('')
                  setQuery('')
                  setPage(0)
                  setRevision((n) => n + 1)
                }}
              >
                Bỏ lọc
              </Button>
            )}
          </div>
        </form>
        <p className="mt-2.5 text-xs text-slate-500">
          Lưu ý: Các video đang nằm trên điện thoại nhân viên chưa có kết nối mạng sẽ xuất hiện sau khi thiết bị đồng bộ.
        </p>
      </section>

      {state.error && (
        <p role="alert" className="my-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
          {state.error}
        </p>
      )}

      <div className="mt-5 mb-3 flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-800">
          {filter ? `Kết quả cho mã "${filter}"` : 'Phiên đóng gói gần đây'}
        </h2>
        <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-xs font-semibold text-slate-700" role="status">
          {state.loading ? 'Đang tải…' : `${state.total} phiên`}
        </span>
      </div>

      <div className="session-grid">
        {state.rows.map((row) => {
          const syncStatus = row.videos[0]?.sync_status ?? 'pending'
          const isSynced = syncStatus === 'synced'
          return (
            <article key={row.id} className="panel session-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`status-pill ${badgeStyles[syncStatus] ?? 'badge-slate'}`}>
                    {labels[syncStatus] ?? syncStatus}
                  </span>
                  {row.outcome !== 'complete' && (
                    <span className="status-pill badge-red">Phiên gián đoạn</span>
                  )}
                </div>
                <Button
                  variant={isSynced ? 'default' : 'outline'}
                  size="sm"
                  disabled={!isSynced}
                  onClick={() => setSelected(row)}
                >
                  {isSynced ? (
                    <>
                      <PlayIcon />
                      <span>Xem / tải video</span>
                    </>
                  ) : (
                    <span>Chờ đồng bộ</span>
                  )}
                </Button>
              </div>
              <VideoDetails row={row} />
            </article>
          )
        })}
      </div>

      {!state.loading && !state.error && !state.rows.length && (
        <div className="panel empty-state">
          <p className="font-medium text-slate-700">Chưa có phiên ghi hình nào phù hợp.</p>
          <p className="mt-1 text-xs text-slate-500">
            {filter
              ? `Không tìm thấy video đóng hàng với mã vận đơn "${filter}".`
              : 'Video sẽ tự động hiển thị tại đây sau khi nhân viên quét mã đóng hàng.'}
          </p>
        </div>
      )}

      {state.total > pageSize && (
        <div className="mt-6 flex items-center justify-between gap-4 sm:justify-center">
          <Button
            variant="outline"
            size="sm"
            disabled={page === 0 || state.loading}
            onClick={() => setPage((p) => p - 1)}
          >
            Trang trước
          </Button>
          <span className="text-xs font-semibold text-slate-600">
            Trang {page + 1} / {Math.max(1, Math.ceil(state.total / pageSize))}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={(page + 1) * pageSize >= state.total || state.loading}
            onClick={() => setPage((p) => p + 1)}
          >
            Trang sau
          </Button>
        </div>
      )}

      {selected && (
        <CloudPlayer key={selected.id} row={selected} onClose={() => setSelected(null)} />
      )}
    </main>
  )
}

function VideoDetails({ row }: { row: SessionRow }) {
  return (
    <dl className="video-details">
      <div>
        <dt>Mã vận đơn</dt>
        <dd className="font-mono font-semibold text-emerald-950">{row.shipments.tracking_code}</dd>
      </div>
      <div>
        <dt>Ngày, giờ ghi hình</dt>
        <dd>{new Date(row.started_at).toLocaleString('vi-VN')}</dd>
      </div>
      <div>
        <dt>Mã nhân viên</dt>
        <dd className="font-medium">{row.employee_code}</dd>
      </div>
      <div>
        <dt>Thời lượng</dt>
        <dd className="font-mono">{formatDuration(row.duration_ms)}</dd>
      </div>
    </dl>
  )
}

function CloudPlayer({ row, onClose }: { row: SessionRow; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [url, setUrl] = useState('')
  const [download, setDownload] = useState('')
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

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
      if (play.error || save.error) {
        setError('Không cấp được quyền xem video. Kiểm tra quyền truy cập rồi thử lại.')
        setUrl('')
        setDownload('')
        return
      }
      setUrl(play.data.signedUrl)
      setDownload(save.data.signedUrl)
      setError('')
    }
    void sign().catch(() => {
      if (!cancelled) setError('Không kết nối được kho video.')
    })
    return () => {
      cancelled = true
    }
  }, [row, revision])

  return (
    <dialog
      ref={dialog}
      className="player-dialog"
      onCancel={onClose}
      onClose={onClose}
      aria-label={`Video ${row.shipments.tracking_code}`}
    >
      <div className="mb-3.5 flex items-center justify-between gap-3">
        <h2>Chi tiết video đóng hàng</h2>
        <Button variant="outline" size="sm" onClick={onClose}>
          Đóng
        </Button>
      </div>
      {url && (
        <video
          src={url}
          controls
          playsInline
          preload="metadata"
          className="w-full rounded-xl bg-black"
          onError={() =>
            setError('Video chưa phát được hoặc liên kết đã hết hạn. Thử cấp lại liên kết.')
          }
        />
      )}
      <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
        <VideoDetails row={row} />
      </div>
      {error && (
        <p role="alert" className="my-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2.5">
        {download && (
          <a
            href={download}
            className="download-link flex-1 text-center sm:flex-none"
            referrerPolicy="no-referrer"
          >
            Tải video gốc về máy
          </a>
        )}
        <Button
          variant="secondary"
          className="flex-1 sm:flex-none"
          onClick={() => setRevision((n) => n + 1)}
        >
          <RefreshIcon />
          <span>Cấp lại liên kết</span>
        </Button>
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Liên kết phát và tải có hiệu lực 15 phút.
      </p>
    </dialog>
  )
}
