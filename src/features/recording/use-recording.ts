import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { AudioSignals } from './audio-signals'
import { createRecorder, supportedMimeTypes } from './media-recorder'
import { initialRecordingState, RecordingSessionManager } from './session-manager'
import { LocalVideoStore } from './video-store'

export function useRecording(videoRef: RefObject<HTMLVideoElement | null>, cameraReady: boolean, allowed: string[]) {
  const managerRef = useRef<RecordingSessionManager | null>(null)
  const audioRef = useRef<AudioSignals | null>(null)
  const [state, setState] = useState(initialRecordingState)
  const [sound, setSound] = useState('Bật âm thanh khi bắt đầu camera; kiểm tra âm lượng trước khi demo.')
  const [formats] = useState(() => supportedMimeTypes(typeof MediaRecorder === 'undefined' ? undefined : MediaRecorder))

  useEffect(() => {
    let mounted = true
    const store = new LocalVideoStore()
    const audio = new AudioSignals((message) => { if (mounted) setSound(message) })
    const manager = new RecordingSessionManager(store, createRecorder, (kind) => audio.play(kind), (next) => { if (mounted) setState(next) })
    managerRef.current = manager; audioRef.current = audio
    void manager.initialize()
    const interrupt = () => { if (document.hidden) void manager.interrupt() }
    const pagehide = () => { void manager.interrupt('Trang đã rời đi; hãy kiểm tra video khi quay lại.') }
    const beforeUnload = (event: BeforeUnloadEvent) => {
      // Advisory only: Safari can kill the page without firing this event.
      if (videoRef.current?.srcObject) { event.preventDefault(); event.returnValue = '' }
    }
    document.addEventListener('visibilitychange', interrupt)
    window.addEventListener('pagehide', pagehide)
    window.addEventListener('beforeunload', beforeUnload)
    return () => {
      mounted = false
      document.removeEventListener('visibilitychange', interrupt)
      window.removeEventListener('pagehide', pagehide)
      window.removeEventListener('beforeunload', beforeUnload)
      audio.close()
      void manager.dispose().finally(() => store.close())
      managerRef.current = null; audioRef.current = null
    }
  }, [videoRef])
  useEffect(() => { managerRef.current?.configure(allowed) }, [allowed])
  useEffect(() => {
    const manager = managerRef.current
    if (cameraReady) manager?.attachStream(videoRef.current?.srcObject as MediaStream | null)
    else { void manager?.interrupt(); manager?.attachStream(null) }
  }, [cameraReady, videoRef])

  const accept = useCallback((code: string) => { void managerRef.current?.accept(code) }, [])
  const beforeRelease = useCallback(() => { void managerRef.current?.interrupt() }, [])
  return {
    state, sound, formats, accept, beforeRelease,
    unlockAudio: () => { void audioRef.current?.unlock() },
    finish: () => managerRef.current?.finish() ?? Promise.resolve(),
    retrySave: () => { void managerRef.current?.retrySave() },
    acknowledgeError: () => managerRef.current?.acknowledgeError(),
  }
}
