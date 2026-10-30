import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { backend, type Shipment } from '../../lib/supabase'
import { useProfile } from '../auth/auth-context'
import { Button } from '../../components/ui/button'

const statusLabels: Record<string, string> = {
  pending: 'Chờ đóng gói',
  completed: 'Đã đóng gói',
  interrupted: 'Gián đoạn',
}

const statusClasses: Record<string, string> = {
  pending: 'badge-amber',
  completed: 'badge-emerald',
  interrupted: 'badge-red',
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

export function ShopSettings() {
  const profile = useProfile()
  const [codes, setCodes] = useState('')
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)
  const [busy, setBusy] = useState(false)

  const [shipments, setShipments] = useState<Shipment[]>([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [revision, setRevision] = useState(0)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setListError('')
      const rows: Shipment[] = []
      for (let start = 0; ; start += 500) {
        const { data, error } = await backend()
          .from('shipments')
          .select('*')
          .eq('shop_id', profile.shop_id)
          .order('created_at', { ascending: false })
          .range(start, start + 499)
        if (error) throw error
        rows.push(...data)
        if (data.length < 500) break
      }
      if (!cancelled) {
        setShipments(rows)
        setLoading(false)
      }
    }
    void load().catch(() => {
      if (!cancelled) {
        setListError('Không tải được danh sách mã vận đơn. Kiểm tra kết nối mạng và thử lại.')
        setLoading(false)
      }
    })
    return () => {
      cancelled = true
    }
  }, [profile.shop_id, revision])

  const parsedLines = useMemo(
    () => [...new Set(codes.split(/\r?\n/).map((v) => v.trim()).filter(Boolean))],
    [codes],
  )

  const counts = useMemo(() => {
    return {
      total: shipments.length,
      pending: shipments.filter((s) => s.status === 'pending').length,
      completed: shipments.filter((s) => s.status === 'completed').length,
      interrupted: shipments.filter((s) => s.status === 'interrupted').length,
    }
  }, [shipments])

  const filteredShipments = useMemo(() => {
    const q = search.trim().toLowerCase()
    return shipments.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false
      if (q && !item.tracking_code.toLowerCase().includes(q)) return false
      return true
    })
  }, [shipments, search, statusFilter])

  async function importCodes(event: FormEvent) {
    event.preventDefault()
    if (
      !parsedLines.length ||
      parsedLines.length > 100 ||
      parsedLines.some((c) => !/^[A-Za-z0-9_-]{1,80}$/.test(c))
    ) {
      setIsError(true)
      setMessage('Nhập 1–100 mã, mỗi dòng một mã, chỉ dùng chữ, số, gạch ngang (-) hoặc gạch dưới (_), tối đa 80 ký tự.')
      return
    }
    setBusy(true)
    setIsError(false)
    setMessage('')
    try {
      const { data, error: lookupError } = await backend()
        .from('shipments')
        .select('tracking_code')
        .eq('shop_id', profile.shop_id)
        .in('tracking_code', parsedLines)
      if (lookupError) throw lookupError
      const existing = new Set(data.map((s) => s.tracking_code))
      const fresh = parsedLines.filter((c) => !existing.has(c))
      if (fresh.length) {
        const { error } = await backend()
          .from('shipments')
          .insert(fresh.map((tracking_code) => ({ shop_id: profile.shop_id, tracking_code })))
        if (error) throw error
      }
      setIsError(false)
      setMessage(`Đã thêm ${fresh.length} mã mới; ${parsedLines.length - fresh.length} mã đã tồn tại được giữ nguyên.`)
      setCodes('')
      setRevision((n) => n + 1)
    } catch {
      setIsError(true)
      setMessage('Chưa nhập được danh sách. Có thể mã vừa được thêm ở thiết bị khác; thử lại để kiểm tra.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="workspace">
      <div className="page-title-bar">
        <div>
          <h1>Quản lý mã vận đơn</h1>
          <p className="subtitle">
            Cập nhật danh sách mã vận đơn cho ca làm việc và theo dõi trạng thái đóng gói.
          </p>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <span className="stat-label">Tổng mã vận đơn</span>
          <strong className="stat-value">{counts.total}</strong>
        </div>
        <div className="stat-card stat-card-amber">
          <span className="stat-label">Chờ đóng gói</span>
          <strong className="stat-value text-amber-700">{counts.pending}</strong>
        </div>
        <div className="stat-card stat-card-emerald">
          <span className="stat-label">Đã đóng gói</span>
          <strong className="stat-value text-emerald-800">{counts.completed}</strong>
        </div>
        <div className="stat-card stat-card-red">
          <span className="stat-label">Phiên gián đoạn</span>
          <strong className="stat-value text-red-700">{counts.interrupted}</strong>
        </div>
      </div>

      <div className="owner-split-layout mt-5">
        <section className="panel space-y-4">
          <div>
            <h2>Thêm mã vận đơn mới</h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              Nhập hoặc dán danh sách mã vận đơn cần đóng gói (tối đa 100 mã mỗi lần).
            </p>
          </div>
          <form className="space-y-3.5" onSubmit={(e) => { void importCodes(e) }}>
            <label className="field">
              <span className="flex items-center justify-between">
                <span>Danh sách mã (mỗi dòng 1 mã)</span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                  {parsedLines.length} / 100 mã
                </span>
              </span>
              <textarea
                rows={7}
                value={codes}
                onChange={(e) => setCodes(e.target.value)}
                placeholder={'SPXVN001\nSPXVN002\nSPXVN003'}
                required
                disabled={busy}
                className="font-mono text-sm"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button className="flex-1 sm:flex-none" disabled={busy || parsedLines.length === 0}>
                {busy ? 'Đang thêm mã…' : 'Thêm mã vận đơn'}
              </Button>
              {codes && (
                <Button type="button" variant="outline" disabled={busy} onClick={() => setCodes('')}>
                  Xóa trắng
                </Button>
              )}
            </div>
            <p className="text-xs leading-5 text-slate-500">
              Hệ thống chỉ tự động bắt đầu quay khi nhân viên quét mã nằm trong danh sách này.
            </p>
          </form>
          {message && (
            <div
              role="status"
              className={`rounded-xl border p-3 text-sm ${
                isError ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              {message}
            </div>
          )}
        </section>

        <section className="panel space-y-4">
          <div className="card-header-row">
            <div>
              <h2>Danh sách mã trong shop</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Hiển thị {filteredShipments.length} / {shipments.length} mã vận đơn
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={loading || busy}
              onClick={() => setRevision((n) => n + 1)}
            >
              <RefreshIcon spinning={loading} />
              <span>Làm mới</span>
            </Button>
          </div>

          <div className="filter-toolbar">
            <label className="field flex-1">
              <span className="sr-only">Tìm mã vận đơn</span>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm nhanh theo mã vận đơn…"
                maxLength={80}
              />
            </label>
            <div className="filter-pills" role="group" aria-label="Lọc theo trạng thái vận đơn">
              {[
                { key: 'all', label: 'Tất cả' },
                { key: 'pending', label: 'Chờ đóng' },
                { key: 'completed', label: 'Đã đóng' },
                { key: 'interrupted', label: 'Gián đoạn' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`filter-pill ${statusFilter === tab.key ? 'active' : ''}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {listError && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {listError}
            </p>
          )}

          {loading ? (
            <p role="status" className="py-8 text-center text-sm text-slate-500">
              Đang tải danh sách mã vận đơn…
            </p>
          ) : filteredShipments.length === 0 ? (
            <div className="empty-state">
              <p className="font-medium text-slate-700">
                {shipments.length === 0
                  ? 'Chưa có mã vận đơn nào trong shop.'
                  : 'Không tìm thấy mã vận đơn phù hợp.'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {shipments.length === 0
                  ? 'Nhập danh sách mã vận đơn để nhân viên bắt đầu quét mã đóng hàng.'
                  : 'Thử đổi từ khóa tìm kiếm hoặc chọn bộ lọc trạng thái khác.'}
              </p>
            </div>
          ) : (
            <div className="shipment-list-container">
              <ul className="divide-y divide-slate-100">
                {filteredShipments.slice(0, 100).map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-sm font-semibold text-slate-900">
                        {item.tracking_code}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Thêm lúc: {new Date(item.created_at).toLocaleString('vi-VN')}
                      </p>
                    </div>
                    <span className={`status-pill shrink-0 ${statusClasses[item.status] ?? 'badge-slate'}`}>
                      {statusLabels[item.status] ?? item.status}
                    </span>
                  </li>
                ))}
              </ul>
              {filteredShipments.length > 100 && (
                <p className="border-t border-slate-100 pt-3 text-center text-xs text-slate-500">
                  Hiển thị 100 mã mới nhất trong {filteredShipments.length} mã. Dùng ô tìm kiếm để tra cứu mã cụ thể.
                </p>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
