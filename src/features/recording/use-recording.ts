import type { ShipmentCheck } from '../employee/shipment-code'
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { AudioSignals } from './audio-signals'
import { createRecorder } from './media-recorder'
import { initialRecordingState, RecordingSessionManager } from './session-manager'
import { LocalVideoStore } from './video-store'
import type { RecordingIdentity } from './types'

export function useRecording(
  videoRef: RefObject<HTMLVideoElement | null>,
  cameraReady: boolean,
  allowed: string[],
  identity: RecordingIdentity,
  completed: string[],
) {
  const managerRef = useRef<RecordingSessionManager | null>(null)
  const audioRef = useRef<AudioSignals | null>(null)
  const [state, setState] = useState(initialRecordingState)
  const [audioState, setAudioState] = useState({
    enabled: false,
    message: 'Kiểm tra âm lượng để nghe tín hiệu khi chuyển đơn.',
  })

  useEffect(() => {
    let mounted = true
    const store = new LocalVideoStore(undefined, identity)
    const audio = new AudioSignals((message, enabled) => {
      if (mounted) setAudioState({ message, enabled })
    })
    const manager = new RecordingSessionManager(
      store,
      createRecorder,
      (kind) => audio.play(kind),
      (next) => {
        if (mounted) setState(next)
      },
      undefined,
      identity,
    )
    managerRef.current = manager
    audioRef.current = audio
    void manager.initialize()
    const interrupt = () => {
      if (document.hidden) void manager.interrupt()
    }
    const pagehide = () => {
      void manager.interrupt('Trang đã rời đi. Hãy kiểm tra video khi quay lại.')
    }
    document.addEventListener('visibilitychange', interrupt)
    window.addEventListener('pagehide', pagehide)
    return () => {
      mounted = false
      document.removeEventListener('visibilitychange', interrupt)
      window.removeEventListener('pagehide', pagehide)
      audio.close()
      void manager.dispose().finally(() => store.close())
      managerRef.current = null
      audioRef.current = null
    }
  }, [videoRef, identity])
  useEffect(() => {
    managerRef.current?.configure(allowed)
  }, [allowed])
  useEffect(() => {
    managerRef.current?.markCompleted(completed)
  }, [completed])
  useEffect(() => {
    const manager = managerRef.current
    if (cameraReady) manager?.attachStream(videoRef.current?.srcObject as MediaStream | null)
    else {
      void manager?.interrupt()
      manager?.attachStream(null)
    }
  }, [cameraReady, videoRef])

  // This is advisory only. Safari may close the page without dispatching beforeunload.
  useEffect(() => {
    if (!cameraReady && state.recovery.length === 0 && ['idle', 'loading', 'error'].includes(state.status))
      return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [cameraReady, state.status, state.recovery.length])

  const accept = useCallback((code: string, firstSeenAt?: number) => {
    void managerRef.current?.accept(code, firstSeenAt)
  }, [])
  const beforeRelease = useCallback((lastFrameAt?: number) => {
    void managerRef.current?.interrupt(undefined, lastFrameAt)
  }, [])
  return {
    state,
    sound: audioState.message,
    soundEnabled: audioState.enabled,
    accept,
    beforeRelease,
    confirmNew: (code: string, check: ShipmentCheck, firstSeenAt?: number) =>
      managerRef.current?.confirmNew(code, check, firstSeenAt),
    unlockAudio: () => {
      void audioRef.current?.unlock()
    },
    finish: () => managerRef.current?.finish() ?? Promise.resolve(),
    retrySave: () => {
      void managerRef.current?.retrySave()
    },
    acknowledgeError: () => managerRef.current?.acknowledgeError(),
    allowRetake: (code: string) => managerRef.current?.allowRetake(code),
    interrupt: () => {
      void managerRef.current?.interrupt('Đã dừng do sự cố. Kiểm tra video trước khi quay lại.')
    },
  }
}
