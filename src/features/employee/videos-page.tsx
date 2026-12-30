import { useMemo } from 'react'
import { useProfile } from '../auth/auth-context'
import { VideoList } from '../recording/video-list'

export function EmployeeVideosPage() {
  const profile = useProfile()
  const identity = useMemo(
    () => ({ shopId: profile.shop_id, userId: profile.id, employeeCode: profile.employee_code }),
    [profile.shop_id, profile.id, profile.employee_code],
  )
  return (
    <main className="workspace">
      <div className="page-title-bar">
        <div>
          <h1>Video của tôi</h1>
          <p className="subtitle">Các video đã lưu trên máy này. Giữ ứng dụng mở để đồng bộ.</p>
        </div>
      </div>
      <VideoList identity={identity} />
    </main>
  )
}
