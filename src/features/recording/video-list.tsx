import { useEffect, useState } from 'react'
import { orderVideo } from './order-video'
import { useEmployeeVideos } from '../employee/use-employee-videos'
import { matchesVideo } from '../employee/recording-links'
import type { SavedVideo } from './types'
import { Button } from '../../components/ui/button'

import { VideoDialog, VideoTable, VideoRow } from './video-browser'
import { Pagination, SearchField } from '../../components/list-tools'

function LocalVideo({ video, onClose }: { video: SavedVideo; onClose?: () => void }) {
  const recovering = !onClose
  const [prepared, setPrepared] = useState<
    { error: false; url: string; durationMs: number } | { error: true; recoveryUrl?: string }
  >()
  const [error, setError] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    let objectUrl = ''
    void orderVideo(video, controller.signal).then((clip) => {
      if (controller.signal.aborted) return
      objectUrl = URL.createObjectURL(clip.blob)
      setPrepared({ error: false, url: objectUrl, durationMs: clip.durationMs })
    }).catch(() => {
      if (controller.signal.aborted) return
      // Only an unsaved recording would be lost when closing the tab.
      if (recovering) objectUrl = URL.createObjectURL(video.blob)
      setPrepared({ error: true, recoveryUrl: objectUrl || undefined })
    })
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [video, recovering])
  const extension = video.mimeType.includes('mp4') ? 'mp4' : video.mimeType.includes('webm') ? 'webm' : 'bin'
  const filename = `${video.code.replace(/[^A-Za-z0-9_-]/g, '_')}-${video.id}.${extension}`
  const clip = prepared?.error === false ? prepared : undefined
  const url = clip?.url
  const download = prepared?.error ? (
    prepared.recoveryUrl ? (
      <>
        <p role="alert">Chưa tách được video. Bản khôi phục có thể chứa tem đơn sau.</p>
        <Button asChild>
          <a href={prepared.recoveryUrl} download={`chua-tach-${filename}`}>Tải bản chưa tách để khôi phục</a>
        </Button>
      </>
    ) : <p className="auth-alert" role="alert">Chưa tách được video. Hãy đóng và mở lại video để thử lại.</p>
  ) : (
    <Button asChild>
      <a href={url} aria-disabled={!url} download={filename}>
        {!url ? 'Đang chuẩn bị video…' : onClose ? 'Tải video' : 'Tải video khôi phục'}
      </a>
    </Button>
  )
  if (!onClose)
    return (
      <div className="grid gap-2">
        <strong>{video.code}</strong>
        {download}
      </div>
    )
  return (
    <VideoDialog
      video={clip ? { ...video, durationMs: clip.durationMs } : video}
      onClose={onClose}
      actions={download}
    >
      {url && <video src={url} controls playsInline preload="metadata" onError={() => setError(true)} />}
      {error && (
        <p role="alert" className="auth-alert">
          Chưa phát được video. Hãy tải video về máy để kiểm tra.
        </p>
      )}
    </VideoDialog>
  )
}

export function RecoveryVideos({ videos }: { videos: SavedVideo[] }) {
  if (!videos.length) return null
  return (
    <section className="auth-alert" aria-label="Video cần khôi phục">
      <h2>CHƯA LƯU</h2>
      {videos.map((video) => (
        <LocalVideo key={video.id} video={video} />
      ))}
    </section>
  )
}

export function VideoList({ linkedCode }: { linkedCode?: string }) {
  const { stored, error } = useEmployeeVideos()
  const [page, setPage] = useState(0)
  const [query, setQuery] = useState(linkedCode ?? '')
  const [selected, setSelected] = useState<SavedVideo | null>(null)
  const rows = (stored ?? []).filter((video) => matchesVideo(video.code, query, linkedCode))
  const current = Math.min(page, Math.max(0, Math.ceil(rows.length / 12) - 1))
  return (
    <section className="panel list-panel" aria-label="Video đã quay">
      <div className="search-bar">
        <SearchField
          value={query}
          update={(value) => {
            setPage(0)
            setQuery(value)
          }}
        />
      </div>
      {error && (
        <p className="auth-alert" role="alert">
          {error}
        </p>
      )}
      {!error && !stored && (
        <p className="empty-state" role="status">
          Đang đọc video trên thiết bị…
        </p>
      )}
      {!error && stored && !rows.length && (
        <p className="empty-state">
          {query ? 'Không có video phù hợp.' : 'Chưa có video trên thiết bị này.'}
        </p>
      )}
      {!!rows.length && (
        <VideoTable>
          {rows.slice(current * 12, (current + 1) * 12).map((video) => (
            <VideoRow
              key={video.id}
              video={video}
              status={video.syncStatus ?? 'local'}
              open={() => setSelected(video)}
            />
          ))}
        </VideoTable>
      )}
      <Pagination total={rows.length} page={current} setPage={setPage} />
      {selected && <LocalVideo key={selected.id} video={selected} onClose={() => setSelected(null)} />}
    </section>
  )
}
