import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { containRect, previewSize, type ScanRegion } from './scan-region'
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

// Fit the original image, including its edges, between the toolbar and the camera controls.
// Keep the video mounted across state changes so no layout change releases the stream.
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
  const lastImage = useRef<{ width: number; height: number; landscape: boolean } | null>(null)
  const [bounds, setBounds] = useState(() => containRect(0, 0, 0, 0))
  const ready = status === 'ready'
  useLayoutEffect(() => {
    const parent = viewport.current
    const video = videoRef.current
    if (!parent || !video) return
    const fit = () => {
      const landscape = window.matchMedia('(orientation: landscape)').matches
      if (ready && video.videoWidth && video.videoHeight) {
        lastImage.current = { width: video.videoWidth, height: video.videoHeight, landscape }
        onPortrait(video.videoHeight > video.videoWidth)
      }
      const { width, height } = parent.getBoundingClientRect()
      const source = previewSize(landscape, lastImage.current)
      setBounds(containRect(width, height, source.width, source.height))
    }
    const observer = new ResizeObserver(fit)
    observer.observe(parent)
    video.addEventListener('resize', fit)
    video.addEventListener('loadedmetadata', fit)
    fit()
    return () => {
      observer.disconnect()
      video.removeEventListener('resize', fit)
      video.removeEventListener('loadedmetadata', fit)
    }
  }, [videoRef, ready, onPortrait])

  return (
    <section className="camera-viewport" aria-label="Camera trực tiếp" ref={viewport}>
      <div className="camera-stage" style={bounds.width ? bounds : { visibility: 'hidden' }}>
        <video
          ref={videoRef}
          className="camera-video"
          autoPlay
          muted
          playsInline
          aria-label={source === 'rear' ? 'Hình ảnh trực tiếp từ camera sau'
            : source === 'network' ? 'Hình ảnh trực tiếp từ camera mạng' : 'Hình ảnh trực tiếp từ webcam'}
        />
        {ready && !problem && <ScanOverlay region={region} onChange={onChange} />}
        {!ready && <div className="camera-empty" aria-hidden="true" />}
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
