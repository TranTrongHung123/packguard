import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/button'
import { useProfile } from '../auth/auth-context'
import { useShipments } from './use-shipments'

const pageSize = 12

export function EmployeeShipmentsPage() {
  const profile = useProfile()
  const { rows, error, loading, reload } = useShipments(profile.shop_id)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const filtered = (rows ?? []).filter((row) => row.tracking_code.toLowerCase().includes(query.trim().toLowerCase()))
  const lastPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1)
  const currentPage = Math.min(page, lastPage)

  return <main className="workspace">
    <div className="page-title-bar">
      <div><h1>Mã vận đơn</h1><p className="subtitle">Danh sách shop đã chuẩn bị cho ca đóng hàng.</p></div>
      <Button variant="secondary" size="sm" disabled={loading} onClick={reload}>Làm mới</Button>
    </div>
    <section className="panel mt-5 space-y-4" aria-label="Danh sách vận đơn của shop">
      <label className="field">Tìm mã vận đơn<input value={query} maxLength={80} placeholder="Nhập mã cần kiểm tra…" onChange={(event) => { setQuery(event.target.value); setPage(0) }} /></label>
      <p className="text-sm text-slate-600" role="status">{loading ? 'Đang tải danh sách…' : `${filtered.length} mã vận đơn`}</p>
      {error && <p className="text-sm text-red-800" role="alert">{error}</p>}
      {!loading && !error && !filtered.length && <p className="py-6 text-center text-sm text-slate-500">{query ? 'Không có mã khớp tìm kiếm.' : 'Shop chưa thêm mã vận đơn.'}</p>}
      <ul className="divide-y divide-slate-100">
        {filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map((row) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <span className="break-all font-mono text-sm font-semibold text-slate-900">{row.tracking_code}</span>
          <span className={`status-pill ${row.status === 'completed' ? 'badge-emerald' : 'badge-amber'}`}>{row.status === 'completed' ? 'Đã xử lý' : row.status === 'interrupted' ? 'Phiên gián đoạn' : 'Chờ xử lý'}</span>
        </li>)}
      </ul>
      {lastPage > 0 && <nav aria-label="Phân trang mã vận đơn" className="flex items-center justify-between gap-2">
        <Button variant="outline" size="sm" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Trang trước</Button>
        <span className="text-xs text-slate-600">{currentPage + 1} / {lastPage + 1}</span>
        <Button variant="outline" size="sm" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Trang sau</Button>
      </nav>}
    </section>
    <p className="mt-4 text-xs leading-5 text-slate-500">Trạng thái theo dữ liệu đã gửi lên hệ thống; phiên chỉ lưu trên điện thoại có thể chưa cập nhật ở đây. Nhờ chủ shop thêm mã nếu chưa có trong danh sách.</p>
    <Button asChild className="mt-5"><Link to="/camera">Đến màn hình đóng hàng</Link></Button>
  </main>
}
