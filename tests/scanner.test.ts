import test from 'node:test'
import assert from 'node:assert/strict'
import { createBarcodeDecoder, createRegionReader } from '../src/features/scanner/zxing-reader.ts'
import { barcodeFixture, narrowBarcodeFixture } from './fixtures/code128.mjs'
import { qrFixture } from './fixtures/qr.mjs'
import { ScanPolicy, demoShipments } from '../src/features/scanner/scan-policy.ts'
import { pixelCrop, drawScanRegion } from '../src/features/scanner/crop.ts'
import { ScannerLoop, type ScanScheduler } from '../src/features/scanner/scanner-loop.ts'

test('a switch retains the time of the first matching frame, before decoding or confirmation', () => {
  let now = 0
  let tick!: () => void
  let frame: string | null | undefined
  const reports: [string, number][] = []
  const loop = new ScannerLoop(() => {
    now += 30 // time spent in the decoder
    return frame
  }, ['B'], (scan, firstSeenAt) => {
    if (scan.count === 2) reports.push([scan.status, firstSeenAt])
  }, (error) => { throw error }, {
    schedule(fn) { tick = fn; return 1 }, cancel() {}, now: () => now,
  })
  loop.start()
  for (frame of ['B', null, 'B', undefined, 'B', 'NEW', 'NEW']) tick()
  loop.stop()
  assert.deepEqual(reports, [['accepted', 60], ['invalid', 150]])
})

test('stable reads, duplicate suppression, invalid product, misses and stale evidence', () => {
  const policy = new ScanPolicy(demoShipments)
  assert.equal(policy.observe('SPX001', 0).status, 'candidate')
  assert.equal(policy.observe('SPX001', 50).status, 'accepted')
  assert.equal(policy.observe('SPX001', 100).status, 'duplicate')
  assert.equal(policy.observe('SPX001', 480).status, 'duplicate')
  assert.equal(policy.observe('SKU001', 640).status, 'invalid')
  assert.equal(policy.observe('spx001', 800).status, 'invalid')
  assert.equal(policy.observe('SPX001 ', 960).status, 'invalid')
  policy.observe('SPX002', 1120)
  policy.observe(null, 1280)
  assert.equal(policy.observe('SPX002', 1440).count, 1)
  assert.equal(policy.observe('SPX002', 2440).count, 1)
  assert.equal(policy.observe('SPX003', 2600).count, 1)
  assert.equal(policy.observe('SPX003', 2600).count, 1)
})

test('fast confirmation still rejects a single read, repeated timestamp, alternating codes and misses', () => {
  const policy = new ScanPolicy(demoShipments)
  assert.equal(policy.observe('SPX001', 0).status, 'candidate')
  assert.equal(policy.observe('SPX001', 0).count, 1)
  assert.equal(policy.observe('SPX002', 50).status, 'candidate')
  assert.equal(policy.observe('SPX001', 100).status, 'candidate')
  assert.equal(policy.observe(null, 150).status, 'searching')
  assert.equal(policy.observe('SPX001', 200).status, 'candidate')
  assert.equal(policy.observe('SKU001', 250).status, 'invalid')
  assert.equal(policy.observe('SPX001', 300).status, 'candidate')
  assert.equal(policy.observe('SPX001', 350).status, 'accepted')
})

test('ROI pixels round inward and clip to camera image, independent of CSS size', () => {
  assert.deepEqual(pixelCrop({ x: .2, y: .35, width: .6, height: .3 }, 1920, 1080), { x: 384, y: 378, width: 1152, height: 323 })
  assert.deepEqual(pixelCrop({ x: -.1, y: 0, width: 2, height: 2 }, 100, 80), { x: 0, y: 0, width: 100, height: 80 })
  assert.equal(pixelCrop({ x: 2, y: 0, width: 1, height: 1 }, 100, 80), null)
  assert.equal(pixelCrop({ x: 0, y: 0, width: 1, height: 1 }, 0, 0), null)
})

