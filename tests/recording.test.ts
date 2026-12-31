import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { RecordingSessionManager } from '../src/features/recording/session-manager.ts'
import { RecorderSession, supportedMimeTypes, type RecorderApi } from '../src/features/recording/media-recorder.ts'
import { LocalVideoStore } from '../src/features/recording/video-store.ts'
import { ScanPolicy, demoShipments } from '../src/features/scanner/scan-policy.ts'
import type { RecorderFactory, RecordingState, SavedVideo, VideoStore } from '../src/features/recording/types.ts'
import { createBarcodeDecoder, createRegionReader } from '../src/features/scanner/zxing-reader.ts'
import { barcodeFixture, narrowBarcodeFixture } from './fixtures/code128.mjs'
import { qrFixture } from './fixtures/qr.mjs'
import { ScannerLoop, type ScanScheduler } from '../src/features/scanner/scanner-loop.ts'
import { SyncQueue } from '../src/features/sync/sync-queue.ts'
import type { RecordingIdentity } from '../src/features/recording/types.ts'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
const flush = async () => { for (let index = 0; index < 12; index++) await Promise.resolve() }
class TestRecorder extends EventTarget implements RecorderApi {
  state: globalThis.RecordingState = 'inactive'
  mimeType = 'video/mp4'
  autoStart = true
  autoStop = true
  failStart = false
  stops = 0
  serial = 0
  start() {
    if (this.failStart) throw new Error('start failed')
    this.state = 'recording'
    if (this.autoStart) queueMicrotask(() => this.dispatchEvent(new Event('start')))
  }
  data(text: string) {
    const event = new Event('dataavailable')
    Object.defineProperty(event, 'data', { value: new Blob([text], { type: this.mimeType }) })
    this.dispatchEvent(event)
  }
  stop() {
    this.stops++; this.state = 'inactive'
    if (this.autoStop) queueMicrotask(() => { this.data(`final-${this.serial}`); this.dispatchEvent(new Event('stop')) })
  }
}
function memoryStore(): VideoStore {
  const records: SavedVideo[] = []
  return { list: async () => [...records], add: async (item) => { assert.ok(!records.some((old) => old.id === item.id)); records.push(item) } }
}
async function setup(store = memoryStore(), customize: (native: TestRecorder, index: number) => void = () => {}, identity?: RecordingIdentity) {
  const natives: TestRecorder[] = []
  const signals: string[] = []
  const states: RecordingState[] = []
  let time = 0
  const track = { readyState: 'live', muted: false }
  const stream = { getVideoTracks: () => [track] } as unknown as MediaStream
  const factory: RecorderFactory = (received, unexpected) => {
    assert.equal(received, stream, 'same camera stream, not a canvas/cropped stream')
    assert.ok(natives.every((native) => native.state === 'inactive'), 'never two running recorders')
    const native = new TestRecorder()
    native.serial = natives.length
    customize(native, natives.length)
    natives.push(native)
    return new RecorderSession(native, unexpected, () => time += 10, 35, () => { track.readyState = 'ended'; native.state = 'inactive' })
  }
  const manager = new RecordingSessionManager(store, factory, (kind) => signals.push(kind), (state) => states.push(state), () => time += 10, identity)
  await manager.initialize()
  manager.configure(demoShipments); manager.attachStream(stream)
  const advance = (ms: number) => time += ms
  return { manager, natives, signals, states, track, stream, store, advance, latest: () => states.at(-1)! }
}

