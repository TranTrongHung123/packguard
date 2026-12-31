export interface SavedVideo {
  id: string
  code: string
  employeeCode: string
  startedAt: number
  durationMs: number
  mimeType: string
  /** Original capture in IndexedDB. Use orderVideo() before playback, download or upload. */
  blob: Blob
  /** Only a switch triggered by a scan has a tail to exclude. Older records are unchanged. */
  excludeTailMs?: number
  outcome: 'complete' | 'interrupted' | 'incomplete'
  shopId?: string
  userId?: string
  syncStatus?: 'pending' | 'uploading' | 'synced' | 'error'
  syncError?: string
  nextRetryAt?: number
  attempts?: number
  leaseOwner?: string
  leaseUntil?: number
}
export interface RecordingIdentity { shopId: string; userId: string; employeeCode: string }
export interface VideoStore {
  list(): Promise<SavedVideo[]>
  add(video: SavedVideo): Promise<void>
}
export interface RecorderOutput {
  blob: Blob
  mimeType: string
  startedAt: number
  startedMono: number
  stopRequestedMono: number
  stoppedMono: number
  complete: boolean
}
export interface RecorderPort {
  start(): Promise<{ startedAt: number; startedMono: number }>
  stop(): Promise<RecorderOutput>
}
export type RecorderFactory = (stream: MediaStream, onUnexpected: () => void) => RecorderPort
export interface GapMeasurement {
  from: string; to: string; stopToStartMs: number; stopEventToStartMs: number; saveMs: number
}
export interface RecordingState {
  status: 'loading' | 'idle' | 'starting' | 'recording' | 'switching' | 'saving' | 'error'
  code: string | null
  startedAt: number | null
  message: string
  notice?: string
  videos: SavedVideo[]
  recovery: SavedVideo[]
  gaps: GapMeasurement[]
}