test('crop → actual ZXing Browser decode → stable whitelist decision; outside ROI excluded', () => {
  const fixture = barcodeFixture('SPX001')
  // Two halves: left is blank; right contains a real Code 128 fixture.
  let pixels = new Uint8ClampedArray()
  const video = { paused: false, readyState: 2, videoWidth: fixture.width * 2, videoHeight: fixture.height } as HTMLVideoElement
  const canvas = { width: 0, height: 0, getContext: () => ({
    drawImage: (_video: unknown, x: number, _y: number, width: number, height: number) => {
      assert.equal(width, fixture.width); assert.equal(height, fixture.height)
      pixels = x === fixture.width ? fixture.data : new Uint8ClampedArray(width * height * 4).fill(255)
    },
    getImageData: () => ({ data: pixels }),
  }) } as unknown as HTMLCanvasElement
  const reader = createBarcodeDecoder()
  const policy = new ScanPolicy(demoShipments)
  assert.equal(drawScanRegion(video, canvas, { x: 0, y: 0, width: .5, height: 1 }), true)
  assert.throws(() => reader.decodeFromCanvas(canvas))
  const decisions = [0, 50, 100].map((time) => {
    drawScanRegion(video, canvas, { x: .5, y: 0, width: .5, height: 1 })
    return policy.observe(reader.decodeFromCanvas(canvas).getText(), time).status
  })
  assert.deepEqual(decisions, ['candidate', 'accepted', 'duplicate'])
})

test('all printed barcode fixtures decode to their exact values', () => {
  for (const code of [...demoShipments, 'SKU001']) {
    const fixture = barcodeFixture(code)
    const canvas = { ...fixture, getContext: () => ({ getImageData: () => fixture }) } as unknown as HTMLCanvasElement
    assert.equal(createBarcodeDecoder().decodeFromCanvas(canvas).getText(), code)
  }
})

test('small antialiased Code 128 labels decode without modifying source pixels', () => {
  const fixture = narrowBarcodeFixture('TEST26103001')
  const original = new Uint8ClampedArray(fixture.data)
  const reader = createBarcodeDecoder()
  for (const dimmed of [false, true]) {
    const data = dimmed ? fixture.data.map((value, index) => index % 4 === 3 ? 255 : Math.round(40 + value * .65)) : fixture.data
    const before = new Uint8ClampedArray(data)
    let pixelReads = 0
    const canvas = { ...fixture, getContext: () => ({ getImageData: () => { pixelReads++; return { data } } }) } as unknown as HTMLCanvasElement
    assert.equal(reader.decodeFromCanvas(canvas).getText(), 'TEST26103001')
    assert.equal(pixelReads, 1, 'normal and contrast attempts share the same captured pixels')
    assert.deepEqual(data, before)
  }
  assert.deepEqual(fixture.data, original)
})

test('one decoder reads barcode A/B then QR C, and QR still requires the exact whitelist', () => {
  const reader = createBarcodeDecoder()
  const policy = new ScanPolicy(demoShipments)
  let now = 0
  for (const [code, fixture] of [
    ['SPX001', barcodeFixture('SPX001')],
    ['SPX002', barcodeFixture('SPX002')],
    ['SPX003', qrFixture('SPX003')],
    ['SKU001', qrFixture('SKU001')],
    ['https://example.invalid/SPX003', qrFixture('https://example.invalid/SPX003')],
  ] as const) {
    const canvas = { ...fixture, getContext: () => ({ getImageData: () => fixture }) } as unknown as HTMLCanvasElement
    const decoded = reader.decodeFromCanvas(canvas).getText()
    assert.equal(decoded, code)
    policy.observe(decoded, now += 50)
    assert.equal(policy.observe(decoded, now += 50).status, demoShipments.includes(code) ? 'accepted' : 'invalid')
  }
})

