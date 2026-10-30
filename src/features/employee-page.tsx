import { useEffect, useMemo, useState } from 'react'
import CameraPage from '../App'
import { backend, type Shipment } from '../lib/supabase'
import { useProfile } from './auth/auth-context'
import { Button } from '../components/ui/button'

export function EmployeePage({ onBusy }: { onBusy: (busy: boolean) => void }) {
  const profile = useProfile()
  const identity = useMemo(
    () => ({ shopId: profile.shop_id, userId: profile.id, employeeCode: profile.employee_code }),
    [profile.id, profile.shop_id, profile.employee_code],
  )
  const [rows, setRows] = useState<Shipment[] | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let cancelled = false
    async function load() {
      const result: Shipment[] = []
      for (let from = 0; ; from += 500) {
        const { data, error } = await backend()
          .from('shipments')
          .select('*')
          .eq('shop_id', profile.shop_id)
          .order('id')
          .range(from, from + 499)
        if (error) throw error
        result.push(...data)
        if (data.length < 500) break
      }
      if (!cancelled) {
        setRows(result)
        setError('')
      }
    }
    void load().catch(() => {
      if (!cancelled)
        setError('Không tải được danh sách mã vận đơn. Kiểm tra kết nối mạng và thử lại.')
    })
    return () => {
      cancelled = true
    }
  }, [profile.shop_id, revision])

  const allowed = useMemo(() => rows?.map((r) => r.tracking_code) ?? [], [rows])
  const completed = useMemo(
    () => rows?.filter((r) => r.status !== 'pending').map((r) => r.tracking_code) ?? [],
    [rows],
  )

  if (error || rows === null || !rows.length) {
    return (
      <main className="workspace">
        <div className="panel empty-state max-w-lg mx-auto my-8 space-y-4">
          <h1 className="text-xl font-bold text-slate-900">Ca đóng hàng</h1>
          <p className="text-sm text-slate-600" role="status">
            {error ||
              (rows === null
                ? 'Đang tải danh sách mã vận đơn của shop…'
                : 'Shop chưa có mã vận đơn cần đóng gói. Nhờ chủ shop thêm mã vận đơn trước khi bắt đầu.')}
          </p>
          <Button variant="secondary" onClick={() => setRevision((n) => n + 1)}>
            Tải lại danh sách
          </Button>
        </div>
      </main>
    )
  }

  return <CameraPage allowed={allowed} completed={completed} identity={identity} onBusy={onBusy} />
}
