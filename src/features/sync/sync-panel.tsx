import { useEffect, useState } from 'react'
import { liveQuery } from 'dexie'
import type { Profile } from '../../lib/supabase'
import { LocalVideoStore } from '../recording/video-store'
import { SyncQueue } from './sync-queue'
import { cloud } from './supabase-cloud'
import { Button } from '../../components/ui/button'
import type { SavedVideo } from '../recording/types'

export function SyncPanel({ profile, visible = true, compact = false }: { profile: Profile; visible?: boolean; compact?: boolean }) {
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
  const hasError = Boolean(error) || count('error') > 0
  const hasPendingOrUploading = count('pending') > 0 || count('uploading') > 0

  if (!hasError && ((!visible && !compact) || videos.length === 0)) {
    return null
  }

  // Keep this component/queue mounted across routes; only its presentation changes.
  if (compact) return <section className="sync-panel sync-panel-compact" aria-label="Trạng thái đồng bộ">
    <p className="text-xs text-slate-600" role="status">{count('synced')} đã đồng bộ · {count('pending') + count('uploading')} chờ / đang tải{hasError && ' · Cần kiểm tra đồng bộ'}</p>
    {hasError && <p className="w-full text-xs text-red-800" role="alert">{error || 'Video chưa đồng bộ vẫn được giữ trên máy. Hệ thống sẽ thử lại; xem chi tiết tại mục Video sau khi dừng camera.'}</p>}
  </section>

  return (
    <section className="sync-panel" aria-label="Hàng đợi đồng bộ">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <strong className="text-sm font-semibold text-emerald-950">Video trên thiết bị</strong>
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
            {videos.length} video
          </span>
        </div>
        <p className="mt-1 text-xs sm:text-sm text-slate-600">
          Chờ: <strong>{count('pending')}</strong> · Đang tải: <strong>{count('uploading')}</strong> · Đã đồng bộ: <strong>{count('synced')}</strong> · Lỗi: <strong className={count('error') > 0 ? 'text-red-700' : ''}>{count('error')}</strong>
        </p>
      </div>
      {(hasPendingOrUploading || hasError) && (
        <Button variant="secondary" size="sm" className="shrink-0 bg-white" onClick={() => setRetry((n) => n + 1)}>
          Thử đồng bộ lại
        </Button>
      )}
      {hasError && (
        <p role="alert" className="w-full text-xs sm:text-sm text-red-800">
          {error || 'Một số video chưa đồng bộ. File cục bộ được giữ lại; hệ thống sẽ thử lại khi có mạng.'}
        </p>
      )}
    </section>
  )
}
