import { useMemo, type ReactNode } from 'react'
import { EmployeeWorkspace } from './employee/employee-workspace'
import CameraPage from '../App'
import { useShipments } from './employee/use-shipments'
import { useProfile } from './auth/auth-context'
import { Button } from '../components/ui/button'

export function EmployeePage({
  navigation,
  onBusy,
  onSyncSlot,
}: {
  navigation: ReactNode
  onBusy: (busy: boolean) => void
  onSyncSlot: (slot: HTMLDivElement | null) => void
}) {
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
      <EmployeeWorkspace
        title="Đóng hàng"
        employeeCode={identity.employeeCode}
        onSyncSlot={onSyncSlot}
        controls={navigation}
      >
        <div className="camera-viewport">
          <div className="camera-start">
            <div className="start-content">
              <p className={error ? 'auth-alert' : 'subtitle'} role={error ? 'alert' : 'status'}>
                {error || 'Đang tải danh sách mã vận đơn…'}
              </p>
              {!loading && <Button onClick={reload}>Tải lại danh sách</Button>}
            </div>
          </div>
        </div>
      </EmployeeWorkspace>
    )
  }

  return (
    <CameraPage
      navigation={navigation}
      allowed={allowed}
      completed={completed}
      identity={identity}
      onBusy={onBusy}
      onSyncSlot={onSyncSlot}
      refresh={{ reload, loading, error }}
    />
  )
}
