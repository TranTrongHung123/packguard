import type { SavedVideo } from '../recording/types.ts'
import { syncLabels } from '../recording/presentation.ts'

type LocalRecording = Pick<SavedVideo, 'code' | 'syncStatus' | 'outcome' | 'startedAt'>

export function recordingsByCode(videos: readonly LocalRecording[]) {
  const byCode = new Map<string, LocalRecording>()
  for (const video of videos) {
    const previous = byCode.get(video.code)
    // A later interrupted retake must not hide the last complete recording.
    if (
      !previous ||
      (previous.outcome !== 'complete' && video.outcome === 'complete') ||
      (previous.outcome === video.outcome && video.startedAt > previous.startedAt)
    ) {
      byCode.set(video.code, video)
    }
  }
  return byCode
}

export const shipmentLabels: Record<string, string> = {
  pending: 'Chờ đóng',
  completed: 'Đã đóng',
  interrupted: 'Gián đoạn',
}

// A local recording explains a pending order. Only the shop can confirm completion.
export function shipmentBadge(status: string, local?: LocalRecording) {
  if (status === 'pending' && local?.outcome === 'complete') {
    const sync = local.syncStatus ?? 'pending'
    if (sync === 'synced') return { tone: 'local', label: 'Đã quay' }
    return { tone: sync, label: syncLabels[sync] }
  }
  return { tone: status, label: shipmentLabels[status] ?? status }
}

export function matchesVideo(code: string, query: string, linkedCode?: string) {
  if (linkedCode && query === linkedCode) return code === linkedCode
  return code.toLowerCase().includes(query.trim().toLowerCase())
}
