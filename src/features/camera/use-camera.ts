import { useCallback, useEffect, useRef, useState } from 'react'
import { CameraController, initialCameraState } from './camera-controller'
import type { CameraSource } from './network-camera'

export function useCamera() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const controllerRef = useRef<CameraController | null>(null)
  const [state, setState] = useState(initialCameraState)
  const beforeReleaseRef = useRef<(lastFrameAt?: number) => void>(() => {})
  const setBeforeRelease = useCallback((callback: (lastFrameAt?: number) => void) => { beforeReleaseRef.current = callback }, [])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const controller = new CameraController(video, {
      isSecureContext: window.isSecureContext,
      mediaDevices: navigator.mediaDevices,
    }, setState, undefined, (lastFrameAt) => beforeReleaseRef.current(lastFrameAt))
    controllerRef.current = controller
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') controller.interrupt()
    }
    const onPageHide = () => controller.interrupt()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onPageHide)
      controller.dispose()
      controllerRef.current = null
    }
  }, [])

  return {
    videoRef, ...state, setBeforeRelease,
    start: (source: CameraSource) => { void controllerRef.current?.start(source) },
    stop: () => controllerRef.current?.stop(),
  }
}