test('integration: scan A → A → B → B → C, Dexie on fake-indexeddb, final chunks and reload', async () => {
  const name = `packguard-test-${crypto.randomUUID()}`
  const store = new LocalVideoStore(name)
  const context = await setup(store)
  const policy = new ScanPolicy(demoShipments)
  let now = 0
  for (const code of ['SPX001', 'SPX001', 'SPX002', 'SPX002', 'SPX003']) {
    // Separate appearances exercise manager deduplication as well as scanner suppression.
    policy.observe(null, now += 160)
    const fixture = barcodeFixture(code)
    const canvas = { ...fixture, getContext: () => ({ getImageData: () => fixture }) } as unknown as HTMLCanvasElement
    const decoder = createBarcodeDecoder()
    for (let read = 0; read < 3; read++) {
      const result = policy.observe(decoder.decodeFromCanvas(canvas).getText(), now += 160)
      if (result.status === 'accepted') await context.manager.accept(result.code!)
    }
  }
  assert.deepEqual(context.signals, ['start', 'switch', 'switch'])
  assert.equal(context.natives.length, 3)
  await context.manager.finish()
  const records = await store.list()
  assert.equal(records.length, 3)
  assert.equal(new Set(records.map((video) => video.id)).size, 3)
  for (let index = 0; index < 3; index++) {
    const video = records.find((item) => item.code === demoShipments[index])!
    assert.equal(await video.blob.text(), `final-${index}`)
    assert.equal(video.outcome, 'complete'); assert.equal(video.mimeType, 'video/mp4')
  }
  assert.equal(context.latest().gaps.length, 2)
  assert.ok(context.latest().gaps.every((gap) => gap.stopToStartMs >= gap.stopEventToStartMs && gap.saveMs >= 0))
  const restored = await setup(store)
  await restored.manager.accept('SPX001')
  assert.equal(restored.natives.length, 0)
  assert.deepEqual(restored.signals, ['warning'])
  await context.manager.dispose(); await restored.manager.dispose(); store.close()
})

test('invalid codes and completed codes never start a recording; same current code is completely silent', async () => {
  const context = await setup()
  await context.manager.accept('SKU001')
  assert.equal(context.natives.length, 0)
  await context.manager.accept('SPX001')
  for (let index = 0; index < 5; index++) await context.manager.accept('SPX001')
  assert.deepEqual(context.signals, ['start']); assert.equal(context.natives[0].stops, 0)
  await context.manager.accept('SPX002')
  await context.manager.accept('SPX001'); await context.manager.accept('SPX001')
  assert.equal(context.natives.length, 2); assert.deepEqual(context.signals, ['start', 'switch', 'warning'])
  await context.manager.finish()
})

test('camera scan loop resumes after each transition: barcode A/B → small antialiased C → QR D', async () => {
  const context = await setup()
  const codes = [demoShipments[0], demoShipments[1], 'TEST26103001', 'SPX004']
  context.manager.configure(codes)
  let fixture = barcodeFixture(codes[0])
  const video = { paused: false, readyState: 2, videoWidth: fixture.width, videoHeight: fixture.height, currentTime: 0 } as HTMLVideoElement
  const canvas = { width: 0, height: 0, getContext: () => ({ drawImage: () => {}, getImageData: () => fixture }) } as unknown as HTMLCanvasElement
  let next: (() => void) | undefined
  let now = 0
  const clock: ScanScheduler = {
    now: () => now,
    schedule: (fn) => { assert.equal(next, undefined); next = fn; return 1 },
    cancel: () => { next = undefined },
  }
  let transition: Promise<void> | undefined
  const loop = new ScannerLoop(createRegionReader(video, () => ({ x: 0, y: 0, width: 1, height: 1 }), canvas), codes, (result) => {
    if (result.status === 'accepted' && result.code) {
      loop.stop()
      transition = context.manager.accept(result.code).then(() => loop.start())
    }
  }, (error) => { throw error }, clock)
  loop.start()
  try {
    // Repeated current/completed labels must not create extra files or interrupt C/D.
    for (const code of [codes[0], codes[0], codes[1], codes[1], codes[2], codes[3], codes[0]]) {
      fixture = code === codes[2] ? narrowBarcodeFixture(code) : codes.indexOf(code) < 2 ? barcodeFixture(code) : qrFixture(code)
      video.videoWidth = fixture.width; video.videoHeight = fixture.height
      for (let tick = 0; tick < 6; tick++) {
        now += 50; video.currentTime += .05
        assert.ok(next, 'scanner must keep scheduling after a transition')
        const run = next; next = undefined; run()
        await transition
      }
    }
    assert.equal(context.latest().code, 'SPX004')
    assert.deepEqual(context.signals, ['start', 'switch', 'switch', 'switch', 'warning'])
    assert.equal(context.natives.length, 4)
    await context.manager.finish()
    const records = await context.store.list()
    assert.deepEqual(records.map((item) => item.code), codes)
    assert.equal(new Set(records.map((item) => item.id)).size, 4)
    for (const [index, item] of records.entries()) {
      assert.equal(item.outcome, 'complete')
      assert.equal(await item.blob.text(), `final-${index}`)
    }
  } finally { loop.stop(); await context.manager.dispose() }
})

