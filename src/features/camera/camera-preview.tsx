import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { containRect, type ScanRegion } from './scan-region'
import { observeVideoSize } from './video-size'
import { ScanOverlay } from './scan-overlay'
import type { CameraStatus } from './camera-controller'
import type { CameraSource } from './network-camera'

interface PreviewProps {
  videoRef: RefObject<HTMLVideoElement | null>
  status: CameraStatus
  source: CameraSource['type']
  problem: boolean
  region: ScanRegion
  onChange: (region: ScanRegion) => void
  onPortrait: (portrait: boolean) => void
  children?: ReactNode
}

// The browser fits the stream directly into the available space. Only the
// scan overlay depends on dimensions reported by the current video.
export function CameraPreview({
  videoRef,
  status,
  source,
  problem,
  region,
  onChange,
  onPortrait,
  children,
}: PreviewProps) {
  const viewport = useRef<HTMLElement>(null)
  const [bounds, setBounds] = useState(() => containRect(0, 0, 0, 0))
  const ready = status === 'ready'
  useLayoutEffect(() => {
    const parent = viewport.current
    const video = videoRef.current
    if (!ready || !parent || !video) return
    const fit = () => {
      const { videoWidth, videoHeight } = video
      const { width, height } = parent.getBoundingClientRect()
      if (videoWidth && videoHeight) onPortrait(videoHeight > videoWidth)
      setBounds(containRect(width, height, videoWidth, videoHeight))
    }
    const observer = new ResizeObserver(fit)
    observer.observe(parent)
    const stop = observeVideoSize(video, fit)
    return () => {
      observer.disconnect()
      stop()
    }
  }, [videoRef, ready, onPortrait])

  return (
    <section className="camera-viewport" aria-label="Camera trực tiếp" ref={viewport}>
      <div className="camera-stage">
        <video
          ref={videoRef}
          className="camera-video"
          autoPlay
          muted
          playsInline
          aria-label={source === 'rear' ? 'Hình ảnh trực tiếp từ camera sau'
            : source === 'network' ? 'Hình ảnh trực tiếp từ camera mạng' : 'Hình ảnh trực tiếp từ webcam'}
        />
        {ready && !problem && bounds.width > 0 && (
          <div className="camera-guides" style={bounds}>
            <ScanOverlay region={region} onChange={onChange} />
          </div>
        )}
      </div>
      {status === 'starting' && (
        <div className="camera-connecting" role="status">
          <span className="shutter-busy" aria-hidden="true" />
          {source === 'network' ? 'Đang kết nối camera mạng…' : 'Đang mở camera…'}
        </div>
      )}
      {children}
      <span className="sr-only" id="region-help">
        Kéo khung để di chuyển, kéo góc để đổi kích thước.
      </span>
    </section>
  )
}
