import { useState, useEffect } from 'react'
import { liveQuery } from 'dexie'
import { useProfile } from '../auth/auth-context'
import { LocalVideoStore } from '../recording/video-store'
import type { SavedVideo } from '../recording/types'

// Only the two read-only tabs need the local list. The upload queue stays mounted independently.
export function useEmployeeVideos() {
  const { id, shop_id: shopId, employee_code: employeeCode } = useProfile()
  const [stored, setStored] = useState<SavedVideo[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const store = new LocalVideoStore(undefined, { userId: id, shopId, employeeCode })
    const subscription = liveQuery(() => store.list()).subscribe({
      next: (rows) => {
        setStored(rows)
        setError('')
      },
      error: () =>
        setError(
          'Không đọc được video trên thiết bị. Không xóa dữ liệu trình duyệt. Hãy thử mở lại trang sau khi đã lưu xong phiên quay.',
        ),
    })
    return () => {
      subscription.unsubscribe()
      store.close()
    }
  }, [id, shopId, employeeCode])
  return { stored, error }
}
