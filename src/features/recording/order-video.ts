import type { RecorderOutput, SavedVideo } from './types.ts'

// Allow for the label entering the frame before it becomes readable. On a very
// short order, retain at least two thirds of the footage before the scan.
export const leadMs = 600

export function orderTiming(
  { startedMono, stopRequestedMono }: Pick<RecorderOutput, 'startedMono' | 'stopRequestedMono'>,
  firstSeenAt?: number,
) {
  const elapsed = Math.max(0, stopRequestedMono - startedMono)
  if (firstSeenAt === undefined) return { durationMs: elapsed }
  const beforeScan = Math.max(0, Math.min(elapsed, firstSeenAt - startedMono))
  const durationMs = beforeScan - Math.min(leadMs, beforeScan / 3)
  return { durationMs, excludeTailMs: elapsed - durationMs }
}

// Keep a single original plus its boundary on the device. Repack only when
// needed, so starting the next recorder never waits for a full file read.
export async function orderVideo(video: SavedVideo, signal?: AbortSignal): Promise<SavedVideo> {
  if (video.excludeTailMs === undefined) return video
  try {
    const { extractOrder } = await import('./extract-order.ts')
    const { excludeTailMs, ...clip } = video
    return { ...clip, ...await extractOrder(clip, excludeTailMs, signal) }
  } catch (cause) {
    // Never fall back to publishing the uncut capture under the old order.
    if (signal?.aborted) throw new Error('Đã dừng xử lý video.', { cause })
    throw new Error('Chưa tách được video theo đơn. Bản ghi vẫn còn trên thiết bị.', { cause })
  }
}