test('reader rejects stale camera frames and invalidates evidence when ROI changes', () => {
  const fixture = barcodeFixture('SPX001')
  const video = { paused: false, readyState: 2, videoWidth: fixture.width, videoHeight: fixture.height, currentTime: 1 } as HTMLVideoElement
  const canvas = { width: 0, height: 0, getContext: () => ({ drawImage: () => {}, getImageData: () => fixture }) } as unknown as HTMLCanvasElement
  let region = { x: 0, y: 0, width: 1, height: 1 }
  const read = createRegionReader(video, () => region, canvas)
  assert.equal(read(), 'SPX001') // no discarded frame at initialization
  assert.equal(read(), undefined) // same video frame cannot supply fresh evidence
  video.currentTime = 2
  assert.equal(read(), 'SPX001')
  region = { ...region, x: .1, width: .9 }
  assert.equal(read(), null)
  assert.equal(read(), undefined)
  video.currentTime = 3
  assert.equal(read(), 'SPX001')
})

test('50ms polling confirms two fresh frames and skips old frames without losing or extending evidence', () => {
  const fixture = barcodeFixture('SPX001')
  const video = { paused: false, readyState: 2, videoWidth: fixture.width, videoHeight: fixture.height, currentTime: 1 } as HTMLVideoElement
  const canvas = { width: 0, height: 0, getContext: () => ({ drawImage: () => {}, getImageData: () => fixture }) } as unknown as HTMLCanvasElement
  let next: (() => void) | undefined
  let now = 0
  const results: string[] = []
  const clock: ScanScheduler = { now: () => now, schedule: (fn) => { assert.equal(next, undefined); next = fn; return 1 }, cancel: () => { next = undefined } }
  const loop = new ScannerLoop(createRegionReader(video, () => ({ x: 0, y: 0, width: 1, height: 1 }), canvas), demoShipments, (result) => results.push(result.status), (error) => { throw error }, clock)
  const tick = () => { now += 50; const fn = next!; next = undefined; fn() }
  loop.start()
  tick()
  assert.deepEqual(results, ['candidate'])
  video.currentTime += .05; tick()
  assert.equal(now, 100)
  assert.deepEqual(results, ['candidate', 'accepted'])
  loop.stop(); loop.start()
  video.currentTime += .05; tick()
  tick() // Camera has not supplied a new frame; must neither accept nor clear the candidate.
  assert.equal(results.at(-1), 'candidate')
  video.currentTime += .1; tick()
  assert.equal(results.at(-1), 'accepted')
  loop.stop(); loop.start()
  video.currentTime += .05; tick()
  for (let index = 0; index < 20; index++) tick() // Frozen camera cannot keep old evidence fresh.
  video.currentTime += 1; tick()
  assert.equal(results.at(-1), 'candidate')
  loop.stop()
  assert.equal(next, undefined)
})

test('default scheduler waits 50ms between attempts and cancels on stop', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let reads = 0
  const loop = new ScannerLoop(() => { reads++; return null }, demoShipments, () => {}, (error) => { throw error })
  loop.start()
  t.mock.timers.tick(49)
  assert.equal(reads, 0)
  t.mock.timers.tick(1)
  assert.equal(reads, 1)
  t.mock.timers.tick(50)
  assert.equal(reads, 2)
  loop.stop()
  t.mock.timers.tick(1000)
  assert.equal(reads, 2)
})

test('continuous loop has one scheduled decode; stop cancels and decoder error is reported', () => {
  let next: (() => void) | undefined
  let now = 0
  let reads = 0
  let errors = 0
  const accepted: string[] = []
  const clock: ScanScheduler = { now: () => now, schedule: (fn) => { assert.equal(next, undefined); next = fn; return 1 }, cancel: () => { next = undefined } }
  const loop = new ScannerLoop(() => { reads++; return 'SPX001' }, demoShipments, (result) => { if (result.status === 'accepted') accepted.push(result.code!) }, () => { errors++ }, clock)
  loop.start(); loop.start()
  for (let index = 0; index < 5; index++) { const fn = next!; next = undefined; fn(); now += 160 }
  loop.stop()
  assert.equal(next, undefined); assert.equal(reads, 5); assert.deepEqual(accepted, ['SPX001'])
  const broken = new ScannerLoop(() => { throw new Error('canvas failure') }, demoShipments, () => {}, () => { errors++ }, clock)
  broken.start(); const fn = next!; next = undefined; fn()
  assert.equal(errors, 1); assert.equal(next, undefined)
})