test('rapid B/C scans during stop are dropped, not queued; only one next recorder', async () => {
  const context = await setup(memoryStore(), (native, index) => { if (index === 0) native.autoStop = false })
  await context.manager.accept('SPX001')
  const switching = context.manager.accept('SPX002')
  await flush()
  await Promise.all([context.manager.accept('SPX003'), context.manager.accept('SPX002')])
  assert.equal(context.natives.length, 1)
  context.natives[0].data('last-A'); context.natives[0].dispatchEvent(new Event('stop'))
  await switching
  assert.equal(context.latest().code, 'SPX002'); assert.equal(context.natives.length, 2)
  await context.manager.finish()
})

test('save transaction must commit before B begins', async () => {
  const commit = deferred<void>()
  const store = memoryStore()
  const add = store.add
  store.add = async (video) => { await commit.promise; await add(video) }
  const context = await setup(store)
  await context.manager.accept('SPX001')
  const switching = context.manager.accept('SPX002')
  await flush()
  assert.equal(context.latest().status, 'saving'); assert.equal(context.natives.length, 1)
  assert.deepEqual(context.signals, ['start'])
  commit.resolve(); await switching
  assert.equal(context.natives.length, 2); assert.deepEqual(context.signals, ['start', 'switch'])
  await context.manager.finish()
})

test('quota failure preserves download/retry blob, blocks B and never reports successful switch', async () => {
  const store = memoryStore()
  const add = store.add
  store.add = async () => { throw new DOMException('quota', 'QuotaExceededError') }
  const context = await setup(store)
  await context.manager.accept('SPX001'); await context.manager.accept('SPX002')
  assert.equal(context.latest().status, 'error'); assert.equal(context.natives.length, 1)
  assert.equal(context.latest().videos.length, 0); assert.equal(context.latest().recovery.length, 1)
  assert.equal(await context.latest().recovery[0].blob.text(), 'final-0')
  assert.deepEqual(context.signals, ['start', 'warning'])
  context.manager.acknowledgeError(); await context.manager.accept('SPX003')
  assert.equal(context.natives.length, 1)
  store.add = add; await context.manager.retrySave()
  assert.equal(context.latest().recovery.length, 0); assert.equal((await store.list()).length, 1)
  context.manager.acknowledgeError(); await context.manager.accept('SPX003')
  assert.equal(context.latest().status, 'recording'); await context.manager.finish()
})

test('B start failure retains A and warns without two beeps', async () => {
  const context = await setup(memoryStore(), (native, index) => { if (index === 1) native.failStart = true })
  await context.manager.accept('SPX001'); await context.manager.accept('SPX002')
  assert.equal(context.latest().status, 'error')
  assert.equal(context.latest().videos.length, 1)
  assert.equal(context.latest().videos[0].code, 'SPX001')
  assert.deepEqual(context.signals, ['start', 'warning'])
})

test('no success signal or recording state before actual start event', async () => {
  const context = await setup(memoryStore(), (native) => { native.autoStart = false })
  const starting = context.manager.accept('SPX001')
  await flush()
  assert.equal(context.latest().status, 'starting'); assert.deepEqual(context.signals, [])
  context.natives[0].dispatchEvent(new Event('start')); await starting
  assert.equal(context.latest().status, 'recording'); assert.deepEqual(context.signals, ['start'])
  await context.manager.finish()
})

