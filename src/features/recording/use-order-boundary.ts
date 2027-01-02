import { useEffect, useRef, type RefObject } from 'react'
import { drawScanRegion } from '../scanner/crop'
import { OrderBoundary } from './order-boundary'

const fullFrame = { x: 0, y: 0, width: 1, height: 1 }

export function useOrderBoundary(videoRef: RefObject<HTMLVideoElement | null>, current: string | null) {
  const active = useRef<OrderBoundary | null>(null)
  useEffect(() => {
    const video = videoRef.current
    if (!current || !video || typeof Worker === 'undefined') return
    const history = new OrderBoundary(current)
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return
    let worker: Worker
    try {
      worker = new Worker(new URL('./boundary-worker.ts', import.meta.url), { type: 'module' })
    } catch { return }
    active.current = history
    let busy = false
    let lastFrame = -1
    worker.onmessage = ({ data }: MessageEvent<{ at: number; labels: string[]; moved: boolean }>) => {
      history.observe(data.at, data.labels, data.moved)
      busy = false
    }
    // One frame in flight. Slow devices skip samples instead of accumulating
    // images or delaying the live scanner, recorder or switch to the next order.
    const timer = setInterval(() => {
      if (busy || video.currentTime === lastFrame) return
      try {
        const at = performance.now()
        if (!drawScanRegion(video, canvas, fullFrame)) return
        lastFrame = video.currentTime
        const image = context.getImageData(0, 0, canvas.width, canvas.height)
        busy = true
        worker.postMessage({ at, image }, [image.data.buffer])
      } catch { stop() }
    }, 250)
    function stop() {
      clearInterval(timer)
      worker.terminate()
      if (active.current === history) active.current = null
    }
    worker.onerror = stop
    return stop
  }, [current, videoRef])

  return (code: string, scanAt: number) => active.current?.switchTime(code, scanAt) ?? scanAt
}
