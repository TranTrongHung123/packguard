import { useEffect, useRef, useState, type RefObject } from 'react'
import type { ScanRegion } from '../camera/scan-region'
import type { ScanResult } from './scan-policy'
import { ScannerLoop } from './scanner-loop'

export function useScanner(
  videoRef: RefObject<HTMLVideoElement | null>,
  enabled: boolean,
  region: ScanRegion,
  allowed: readonly string[],
  onCode?: (code: string, firstSeenAt: number) => void,
  onUnknown?: (code: string, firstSeenAt: number) => boolean,
) {
  const regionRef = useRef(region)
  const callbackRef = useRef(onCode)
  const unknownRef = useRef(onUnknown)
  const ignored = useRef<string | null>(null)
  const lastUnknown = useRef<string | null>(null)
  const [result, setResult] = useState<ScanResult>({ status: 'searching', code: null, count: 0 })
  const [error, setError] = useState('')
  useEffect(() => {
    regionRef.current = region
  }, [region])
  useEffect(() => {
    callbackRef.current = onCode
  }, [onCode])
  useEffect(() => {
    unknownRef.current = onUnknown
  }, [onUnknown])
  useEffect(() => {
    const video = videoRef.current
    if (!enabled || !video) return
    let cancelled = false
    let loop: ScannerLoop | undefined
    const fail = () => {
      if (!cancelled) setError('Lỗi bộ quét. Dừng và mở lại camera để thử lại.')
    }
    void import('./zxing-reader')
      .then(({ createRegionReader }) => {
        if (cancelled) return
        loop = new ScannerLoop(
          createRegionReader(video, () => regionRef.current),
          allowed,
          (scan, firstSeenAt) => {
            setError('')
            setResult((previous) =>
              previous.status === scan.status && previous.code === scan.code && previous.count === scan.count
                ? previous
                : scan,
            )
            // A new loop starts after saving. The old label may still be in the frame.
            if (ignored.current && ignored.current === scan.code) return
            if (!scan.code || scan.count === 2) ignored.current = null
            if (scan.status !== 'invalid') lastUnknown.current = null
            if (
              scan.status === 'invalid' &&
              scan.count === 2 &&
              scan.code &&
              lastUnknown.current !== scan.code
            ) {
              if (unknownRef.current?.(scan.code, firstSeenAt)) lastUnknown.current = scan.code
            }
            if (scan.status === 'accepted' && scan.code) callbackRef.current?.(scan.code, firstSeenAt)
          },
          fail,
        )
        loop.start()
      })
      .catch(fail)
    return () => {
      cancelled = true
      loop?.stop()
    }
  }, [videoRef, enabled, allowed])
  return {
    result,
    error,
    ignoreUntilMoved: (code: string | null) => {
      ignored.current = code
      lastUnknown.current = null
    },
  }
}
