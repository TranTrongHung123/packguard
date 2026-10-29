import { Dexie, type Table } from 'dexie'
import type { SavedVideo, VideoStore, RecordingIdentity } from './types.ts'

export class LocalVideoStore implements VideoStore {
  private db: Dexie
  private videos: Table<SavedVideo, string>
  private identity?: RecordingIdentity
  constructor(name = 'packguard-poc-videos', identity?: RecordingIdentity) {
    this.identity = identity
    this.db = new Dexie(name)
    this.db.version(1).stores({ videos: 'id, code, startedAt' })
    this.db.version(2).stores({ videos: 'id, code, startedAt, [shopId+userId], syncStatus' })
    this.videos = this.db.table('videos')
  }
  async list() {
    if (!this.identity) return this.videos.orderBy('startedAt').reverse().toArray()
    return (await this.videos.where('[shopId+userId]').equals([this.identity.shopId, this.identity.userId]).toArray()).sort((a, b) => b.startedAt - a.startedAt)
  }
  async add(video: SavedVideo) {
    if (this.identity && (video.shopId !== this.identity.shopId || video.userId !== this.identity.userId)) throw new Error('Video identity mismatch')
    // add() fails on duplicate IDs. Never overwrite a previous recording.
    await this.db.transaction('rw', this.videos, async () => { await this.videos.add(video) })
  }
  async claim(owner: string, now = Date.now()): Promise<SavedVideo | undefined> {
    if (!this.identity) return
    return this.db.transaction('rw', this.videos, async () => {
      const video = (await this.list()).reverse().find((v) => v.syncStatus !== 'synced' && (v.nextRetryAt ?? 0) <= now && (v.leaseUntil ?? 0) <= now)
      if (!video) return
      await this.videos.update(video.id, { syncStatus: 'uploading', syncError: '', leaseOwner: owner, leaseUntil: now + 90000 })
      return video
    })
  }
  async updateLease(id: string, owner: string, patch: Partial<Pick<SavedVideo, 'syncStatus' | 'syncError' | 'attempts' | 'nextRetryAt' | 'leaseUntil'>>) {
    return this.db.transaction('rw', this.videos, async () => {
      const video = await this.videos.get(id)
      if (!video || video.leaseOwner !== owner || video.userId !== this.identity?.userId || video.shopId !== this.identity?.shopId) return false
      await this.videos.update(id, patch)
      return true
    })
  }
  async retryErrors() {
    await this.db.transaction('rw', this.videos, async () => {
      for (const v of await this.list()) if (v.syncStatus === 'error') await this.videos.update(v.id, { nextRetryAt: 0 })
    })
  }
  close() { this.db.close() }
}
