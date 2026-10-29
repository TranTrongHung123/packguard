import { Dexie, type Table } from 'dexie'
import type { SavedVideo, VideoStore } from './types.ts'

export class LocalVideoStore implements VideoStore {
  private db: Dexie
  private videos: Table<SavedVideo, string>
  constructor(name = 'packguard-poc-videos') {
    this.db = new Dexie(name)
    this.db.version(1).stores({ videos: 'id, code, startedAt' })
    this.videos = this.db.table('videos')
  }
  async list() { return this.videos.orderBy('startedAt').reverse().toArray() }
  async add(video: SavedVideo) {
    // add() fails on duplicate IDs. Never overwrite a previous recording.
    await this.db.transaction('rw', this.videos, async () => { await this.videos.add(video) })
  }
  close() { this.db.close() }
}