test('camera interruption during switch prevents B and preserves A', async () => {
  const context = await setup(memoryStore(), (native) => { native.autoStop = false })
  await context.manager.accept('SPX001')
  const switching = context.manager.accept('SPX002')
  await flush()
  const interrupting = context.manager.interrupt()
  context.track.readyState = 'ended'
  context.natives[0].data('recover-A'); context.natives[0].dispatchEvent(new Event('stop'))
  await Promise.all([switching, interrupting])
  assert.equal(context.latest().status, 'error'); assert.equal(context.natives.length, 1)
  assert.equal(context.latest().videos[0].outcome, 'interrupted')
  assert.deepEqual(context.signals, ['start', 'warning'])
})

test('final button during a transition stops after A without starting B', async () => {
  const context = await setup(memoryStore(), (native) => { native.autoStop = false })
  await context.manager.accept('SPX001')
  const switching = context.manager.accept('SPX002')
  await flush()
  const finishing = context.manager.finish()
  context.natives[0].data('last'); context.natives[0].dispatchEvent(new Event('stop'))
  await Promise.all([switching, finishing])
  assert.equal(context.natives.length, 1); assert.equal(context.latest().status, 'idle')
  assert.deepEqual(context.signals, ['start'])
})

test('unexpected recorder error finalizes recoverable data and latches error', async () => {
  const context = await setup()
  await context.manager.accept('SPX001')
  context.natives[0].data('part-')
  context.natives[0].dispatchEvent(new Event('error'))
  await context.manager.interrupt()
  assert.equal(context.latest().status, 'error')
  assert.equal(await context.latest().videos[0].blob.text(), 'part-final-0')
  assert.equal(context.latest().videos[0].outcome, 'incomplete')
  assert.deepEqual(context.signals, ['start', 'warning'])
})

test('missing stop event times out as incomplete, releases source and cannot start another recorder', async () => {
  const context = await setup(memoryStore(), (native) => { native.autoStop = false })
  await context.manager.accept('SPX001'); context.natives[0].data('partial')
  await context.manager.accept('SPX002')
  assert.equal(context.latest().status, 'error'); assert.equal(context.track.readyState, 'ended')
  assert.equal(context.latest().videos[0].outcome, 'incomplete')
  context.manager.acknowledgeError(); await context.manager.accept('SPX003')
  assert.equal(context.natives.length, 1)
})

test('empty video is not marked saved; storage read failure blocks recording', async () => {
  const context = await setup(memoryStore(), (native) => { native.autoStop = false })
  await context.manager.accept('SPX001')
  const finish = context.manager.finish(); await flush()
  context.natives[0].dispatchEvent(new Event('stop')); await finish
  assert.equal(context.latest().status, 'error'); assert.equal(context.latest().videos.length, 0)
  const failed = await setup({ list: async () => { throw new Error('db') }, add: async () => {} })
  await failed.manager.accept('SPX001'); assert.equal(failed.natives.length, 0); assert.equal(failed.latest().status, 'error')
})

test('IndexedDB add never overwrites an existing session', async () => {
  const store = new LocalVideoStore(`packguard-duplicate-${crypto.randomUUID()}`)
  const context = await setup(store)
  await context.manager.accept('SPX001'); await context.manager.finish()
  const original = (await store.list())[0]
  await assert.rejects(store.add({ ...original, blob: new Blob(['replacement']) }))
  assert.equal(await (await store.list())[0].blob.text(), 'final-0')
  store.close()
})

test('MIME feature detection prefers supported MP4, falls back to WebM and rejects no support', () => {
  assert.deepEqual(supportedMimeTypes(undefined), [])
  assert.deepEqual(supportedMimeTypes({ isTypeSupported: (type) => type === 'video/mp4' }), ['video/mp4'])
  assert.deepEqual(supportedMimeTypes({ isTypeSupported: (type) => type === 'video/webm' }), ['video/webm'])
  assert.deepEqual(supportedMimeTypes({ isTypeSupported: () => false }), [])
})

test('adapter retains all chunks including final event, stop is idempotent', async () => {
  const native = new TestRecorder(); native.autoStop = false
  const session = new RecorderSession(native, () => {})
  await session.start(); native.data('one-'); native.data('two-')
  const stopping = session.stop()
  assert.equal(session.stop(), stopping); assert.equal(native.stops, 1)
  native.data('last'); native.dispatchEvent(new Event('stop'))
  const output = await stopping
  assert.equal(await output.blob.text(), 'one-two-last'); assert.equal(output.complete, true)
})

