import { useMemo } from 'react'
import { useProfile } from '../auth/auth-context'
import { VideoList } from '../recording/video-list'

export function EmployeeVideosPage() {
  const profile = useProfile()
  const identity = useMemo(() => ({ shopId: profile.shop_id, userId: profile.id, employeeCode: profile.employee_code }), [profile.shop_id, profile.id, profile.employee_code])
  return <main className="workspace">
    <div className="page-title-bar"><div><h1>Video của tôi</h1><p className="subtitle">Xem, tải video đã lưu và kiểm tra đồng bộ trên thiết bị này.</p></div></div>
    <VideoList identity={identity} />
  </main>
}
