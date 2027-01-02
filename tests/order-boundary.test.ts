import test from 'node:test'
import assert from 'node:assert/strict'
import { barcodeFixture } from './fixtures/code128.mjs'
import { qrFixture } from './fixtures/qr.mjs'
import { frameLabels } from '../src/features/recording/frame-labels.ts'
import { OrderBoundary } from '../src/features/recording/order-boundary.ts'
import { orderTiming } from '../src/features/recording/order-video.ts'
import { createRegionReader } from '../src/features/scanner/zxing-reader.ts'
import { portraitRegion } from '../src/features/camera/scan-region.ts'

test('a label above the portrait scan box gives timing evidence only, without firing the live reader', () => {
  const next = 'TEST002'
  const width = 720, height = 1280
  for (const label of [barcodeFixture(next), qrFixture(next)]) {
    const data = new Uint8ClampedArray(width * height * 4).fill(255)
    for (let y = 0; y < label.height; y++) {
      data.set(label.data.subarray(y * label.width * 4, (y + 1) * label.width * 4), ((y + 100) * width + 50) * 4)
    }
    const video = { paused: false, readyState: 2, videoWidth: width, videoHeight: height, currentTime: 1 }
    const canvas = {
      getContext: () => ({
        drawImage(_: unknown, x: number, y: number) { assert.ok(y > label.height + 100); assert.ok(x >= 0) },
        getImageData: () => ({ data: new Uint8ClampedArray(576 * 306 * 4).fill(255) }),
      }),
    }
    const read = createRegionReader(video as HTMLVideoElement, () => portraitRegion, canvas as unknown as HTMLCanvasElement)
    assert.equal(read(), null)
    assert.deepEqual(frameLabels({ width, height, data }), [next])
  }
})

test('a prolonged pan to B ends A at the last pre-pan frame, even with misses before alignment', () => {
  const boundary = new OrderBoundary('A')
  boundary.observe(5400, ['A'], false)
  boundary.observe(6000, [], false)
  boundary.observe(6250, [], true)
  boundary.observe(6500, [], true)
  boundary.observe(8000, ['B'], true)
  for (let at = 8500; at < 16500; at += 500) boundary.observe(at, at === 10000 ? [] : ['B'], false)
  const at = boundary.switchTime('B', 16764)
  const timing = orderTiming({ startedMono: 0, stopRequestedMono: 16940 }, at)
  assert.deepEqual(timing, { durationMs: 6000, excludeTailMs: 10940 })
  assert.equal(boundary.switchTime('C', 16764), 16764)
})

test('a single read, an old label, a second parcel or a return to A never backdates a switch', () => {
  const boundary = new OrderBoundary('A')
  boundary.observe(0, ['A'], false)
  boundary.observe(1000, ['B'], true)
  boundary.observe(1000, ['B'], true)
  assert.equal(boundary.switchTime('B', 1400), 1400)
  boundary.observe(1400, ['B'], false)
  assert.equal(boundary.switchTime('B', 1600), 1000)
  assert.equal(boundary.switchTime('B', 5000), 5000)
  boundary.observe(6000, ['B'], false)
  assert.equal(boundary.switchTime('B', 6100), 6100)
  boundary.observe(6250, ['B'], false)
  boundary.observe(6500, ['A', 'B'], false)
  assert.equal(boundary.switchTime('B', 6700), 6700)
  boundary.observe(7000, ['B'], false)
  boundary.observe(7250, ['B'], false)
  boundary.observe(7500, ['A'], false)
  assert.equal(boundary.switchTime('B', 7700), 7700)
})

test('a stationary neighbouring label present from the start cannot erase the outgoing order', () => {
  const boundary = new OrderBoundary('A')
  for (let t = 0; t < 30000; t += 250) boundary.observe(t, ['B'], false)
  assert.equal(boundary.switchTime('B', 30000), 30000)
})

test('repeated sightings survive a focus gap only if that label returns before the actual scan', () => {
  const boundary = new OrderBoundary('A')
  boundary.observe(5200, ['A'], false)
  for (const at of [8200, 8550, 9250, 9600]) boundary.observe(at, ['B'], false)
  boundary.observe(11700, [], false)
  assert.equal(boundary.switchTime('B', 12000), 12000)
  boundary.observe(12400, ['B'], false)
  boundary.observe(12800, ['B'], false)
  assert.equal(boundary.switchTime('B', 13100), 8200)
})
