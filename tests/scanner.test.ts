import test from 'node:test'
import assert from 'node:assert/strict'
import { createBarcodeDecoder, createRegionReader } from '../src/features/scanner/zxing-reader.ts'
import { barcodeFixture, narrowBarcodeFixture } from './fixtures/code128.mjs'
import { qrFixture } from './fixtures/qr.mjs'
import { ScanPolicy, demoShipments } from '../src/features/scanner/scan-policy.ts'
import { pixelCrop, drawScanRegion } from '../src/features/scanner/crop.ts'
import { ScannerLoop, type ScanScheduler } from '../src/features/scanner/scanner-loop.ts'

test('stable reads, duplicate suppression, invalid product, misses and stale evidence', () => {
  const policy = new ScanPolicy(demoShipments)
  assert.equal(policy.observe('SPX001', 0).status, 'candidate')
  assert.equal(policy.observe('SPX001', 160).status, 'candidate')
  assert.equal(policy.observe('SPX001', 320).status, 'accepted')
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
  const decisions = [0, 160, 320].map((time) => {
    drawScanRegion(video, canvas, { x: .5, y: 0, width: .5, height: 1 })
    return policy.observe(reader.decodeFromCanvas(canvas).getText(), time).status
  })
  assert.deepEqual(decisions, ['candidate', 'candidate', 'accepted'])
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
    const canvas = { ...fixture, getContext: () => ({ getImageData: () => ({ data }) }) } as unknown as HTMLCanvasElement
    assert.equal(reader.decodeFromCanvas(canvas).getText(), 'TEST26103001')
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
    policy.observe(decoded, now += 160)
    policy.observe(decoded, now += 160)
    assert.equal(policy.observe(decoded, now += 160).status, demoShipments.includes(code) ? 'accepted' : 'invalid')
  }
})

test('reader rejects stale camera frames and invalidates evidence when ROI changes', () => {
  const fixture = barcodeFixture('SPX001')
  const video = { paused: false, readyState: 2, videoWidth: fixture.width, videoHeight: fixture.height, currentTime: 1 } as HTMLVideoElement
  const canvas = { width: 0, height: 0, getContext: () => ({ drawImage: () => {}, getImageData: () => fixture }) } as unknown as HTMLCanvasElement
  let region = { x: 0, y: 0, width: 1, height: 1 }
  const read = createRegionReader(video, () => region, canvas)
  assert.equal(read(), null) // geometry initialization
  assert.equal(read(), 'SPX001')
  assert.equal(read(), null) // same video frame cannot supply fresh evidence
  video.currentTime = 2
  assert.equal(read(), 'SPX001')
  region = { ...region, x: .1, width: .9 }
  assert.equal(read(), null)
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
