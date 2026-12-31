import type { SavedVideo } from '../recording/types.ts'
import { orderVideo } from '../recording/order-video.ts'
import type { LocalVideoStore } from '../recording/video-store.ts'

export interface CloudPort {
  prepare(video: SavedVideo): Promise<void>
  confirm(video: SavedVideo): Promise<boolean>
  status(video: SavedVideo, status: 'uploading' | 'error'): Promise<void>
  upload(video: SavedVideo, signal: AbortSignal): Promise<void>
}
export class SyncQueue {
  private owner = crypto.randomUUID()
  private controller: AbortController | null = null
  private running: Promise<void> | null = null
  private stopped = false
  private store: LocalVideoStore
  private cloud: CloudPort
  constructor(store: LocalVideoStore, cloud: CloudPort) { this.store = store; this.cloud = cloud }
  run() {
    if (this.stopped) return Promise.resolve()
    if (this.running) return this.running
    const work = this.drain()
    this.running = work
    void work.finally(() => { if (this.running === work) this.running = null }).catch(() => {})
    return work
  }
  private async drain() {
    while (!this.stopped) {
      const video = await this.store.claim(this.owner)
      if (!video) return
      const controller = new AbortController()
      this.controller = controller
      const heartbeat = setInterval(() => {
        void this.store.updateLease(video.id, this.owner, { leaseUntil: Date.now() + 90000 }).then((ok) => { if (!ok) controller.abort() }).catch(() => controller.abort())
      }, 20000)
      let clip: SavedVideo | undefined
      try {
        if (this.stopped) throw new Error('Đồng bộ đã tạm dừng.')
        clip = await orderVideo(video, controller.signal)
        if (controller.signal.aborted) throw new Error('Đồng bộ đã tạm dừng.')
        await this.cloud.prepare(clip)
        if (!await this.cloud.confirm(clip)) {
          if (this.stopped) throw new Error('Đồng bộ đã tạm dừng.')
          await this.cloud.status(clip, 'uploading')
          await this.cloud.upload(clip, controller.signal)
          if (!await this.cloud.confirm(clip)) throw new Error('Cloud chưa xác nhận đủ dữ liệu video.')
        }
        await this.store.updateLease(video.id, this.owner, { syncStatus: 'synced', syncError: '', leaseUntil: 0, nextRetryAt: 0 })
      } catch (error) {
        const attempts = (video.attempts ?? 0) + 1
        await this.store.updateLease(video.id, this.owner, {
          syncStatus: 'error', syncError: error instanceof Error ? error.message : 'Đồng bộ thất bại.',
          attempts, nextRetryAt: Date.now() + Math.min(300000, 5000 * 2 ** Math.min(attempts, 6)), leaseUntil: 0,
        })
        if (!this.stopped && clip) await this.cloud.status(clip, 'error').catch(() => {})
      } finally { clearInterval(heartbeat); this.controller = null }
    }
  }
  async stop() { this.stopped = true; this.controller?.abort(); await this.running }
}
