import { useEffect, useState } from 'react'
import { backend } from '../../lib/supabase'
import type { Tables } from '../../lib/database.types'
import { useProfile } from '../auth/auth-context'
import { Button } from '../../components/ui/button'
import { videoBucket } from '../sync/supabase-cloud'

import { Pagination, SearchField, StatusFilters } from '../../components/list-tools'
import { VideoDialog, VideoRow, VideoTable } from '../recording/video-browser'
import { isShipmentCode } from '../employee/shipment-code'

type SessionRow = Tables<'packing_sessions'> & {
  shipments: { tracking_code: string }
  videos: Pick<Tables<'videos'>, 'object_path' | 'sync_status'>[]
}
const groups = [
  { key: 'synced', label: 'Đã đồng bộ', values: ['synced'] },
  { key: 'waiting', label: 'Chờ / đang tải', values: ['pending', 'uploading'] },
  { key: 'error', label: 'Lỗi', values: ['error'] },
]
function details(row: SessionRow) {
  return {
    code: row.shipments.tracking_code,
    employeeCode: row.employee_code,
    startedAt: row.started_at,
    durationMs: row.duration_ms,
    outcome: row.outcome,
  }
}

export function Dashboard() {
  const { shop_id } = useProfile()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(0)
  const [revision, setRevision] = useState(0)
  const [selected, setSelected] = useState<SessionRow | null>(null)
  const [state, setState] = useState<{
    rows: SessionRow[]
    total: number
    counts: number[]
    loading: boolean
    error: string
  }>({ rows: [], total: 0, counts: [], loading: true, error: '' })
  const invalid = Boolean(query.trim()) && !isShipmentCode(query.trim())

  useEffect(() => {
    let cancelled = false
    async function load() {
      setState((s) => ({ ...s, loading: true, error: '' }))
      const request = (values?: string[], head = false) => {
        let q = backend()
          .from('packing_sessions')
          .select('*, shipments!inner(tracking_code), videos!inner(object_path,sync_status)', {
            count: 'exact',
            head,
          })
          .eq('shop_id', shop_id)
        if (filter) q = q.ilike('shipments.tracking_code', '%' + filter.replaceAll('_', '\\_') + '%')
        if (values) q = q.in('videos.sync_status', values)
        return q
      }
      const result = await Promise.all([
        request(groups.find((g) => g.key === status)?.values)
          .order('started_at', { ascending: false })
          .order('id')
          .range(page * 12, page * 12 + 11),
        ...groups.map((group) => request(group.values, true)),
      ])
      if (cancelled) return
      if (result.some((r) => r.error)) throw new Error()
      const [list, ...counts] = result
      const total = list.count ?? 0
      if (page && page * 12 >= total) {
        setPage(0)
        return
      }
      const rows = (list.data ?? []).map((row) => ({
        ...row,
        videos: Array.isArray(row.videos) ? row.videos : [row.videos],
      }))
      setState({ rows, total, counts: counts.map((r) => r.count ?? 0), loading: false, error: '' })
    }
    void load().catch(() => {
      if (!cancelled)
        setState({
          rows: [],
          total: 0,
          counts: [],
          loading: false,
          error: 'Chưa tải được video. Kiểm tra mạng rồi bấm Làm mới.',
        })
    })
    return () => {
      cancelled = true
    }
  }, [shop_id, filter, status, page, revision])

  const options = [
    {
      key: 'all',
      label: 'Tất cả',
      count: state.counts.length ? state.counts.reduce((a, b) => a + b, 0) : undefined,
    },
    ...groups.map(({ key, label }, i) => ({ key, label, count: state.counts[i] })),
  ]
  function search(value: string) {
    setFilter(value.trim())
    setPage(0)
    setRevision((n) => n + 1)
  }
  return (
    <main className="workspace">
      <div className="page-title-bar">
        <h1>Video đóng hàng</h1>
        <Button
          variant="outline"
          size="sm"
          disabled={state.loading}
          onClick={() => setRevision((n) => n + 1)}
        >
          Làm mới
        </Button>
      </div>
      <section className="panel list-panel">
        <form
          className="search-bar"
          onSubmit={(event) => {
            event.preventDefault()
            if (!invalid) search(query)
          }}
        >
          <SearchField
            value={query}
            update={(value) => {
              setQuery(value)
              if (!value && filter) search('')
            }}
          />
          <Button disabled={invalid}>Tìm kiếm</Button>
        </form>
        {invalid && (
          <p className="auth-alert" role="alert">
            Chỉ nhập chữ không dấu, số, dấu - hoặc _.
          </p>
        )}
        <StatusFilters
          options={options}
          current={status}
          choose={(value) => {
            setPage(0)
            setStatus(value)
          }}
        />
        {filter && (
          <div className="active-filter">
            <span>Kết quả cho “{filter}”</span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setQuery('')
                search('')
              }}
            >
              Bỏ lọc
            </Button>
          </div>
        )}
        {state.error && (
          <p role="alert" className="auth-alert">
            {state.error}
          </p>
        )}
        {state.loading && (
          <p role="status" className="empty-state">
            Đang tải video…
          </p>
        )}
        {!state.loading &&
          !state.error &&
          (!state.rows.length ? (
            <p className="empty-state">
              {filter || status !== 'all' ? 'Không có video phù hợp.' : 'Chưa có video đóng hàng.'}
            </p>
          ) : (
            <VideoTable>
              {state.rows.map((row) => {
                const sync = row.videos[0]?.sync_status
                return (
                  <VideoRow
                    key={row.id}
                    video={details(row)}
                    status={sync}
                    open={sync === 'synced' ? () => setSelected(row) : undefined}
                  />
                )
              })}
            </VideoTable>
          ))}
        <Pagination page={page} total={state.total} setPage={setPage} />
      </section>
      <p className="footnote">
        Video lưu trên điện thoại khi mất mạng sẽ xuất hiện sau khi thiết bị kết nối và đồng bộ.
      </p>
      {selected && <CloudPlayer row={selected} onClose={() => setSelected(null)} />}
    </main>
  )
}

function CloudPlayer({ row, onClose }: { row: SessionRow; onClose: () => void }) {
  const [url, setUrl] = useState('')
  const [download, setDownload] = useState('')
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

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
    <VideoDialog
      video={details(row)}
      onClose={onClose}
      actions={
        <>
          {download && (
            <Button asChild>
              <a href={download} referrerPolicy="no-referrer">
                Tải video gốc
              </a>
            </Button>
          )}
          {error && (
            <Button
              variant="outline"
              onClick={() => {
                setError('')
                setUrl('')
                setDownload('')
                setRevision((n) => n + 1)
              }}
            >
              Thử lại
            </Button>
          )}
        </>
      }
    >
      {url && (
        <video
          src={url}
          controls
          playsInline
          preload="metadata"
          onError={() => setError('Không phát được video. Thử lại để làm mới liên kết.')}
        />
      )}
      {!url && !error && <p role="status">Đang mở video…</p>}
      {error && (
        <p className="auth-alert" role="alert">
          {error}
        </p>
      )}
    </VideoDialog>
  )
}
