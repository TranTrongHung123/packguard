import { useEffect, useState } from 'react'
import { liveQuery } from 'dexie'
import type { Profile } from '../../lib/supabase'
import { LocalVideoStore } from '../recording/video-store'
import { SyncQueue } from './sync-queue'
import { cloud } from './supabase-cloud'
import { Button } from '../../components/ui/button'
import type { SavedVideo } from '../recording/types'

export function SyncPanel({ profile }: { profile: Profile }) {
  const [videos, setVideos] = useState<SavedVideo[]>([])
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const store = new LocalVideoStore(undefined, { shopId: profile.shop_id, userId: profile.id, employeeCode: profile.employee_code })
    const queue = new SyncQueue(store, cloud)
    let mounted = true
    const report = () => { if (mounted) setError('Không đọc/cập nhật được hàng đợi. Kiểm tra dung lượng thiết bị; không xóa dữ liệu trình duyệt.') }
    const run = () => { if (navigator.onLine && !document.hidden) void queue.run().catch(report) }
    const subscription = liveQuery(() => store.list()).subscribe({ next: (rows) => { setVideos(rows); run() }, error: report })
    const online = () => { void store.retryErrors().then(run).catch(report) }
    const timer = setInterval(run, 15000)
    window.addEventListener('online', online)
    document.addEventListener('visibilitychange', run)
    void store.retryErrors().then(run).catch(report)
    return () => {
      mounted = false; subscription.unsubscribe(); clearInterval(timer)
      window.removeEventListener('online', online); document.removeEventListener('visibilitychange', run)
      void queue.stop().catch(() => {}).finally(() => store.close())
    }
  }, [profile.id, profile.shop_id, profile.employee_code, retry])
  const count = (status: string) => videos.filter((v) => (v.syncStatus ?? 'pending') === status).length
  return <section className="sync-panel" aria-label="Hàng đợi đồng bộ">
    <div><strong>Video trên thiết bị</strong><p className="text-sm">Chờ: {count('pending')} · Đang tải: {count('uploading')} · Đã đồng bộ: {count('synced')} · Lỗi: {count('error')}</p></div>
    <Button variant="outline" onClick={() => setRetry((n) => n + 1)}>Thử đồng bộ lại</Button>
    {(error || videos.some((v) => v.syncStatus === 'error')) && <p role="alert" className="w-full text-sm text-red-800">{error || 'Một số video chưa đồng bộ. File cục bộ được giữ lại; hệ thống sẽ thử lại khi có mạng.'}</p>}
  </section>
}
