import { useEffect, useRef, useState, type RefObject } from 'react'
import type { ScanRegion } from '../camera/scan-region'
import type { ScanResult } from './scan-policy'
import { ScannerLoop } from './scanner-loop'

export function useScanner(videoRef: RefObject<HTMLVideoElement | null>, enabled: boolean, region: ScanRegion, allowed: readonly string[], onCode?: (code: string) => void) {
  const regionRef = useRef(region)
  const callbackRef = useRef(onCode)
  const [result, setResult] = useState<ScanResult>({ status: 'searching', code: null, count: 0 })
  const [error, setError] = useState('')
  useEffect(() => { regionRef.current = region }, [region])
  useEffect(() => { callbackRef.current = onCode }, [onCode])
  useEffect(() => {
    const video = videoRef.current
    if (!enabled || !video) return
    let cancelled = false
    let loop: ScannerLoop | undefined
    const fail = () => { if (!cancelled) setError('Lỗi bộ quét. Dừng và mở lại camera để thử lại.') }
    void import('./zxing-reader').then(({ createRegionReader }) => {
      if (cancelled) return
      loop = new ScannerLoop(createRegionReader(video, () => regionRef.current), allowed, (scan) => {
        setError('')
        setResult((previous) => previous.status === scan.status && previous.code === scan.code && previous.count === scan.count ? previous : scan)
        if (scan.status === 'accepted' && scan.code) callbackRef.current?.(scan.code)
      }, fail)
      loop.start()
    }).catch(fail)
    return () => { cancelled = true; loop?.stop() }
  }, [videoRef, enabled, allowed])
  return { result, error }
}
