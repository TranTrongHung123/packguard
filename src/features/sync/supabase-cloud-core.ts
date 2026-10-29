import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../lib/database.types.ts'
import type { SavedVideo } from '../recording/types.ts'
import type { CloudPort } from './sync-queue.ts'

export const videoBucket = 'packing-videos'
export function videoPath(video: SavedVideo) {
  return `${video.shopId}/${video.userId}/${video.id}.${video.mimeType.includes('mp4') ? 'mp4' : 'webm'}`
}
export function createCloud(client: SupabaseClient<Database>, projectUrl: string): CloudPort { return {
  async prepare(video) {
    const { data: { session } } = await client.auth.getSession()
    if (!session || session.user.id !== video.userId) throw new Error('Đăng nhập đúng tài khoản đã quay video để đồng bộ.')
    const { error } = await client.rpc('prepare_video', {
      p_id: video.id, p_code: video.code, p_started_at: new Date(video.startedAt).toISOString(),
      p_duration_ms: video.durationMs, p_outcome: video.outcome,
      p_mime_type: video.mimeType.split(';')[0], p_size_bytes: video.blob.size,
    })
    if (error) throw new Error(error.message)
  },
  async confirm(video) {
    const { data, error } = await client.rpc('confirm_video', { p_id: video.id })
    if (error) throw new Error(error.message)
    return data === true
  },
  async status(video, status) {
    const { error } = await client.rpc('set_video_status', { p_id: video.id, p_status: status })
    if (error) throw new Error(error.message)
  },
  async upload(video, signal) {
    if (signal.aborted) throw new Error('Đồng bộ đã tạm dừng.')
    const { Upload } = await import('tus-js-client')
    if (signal.aborted) throw new Error('Đồng bộ đã tạm dừng.')
    const url = new URL(projectUrl)
    if (url.hostname.endsWith('.supabase.co')) url.hostname = url.hostname.replace('.supabase.co', '.storage.supabase.co')
    const endpoint = `${url.origin}/storage/v1/upload/resumable`
    await new Promise<void>((resolve, reject) => {
      const finish = (error?: Error) => { signal.removeEventListener('abort', abort); if (error) reject(error); else resolve() }
      const upload = new Upload(video.blob, {
        endpoint, chunkSize: 6 * 1024 * 1024, retryDelays: [0, 3000, 5000, 10000, 20000],
        uploadDataDuringCreation: true, removeFingerprintOnSuccess: true,
        fingerprint: async () => `packguard:${url.host}:${video.shopId}:${video.userId}:${video.id}:${video.blob.size}`,
        metadata: { bucketName: videoBucket, objectName: videoPath(video), contentType: video.mimeType.split(';')[0], cacheControl: '3600' },
        onBeforeRequest: async (request) => {
          if (signal.aborted) throw new Error('Đồng bộ đã tạm dừng.')
          const { data: { session }, error } = await client.auth.getSession()
          if (error || !session || session.user.id !== video.userId) throw new Error('Phiên đăng nhập không còn hợp lệ.')
          request.setHeader('Authorization', `Bearer ${session.access_token}`)
        },
        onError: (error) => finish(new Error(`Upload thất bại: ${error.message}`)),
        onSuccess: () => finish(),
      })
      const abort = () => { void upload.abort().catch(() => {}).then(() => finish(new Error('Đồng bộ tạm dừng; video vẫn còn trên thiết bị.'))) }
      signal.addEventListener('abort', abort, { once: true })
      void upload.findPreviousUploads().then((previous) => {
        if (signal.aborted) return
        if (previous[0]) upload.resumeFromPreviousUpload(previous[0])
        upload.start()
      }).catch((error: unknown) => finish(error instanceof Error ? error : new Error('Không đọc được thông tin upload trước.')))
    })
  },
} }
