import { useMemo } from 'react'
import CameraPage from '../App'
import { useShipments } from './employee/use-shipments'
import { useProfile } from './auth/auth-context'
import { Button } from '../components/ui/button'

export function EmployeePage({ onBusy }: { onBusy: (busy: boolean) => void }) {
  const profile = useProfile()
  const identity = useMemo(
    () => ({ shopId: profile.shop_id, userId: profile.id, employeeCode: profile.employee_code }),
    [profile.id, profile.shop_id, profile.employee_code],
  )
  const { rows, error, loading, reload } = useShipments(profile.shop_id)

  const allowed = useMemo(() => rows?.map((r) => r.tracking_code) ?? [], [rows])
  const completed = useMemo(
    () => rows?.filter((r) => r.status !== 'pending').map((r) => r.tracking_code) ?? [],
    [rows],
  )

  if (rows === null) {
    return (
      <main className="workspace">
        <div className="panel empty-state max-w-lg mx-auto my-8 space-y-4">
          <h1 className="text-xl font-bold text-slate-900">Ca đóng hàng</h1>
          <p className="text-sm text-slate-600" role="status">
            {error || 'Đang tải danh sách mã vận đơn…'}
          </p>
          {!loading && (
            <Button variant="secondary" onClick={reload}>
              Tải lại danh sách
            </Button>
          )}
        </div>
      </main>
    )
  }

  return (
    <CameraPage
      allowed={allowed}
      completed={completed}
      identity={identity}
      onBusy={onBusy}
      refresh={{ reload, loading, error }}
    />
  )
}
