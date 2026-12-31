import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BlobSource, BufferTarget, EncodedPacket, EncodedPacketSink, EncodedVideoPacketSource,
  Input, Output, WEBM, WebMOutputFormat,
} from 'mediabunny'
import { orderTiming, orderVideo } from '../src/features/recording/order-video.ts'
import { LocalVideoStore } from '../src/features/recording/video-store.ts'
import type { SavedVideo } from '../src/features/recording/types.ts'
import { SyncQueue } from '../src/features/sync/sync-queue.ts'

// Solid red and blue VP8 keyframes, 32 x 32. Each frame can be compared
// byte-for-byte after repacking, without a decoder or an external service.
const a = Buffer.from('EAMAnQEqIAAgAABHCIWFiIWEiAICAnWqA/gD+gIIWQy9AP79bvP/45k3MMT/jm3/8WE8DijI//FRAA==', 'base64')
const b = Buffer.from('0AIAnQEqIAAgAABHCIWFiIWEiAICAnWqA/gCCCEIPQD+/00S//xYV/FhX8WFf/FhX/z8zu3F/OYA', 'base64')
const identity = { shopId: 'shop', userId: 'employee', employeeCode: 'NV01' }

async function sample(): Promise<SavedVideo> {
  const target = new BufferTarget()
  const output = new Output({ format: new WebMOutputFormat(), target })
  const source = new EncodedVideoPacketSource('vp8')
  output.addVideoTrack(source)
  await output.start()
  for (let i = 0; i < 50; i++) {
    await source.add(new EncodedPacket(i < 18 ? a : b, 'key', i / 10, 0.1), {
      decoderConfig: { codec: 'vp8', codedWidth: 32, codedHeight: 32 },
    })
  }
  await output.finalize()
  const blob = new Blob([target.buffer!], { type: 'video/webm' })
  return {
    id: crypto.randomUUID(), ...identity, code: 'A', outcome: 'complete', startedAt: 1700000000000,
    blob, mimeType: blob.type, syncStatus: 'pending',
    // The label enters at 1.8 s, is read at 2 s, and is confirmed at 5 s.
    ...orderTiming({ startedMono: 100, stopRequestedMono: 5100 }, 2100),
  }
}

test('the local clip and resumed upload contain only frames of A, with no re-encoding', async () => {
  const original = await sample()
  const db = crypto.randomUUID()
  const before = new LocalVideoStore(db, identity)
  await before.add(original)
  before.close()
  const store = new LocalVideoStore(db, identity)
  const [saved] = await store.list()
  const clip = await orderVideo(saved)
  assert.equal(clip.excludeTailMs, undefined)
  assert.equal(clip.durationMs, 1400)
  assert.equal(await orderVideo(clip), clip)
  const input = new Input({ formats: [WEBM], source: new BlobSource(clip.blob) })
  const track = await input.getPrimaryVideoTrack()
  assert.ok(track)
  let count = 0
  for await (const packet of new EncodedPacketSink(track).packets()) {
    assert.deepEqual(Buffer.from(packet.data), a)
    count++
  }
  assert.equal(count, 14)
  input.dispose()

  let attempts = 0
  const queue = new SyncQueue(store, {
    async prepare(video) {
      assert.equal(video.blob.size, clip.blob.size)
      assert.equal(video.durationMs, clip.durationMs)
    },
    async confirm() { return attempts === 2 },
    async status() {},
    async upload(video) {
      assert.deepEqual(await video.blob.arrayBuffer(), await clip.blob.arrayBuffer())
      if (++attempts === 1) throw new Error('offline')
    },
  })
  await queue.run()
  assert.equal((await store.list())[0].syncStatus, 'error')
  await store.retryErrors()
  await queue.run()
  assert.equal(attempts, 2)
  const [retained] = await store.list()
  assert.equal(retained.syncStatus, 'synced')
  assert.deepEqual(await retained.blob.arrayBuffer(), await original.blob.arrayBuffer())
  await queue.stop()
  store.close()
})

test('a failed extraction cannot send the uncut source to the cloud', async () => {
  const store = new LocalVideoStore(crypto.randomUUID(), identity)
  const video = { ...await sample(), blob: new Blob(['damaged']) }
  await store.add(video)
  let requests = 0
  const queue = new SyncQueue(store, {
    async prepare() { requests++ },
    async confirm() { requests++; return false },
    async status() { requests++ },
    async upload() { requests++ },
  })
  await queue.run()
  const [local] = await store.list()
  assert.equal(requests, 0)
  assert.equal(local.syncStatus, 'error')
  assert.equal(await local.blob.text(), 'damaged')
  await queue.stop()
  store.close()
})

test('short orders keep a positive interval and final or legacy videos are not repacked', async () => {
  const range = { startedMono: 300, stopRequestedMono: 700 }
  assert.deepEqual(orderTiming(range, 600), { durationMs: 200, excludeTailMs: 200 })
  assert.deepEqual(orderTiming(range), { durationMs: 400 })
  const last = { ...await sample(), excludeTailMs: undefined }
  assert.equal(await orderVideo(last), last)
})
