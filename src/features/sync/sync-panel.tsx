import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { liveQuery } from 'dexie'
import type { Profile } from '../../lib/supabase'
import { LocalVideoStore } from '../recording/video-store'
import { SyncQueue } from './sync-queue'
import { cloud } from './supabase-cloud'
import { Button } from '../../components/ui/button'
import type { SavedVideo } from '../recording/types'
import { syncLabels } from '../recording/presentation'

export function SyncPanel({
  profile,
  visible = true,
  compact = false,
  slot,
}: {
  slot?: HTMLDivElement | null
  profile: Profile
  visible?: boolean
  compact?: boolean
}) {
  const [videos, setVideos] = useState<SavedVideo[]>([])
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const autoClose = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(autoClose.current), [slot])
  useEffect(() => {
    const store = new LocalVideoStore(undefined, {
      shopId: profile.shop_id,
      userId: profile.id,
      employeeCode: profile.employee_code,
    })
    const queue = new SyncQueue(store, cloud)
    let mounted = true
    const report = () => {
      if (mounted)
        setError(
          'Không cập nhật được danh sách đồng bộ. Kiểm tra dung lượng máy. Đừng xóa dữ liệu trình duyệt.',
        )
    }
    const run = () => {
      if (navigator.onLine && !document.hidden) void queue.run().catch(report)
    }
    const subscription = liveQuery(() => store.list()).subscribe({
      next: (rows) => {
        setVideos(rows)
        run()
      },
      error: report,
    })
    const online = () => {
      void store.retryErrors().then(run).catch(report)
    }
    const timer = setInterval(run, 15000)
    window.addEventListener('online', online)
    document.addEventListener('visibilitychange', run)
    void store.retryErrors().then(run).catch(report)
    return () => {
      mounted = false
      subscription.unsubscribe()
      clearInterval(timer)
      window.removeEventListener('online', online)
      document.removeEventListener('visibilitychange', run)
      void queue
        .stop()
        .catch(() => {})
        .finally(() => store.close())
    }
  }, [profile.id, profile.shop_id, profile.employee_code, retry])

  const counts = { pending: 0, uploading: 0, synced: 0, error: 0 }
  for (const video of videos) counts[video.syncStatus ?? 'pending']++
  const hasError = Boolean(error) || counts.error > 0
  const pending = counts.pending + counts.uploading

  if (!slot || (!visible && !compact) || (!hasError && videos.length === 0)) {
    return null
  }

  // Keep this component/queue mounted across routes; only its presentation changes.
  if (compact && !hasError && !pending) return null
  if (compact) {
    return createPortal(
      <details
        className="camera-sync"
        onToggle={({ currentTarget }) => {
          window.clearTimeout(autoClose.current)
          if (currentTarget.open) {
            autoClose.current = window.setTimeout(() => {
              currentTarget.open = false
            }, 5000)
          }
        }}
      >
        <summary aria-label={hasError ? 'Lỗi đồng bộ' : `${pending} video chưa đồng bộ`}>
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M6 17a5 5 0 0 1 0-10 7 7 0 0 1 13 2 4 4 0 0 1 0 8M12 21V11m-4 4 4-4 4 4" />
          </svg>
          {hasError ? '!' : pending}
        </summary>
        <p role={hasError ? 'alert' : 'status'}>
          {error ||
            (hasError
              ? 'Lỗi đồng bộ. Dừng camera rồi vào Video để thử lại.'
              : `${pending} video chưa đồng bộ.`)}
        </p>
      </details>,
      slot,
    )
  }
  const statuses = (Object.keys(counts) as (keyof typeof counts)[]).filter((key) => counts[key] > 0)
  return createPortal(
    <section className="sync-panel" aria-label="Đồng bộ video">
      {videos.length > 0 && (
        <div className="sync-summary">
          <strong className="sync-title">{videos.length} video trên thiết bị</strong>
          {statuses.map((key) => (
            <span key={key} className={`status-pill ${key}`}>
              {syncLabels[key]}
              {statuses.length > 1 && ` · ${counts[key]}`}
            </span>
          ))}
        </div>
      )}
      {hasError && (
        <Button
          variant="secondary"
          size="sm"
          className="shrink-0"
          onClick={() => {
            setError('')
            setRetry((n) => n + 1)
          }}
        >
          Thử đồng bộ lại
        </Button>
      )}
      {hasError && (
        <p role="alert" className="auth-alert w-full">
          {error || 'Video vẫn còn trên máy. Kiểm tra mạng rồi thử lại.'}
        </p>
      )}
    </section>,
    slot,
  )
}
