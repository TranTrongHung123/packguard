import { useEffect, useRef, useState } from 'react'
import { useEmployeeVideos } from '../employee/use-employee-videos'
import { matchesVideo } from '../employee/recording-links'
import type { SavedVideo } from './types'
import { Button } from '../../components/ui/button'

import { VideoDialog, VideoTable, VideoRow } from './video-browser'
import { Pagination, SearchField } from '../../components/list-tools'

function LocalVideo({ video, onClose }: { video: SavedVideo; onClose?: () => void }) {
  const playerRef = useRef<HTMLVideoElement>(null)
  const downloadRef = useRef<HTMLAnchorElement>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    const url = URL.createObjectURL(video.blob)
    if (playerRef.current) playerRef.current.src = url
    if (downloadRef.current) downloadRef.current.href = url
    return () => URL.revokeObjectURL(url)
  }, [video.blob])
  const extension = video.mimeType.includes('mp4') ? 'mp4' : video.mimeType.includes('webm') ? 'webm' : 'bin'
  const download = (
    <Button asChild>
      <a
        ref={downloadRef}
        download={`${video.code.replace(/[^A-Za-z0-9_-]/g, '_')}-${video.id}.${extension}`}
      >
        {onClose ? 'Tải video gốc' : 'Tải video khôi phục'}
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
    <VideoDialog video={video} onClose={onClose} actions={download}>
      <video ref={playerRef} controls playsInline preload="metadata" onError={() => setError(true)} />
      {error && (
        <p role="alert" className="auth-alert">
          Chưa phát được video. Hãy tải bản gốc về máy để kiểm tra.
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
      {selected && <LocalVideo video={selected} onClose={() => setSelected(null)} />}
    </section>
  )
}
