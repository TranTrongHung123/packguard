import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/button'
import { Pagination, SearchField, StatusFilters } from '../../components/list-tools'
import type { Shipment } from '../../lib/supabase'
import { useProfile } from '../auth/auth-context'
import { useShipments } from './use-shipments'

const labels: Record<string, string> = { pending: 'Chờ đóng', completed: 'Đã đóng', interrupted: 'Gián đoạn' }

export function ShipmentList({
  rows,
  error,
  loading,
  reload,
}: {
  rows: Shipment[] | null
  error: string
  loading: boolean
  reload: () => void
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(0)
  const matches = (rows ?? []).filter((row) =>
    row.tracking_code.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const filtered = matches.filter((row) => status === 'all' || row.status === status)
  const current = Math.min(page, Math.max(0, Math.ceil(filtered.length / 12) - 1))
  const options = [
    { key: 'all', label: 'Tất cả', count: matches.length },
    ...Object.entries(labels).map(([key, label]) => ({
      key,
      label,
      count: matches.filter((row) => row.status === key).length,
    })),
  ]
  return (
    <>
      <section className="panel list-panel" aria-label="Danh sách vận đơn của shop">
        <div className="search-bar">
          <SearchField
            value={query}
            update={(value) => {
              setQuery(value)
              setPage(0)
            }}
          />
          <Button variant="outline" size="sm" disabled={loading} onClick={reload}>
            Làm mới
          </Button>
        </div>
        <StatusFilters
          options={options}
          current={status}
          choose={(key) => {
            setStatus(key)
            setPage(0)
          }}
        />
        {error && (
          <p className="auth-alert" role="alert">
            {error}
          </p>
        )}
        {loading && (
          <p className="empty-state" role="status">
            Đang tải danh sách…
          </p>
        )}
        {!loading && !error && !filtered.length && (
          <p className="empty-state">
            {query || status !== 'all'
              ? 'Không có mã phù hợp.'
              : 'Chưa có vận đơn. Nhân viên có thể quét và xác nhận mã mới ngay khi đóng hàng.'}
          </p>
        )}
        {!loading && (
          <ul className="divide-y divide-slate-100">
            {filtered.slice(current * 12, (current + 1) * 12).map((row) => (
              <li key={row.id} className="shipment-row">
                <strong>{row.tracking_code}</strong>
                <span className={`status-pill ${row.status}`}>{labels[row.status]}</span>
              </li>
            ))}
          </ul>
        )}
        <Pagination total={filtered.length} page={current} setPage={setPage} />
      </section>
      <p className="footnote">Video chỉ lưu trên điện thoại sẽ cập nhật trạng thái đơn sau khi đồng bộ.</p>
    </>
  )
}

export function EmployeeShipmentsPage() {
  const profile = useProfile()
  const shipments = useShipments(profile.shop_id)
  return (
    <main className="workspace">
      <div className="page-title-bar">
        <h1>Mã vận đơn</h1>
        <Button asChild size="sm">
          <Link to="/camera">Đóng hàng</Link>
        </Button>
      </div>
      <ShipmentList {...shipments} />
    </main>
  )
}