test('queued start event after native recorder already stopped cannot report success', async () => {
  const native = new TestRecorder(); native.autoStart = false
  const session = new RecorderSession(native, () => {}, undefined, 20)
  const starting = session.start()
  native.state = 'inactive'
  native.dispatchEvent(new Event('start'))
  native.dispatchEvent(new Event('stop'))
  await assert.rejects(starting)
  assert.equal((await session.stop()).complete, false)
})

test('MVP integration: a blocked upload of A does not delay recording B or switching to C', async () => {
  const identity = { shopId: 'test-shop', userId: 'test-user', employeeCode: 'TEST-NV' }
  const store = new LocalVideoStore(`test-${crypto.randomUUID()}`, identity)
  const context = await setup(store, undefined, identity)
  const gate = deferred<void>(), uploading = deferred<void>()
  const cloudFiles = new Set<string>()
  const queue = new SyncQueue(store, {
    prepare: async () => {}, status: async () => {}, confirm: async (video) => cloudFiles.has(video.id),
    upload: async (video) => { if (video.code === 'SPX001') { uploading.resolve(); await gate.promise }; cloudFiles.add(video.id) },
  })
  await context.manager.accept('SPX001'); await context.manager.accept('SPX002')
  const pendingUpload = queue.run(); await uploading.promise
  assert.equal(context.latest().code, 'SPX002'); assert.equal(context.latest().status, 'recording')
  await context.manager.accept('SPX003')
  assert.equal(context.latest().code, 'SPX003'); assert.equal(context.latest().status, 'recording')
  assert.deepEqual(context.signals, ['start', 'switch', 'switch'])
  await context.manager.finish()
  assert.equal((await store.list()).length, 3)
  gate.resolve(); await pendingUpload
  assert.ok((await store.list()).every((v) => v.syncStatus === 'synced' && v.userId === identity.userId && v.employeeCode === identity.employeeCode && v.blob.size > 0))
  await queue.stop(); await context.manager.dispose(); store.close()
})

test('cloud-completed code only records after explicit retake; previous original remains', async () => {
  const context = await setup()
  context.manager.markCompleted(['SPX001'])
  await context.manager.accept('SPX001'); assert.equal(context.natives.length, 0)
  context.manager.allowRetake('SPX001'); await context.manager.accept('SPX001'); await context.manager.finish()
  await context.manager.accept('SPX001'); assert.equal(context.natives.length, 1)
  context.manager.allowRetake('SPX001'); await context.manager.accept('SPX001'); await context.manager.finish()
  const files = await context.store.list()
  assert.equal(files.length, 2); assert.notEqual(files[0].id, files[1].id)
  assert.equal(await files[0].blob.text(), 'final-0'); assert.equal(await files[1].blob.text(), 'final-1')
})

test('a new shipment needs a server response and only one confirmation can switch the recording', async () => {
  const ctx = await setup()
  await ctx.manager.accept('SPX001')
  const response = deferred<'pending'>()
  const check = ctx.manager.confirmNew('NEW_02', () => response.promise)
  assert.equal(await ctx.manager.confirmNew('NEW_03', async () => 'pending'), 'cancelled')
  await ctx.manager.accept('SPX003')
  assert.equal(ctx.latest().code, 'SPX001')
  assert.equal(ctx.natives[0].stops, 0)
  assert.deepEqual(ctx.signals, ['start'])
  response.resolve('pending')
  assert.equal(await check, 'confirmed')
  assert.equal(ctx.latest().code, 'NEW_02')
  assert.deepEqual(ctx.signals, ['start', 'switch'])
  await ctx.manager.finish()
  assert.deepEqual((await ctx.store.list()).map(v => v.code), ['SPX001', 'NEW_02'])
})

