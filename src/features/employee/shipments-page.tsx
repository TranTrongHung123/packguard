import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { recordingsByCode, shipmentBadge, shipmentLabels } from './recording-links'
import { useEmployeeVideos } from './use-employee-videos'
import { Pagination, RefreshButton, SearchField, StatusFilters } from '../../components/list-tools'
import type { Shipment } from '../../lib/supabase'
import { useProfile } from '../auth/auth-context'
import { useShipments } from './use-shipments'

export function ShipmentList({
  rows,
  error,
  loading,
  reload,
  recordings,
}: {
  recordings?: ReturnType<typeof recordingsByCode>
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
  const awaitingSync =
    recordings &&
    rows?.some((row) => row.status === 'pending' && recordings.get(row.tracking_code)?.outcome === 'complete')
  const options = [
    { key: 'all', label: 'Tất cả', count: matches.length },
    ...Object.entries(shipmentLabels).map(([key, label]) => ({
      key,
      label: key === 'pending' && awaitingSync ? 'Đang chờ' : label,
      count: matches.filter((row) => row.status === key).length,
    })),
  ]
  return (
    <section className="panel list-panel" aria-label="Danh sách vận đơn của shop">
      <div className="search-bar">
        <SearchField
          value={query}
          update={(value) => {
            setQuery(value)
            setPage(0)
          }}
        />
        <RefreshButton disabled={loading} reload={reload} />
      </div>
      {(matches.length > 0 || status !== 'all') && (
        <StatusFilters
          options={options}
          current={status}
          choose={(key) => {
            setStatus(key)
            setPage(0)
          }}
        />
      )}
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
          {query.trim() || status !== 'all' ? 'Không có mã phù hợp.' : 'Chưa có mã vận đơn.'}
        </p>
      )}
      {!loading && filtered.length > 0 && (
        <ul className="divide-y divide-rule">
          {filtered.slice(current * 12, (current + 1) * 12).map((row) => {
            const code = row.tracking_code
            const local = recordings?.get(code)
            const badge = shipmentBadge(row.status, local)
            return (
              <li key={row.id} className="shipment-row">
                {local ? (
                  <Link
                    className="shipment-video"
                    to="/videos"
                    state={{ shipmentCode: code }}
                    aria-label={`Xem video của đơn ${code}`}
                  >
                    <strong>{code}</strong>
                    <span>
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                        <path d="M3 2v12l11-6Z" />
                      </svg>
                      Xem video
                    </span>
                  </Link>
                ) : (
                  <strong>{code}</strong>
                )}
                <span className={`status-pill ${badge.tone}`}>{badge.label}</span>
              </li>
            )
          })}
        </ul>
      )}
      {!loading && <Pagination total={filtered.length} page={current} setPage={setPage} />}
    </section>
  )
}

export function EmployeeShipmentsPage() {
  const profile = useProfile()
  const shipments = useShipments(profile.shop_id)
  const { stored } = useEmployeeVideos()
  const recordings = useMemo(() => recordingsByCode(stored ?? []), [stored])
  return <ShipmentList {...shipments} recordings={recordings} />
}
