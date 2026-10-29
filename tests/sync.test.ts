import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Dexie } from 'dexie'
import { LocalVideoStore } from '../src/features/recording/video-store.ts'
import { SyncQueue, type CloudPort } from '../src/features/sync/sync-queue.ts'
import type { SavedVideo } from '../src/features/recording/types.ts'

const identity = { shopId: 'shop-a', userId: 'employee-a', employeeCode: 'NV01' }
function video(overrides: Partial<SavedVideo> = {}): SavedVideo {
  return { id: crypto.randomUUID(), code: 'TEST-A', employeeCode: 'NV01', shopId: identity.shopId, userId: identity.userId,
    startedAt: Date.now(), durationMs: 1000, mimeType: 'video/mp4', outcome: 'complete', blob: new Blob(['video']), syncStatus: 'pending', ...overrides }
}
function fakeCloud(overrides: Partial<CloudPort> = {}) {
  const uploaded = new Set<string>()
  const records = new Set<string>()
  let uploads = 0
  const cloud: CloudPort = {
    prepare: async (v) => { records.add(v.id) },
    confirm: async (v) => uploaded.has(v.id),
    upload: async (v) => { uploads++; uploaded.add(v.id) },
    status: async () => {}, ...overrides,
  }
  return { cloud, uploaded, records, uploads: () => uploads }
}
test('Dexie v1 upgrades without claiming old PoC files; shop/user scopes prevent account mixing', async () => {
  const name = `test-${crypto.randomUUID()}`
  const old = new Dexie(name)
  old.version(1).stores({ videos: 'id, code, startedAt' })
  const legacy = video({ shopId: undefined, userId: undefined, syncStatus: undefined })
  await old.table('videos').add(legacy); old.close()
  const a = new LocalVideoStore(name, identity)
  assert.equal((await a.list()).length, 0)
  await a.add(video())
  const b = new LocalVideoStore(name, { ...identity, userId: 'employee-b' })
  assert.equal((await b.list()).length, 0)
  assert.equal(await b.claim('worker-b'), undefined)
  await assert.rejects(() => b.add(video()), /identity/)
  const all = new LocalVideoStore(name)
  assert.equal((await all.list()).length, 2)
  a.close(); b.close(); all.close()
})
test('successful queue retains local bytes and requires server confirmation', async () => {
  const store = new LocalVideoStore(`test-${crypto.randomUUID()}`, identity)
  const v = video(); await store.add(v)
  const remote = fakeCloud(); const queue = new SyncQueue(store, remote.cloud)
  await queue.run(); await queue.run()
  const [saved] = await store.list()
  assert.equal(saved.syncStatus, 'synced'); assert.equal(await saved.blob.text(), 'video')
  assert.equal(remote.uploads(), 1); assert.equal(remote.records.size, 1)
  await queue.stop(); store.close()
})
test('disconnect retains bytes; reload retries same ID, and already-uploaded object is not overwritten', async () => {
  const name = `test-${crypto.randomUUID()}`
  const store = new LocalVideoStore(name, identity)
  const v = video(); await store.add(v)
  const remote = fakeCloud({ upload: async () => { throw new Error('offline') } })
  const first = new SyncQueue(store, remote.cloud)
  await first.run(); assert.equal((await store.list())[0].syncStatus, 'error')
  assert.equal(await (await store.list())[0].blob.text(), 'video')
  await first.stop(); store.close()
  const reopened = new LocalVideoStore(name, identity)
  remote.uploaded.add(v.id) // server received it, browser lost the response
  await reopened.retryErrors()
  const second = new SyncQueue(reopened, remote.cloud)
  await second.run()
  assert.equal((await reopened.list())[0].syncStatus, 'synced')
  assert.equal(remote.records.size, 1)
  await second.stop(); reopened.close()
})
test('upload callback alone cannot mark a missing cloud object synced', async () => {
  const store = new LocalVideoStore(`test-${crypto.randomUUID()}`, identity)
  await store.add(video())
  const queue = new SyncQueue(store, fakeCloud({ confirm: async () => false }).cloud)
  await queue.run(); assert.equal((await store.list())[0].syncStatus, 'error')
  assert.match((await store.list())[0].syncError!, /xác nhận/)
  await queue.stop(); store.close()
})
test('two tabs atomically claim one upload; stale lease recovers after a killed page', async () => {
  const name = `test-${crypto.randomUUID()}`
  const a = new LocalVideoStore(name, identity); const b = new LocalVideoStore(name, identity)
  await a.add(video())
  const [claimA, claimB] = await Promise.all([a.claim('a', 100), b.claim('b', 100)])
  assert.equal([claimA, claimB].filter(Boolean).length, 1)
  const claimed = claimA ?? claimB
  assert.equal(await a.claim('c', 200), undefined)
  const recovered = await b.claim('c', 90200)
  assert.equal(recovered?.id, claimed?.id)
  assert.equal(await a.updateLease(claimed!.id, claimA ? 'a' : 'b', { syncStatus: 'synced' }), false)
  a.close(); b.close()
})
test('signout/unmount aborts upload and preserves retryable local file', async () => {
  const store = new LocalVideoStore(`test-${crypto.randomUUID()}`, identity)
  await store.add(video())
  let started!: () => void
  const ready = new Promise<void>((resolve) => { started = resolve })
  const queue = new SyncQueue(store, fakeCloud({ upload: async (_v, signal) => {
    started()
    return new Promise<void>((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('stopped'))))
  } }).cloud)
  const run = queue.run(); await ready; await queue.stop(); await run
  const [v] = await store.list()
  assert.equal(v.syncStatus, 'error'); assert.equal(await v.blob.text(), 'video'); assert.equal(v.leaseUntil, 0)
  store.close()
})