test('only a committed scan switch marks the outgoing order, including a delayed confirmation', async () => {
  const ctx = await setup()
  await ctx.manager.accept('SPX001')
  await ctx.manager.accept('SPX001', ctx.advance(1000))
  await ctx.manager.accept('SPX002', ctx.advance(1000))
  const seen = ctx.advance(2400)
  ctx.advance(1500) // Wait for the operator.
  const delayed = deferred<'pending'>()
  const check = ctx.manager.confirmNew('NEW', () => delayed.promise, seen)
  assert.equal(ctx.natives[1].stops, 0)
  ctx.advance(800) // Wait for the server.
  delayed.resolve('pending')
  assert.equal(await check, 'confirmed')
  await ctx.manager.finish()
  const [first, second, last] = await ctx.store.list()
  assert.equal(first.durationMs, 1400)
  assert.ok(first.excludeTailMs! >= 600)
  assert.equal(second.durationMs, 1800)
  assert.ok(second.excludeTailMs! >= 2900)
  assert.equal(last.excludeTailMs, undefined)
  assert.deepEqual(ctx.signals, ['start', 'switch', 'switch'])
})

test('a frozen network feed retains the partial file without counting the watchdog timeout', async () => {
  const ctx = await setup()
  await ctx.manager.accept('SPX001')
  const lastFrame = ctx.advance(2300)
  ctx.advance(5000)
  await ctx.manager.interrupt(undefined, lastFrame)
  const [video] = await ctx.store.list()
  assert.equal(video.outcome, 'interrupted')
  assert.equal(video.durationMs, 2300)
  assert.equal(video.excludeTailMs, undefined)
  assert.equal(await video.blob.text(), 'final-0')
})

test('rejected or failed confirmations never remove footage from the current order', async () => {
  const ctx = await setup()
  await ctx.manager.accept('SPX001')
  await ctx.manager.confirmNew('DONE', async () => 'completed', 11)
  await ctx.manager.confirmNew('ERROR', async () => { throw Error('offline') }, 12)
  await ctx.manager.finish()
  const [last] = await ctx.store.list()
  assert.equal(last.excludeTailMs, undefined)
})

test('an empty shipment list supports a first confirmation, but never accepts unknown codes automatically', async () => {
  const ctx = await setup()
  ctx.manager.configure([])
  await ctx.manager.accept('001')
  assert.equal(ctx.natives.length, 0)
  assert.equal(await ctx.manager.confirmNew('001', async () => 'pending'), 'confirmed')
  assert.equal(ctx.latest().code, '001')
  assert.deepEqual(ctx.signals, ['start'])
  await ctx.manager.finish()
  assert.equal(await ctx.manager.confirmNew('001', async () => 'pending'), 'processed')
  assert.equal(ctx.natives.length, 1)
})

test('invalid input, completed shipments and request failures leave the current video running', async () => {
  const ctx = await setup()
  await ctx.manager.accept('SPX001')
  assert.equal(await ctx.manager.confirmNew('bad input', async () => 'pending'), 'cancelled')
  assert.equal(await ctx.manager.confirmNew('NEW', async () => { throw new Error('offline') }), 'failed')
  assert.equal(await ctx.manager.confirmNew('DONE', async () => 'completed'), 'processed')
  assert.equal(await ctx.manager.confirmNew('STOPPED', async () => 'interrupted'), 'processed')
  assert.equal(ctx.natives[0].stops, 0)
  assert.equal(ctx.latest().code, 'SPX001')
  assert.equal(await ctx.manager.confirmNew('NEW', async () => 'pending'), 'confirmed')
  await ctx.manager.finish()
  assert.equal(ctx.natives.length, 2)
})

for (const action of ['finish', 'interrupt', 'dispose'] as const) {
  test('a late confirmation cannot open a recording after ' + action, async () => {
    const ctx = await setup()
    await ctx.manager.accept('SPX001')
    const response = deferred<'pending'>()
    const pending = ctx.manager.confirmNew('NEW', () => response.promise)
    await ctx.manager[action]()
    response.resolve('pending')
    assert.equal(await pending, 'cancelled')
    assert.equal(ctx.natives.length, 1)
    assert.equal((await ctx.store.list()).length, 1)
    assert.ok(!ctx.signals.includes('switch'))
  })
}
