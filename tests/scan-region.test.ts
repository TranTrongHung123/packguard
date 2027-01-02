import test from 'node:test'
import assert from 'node:assert/strict'
import {
  containRect,
  defaultRegion,
  portraitRegion,
  minimumRegionSize,
  transformRegion,
  type RegionAction,
} from '../src/features/camera/scan-region.ts'
import { observeVideoSize } from '../src/features/camera/video-size.ts'

test('dragging clamps to all image edges without changing size', () => {
  const topLeft = transformRegion(defaultRegion, 'move', -100, -100)
  assert.equal(topLeft.x, 0)
  assert.equal(topLeft.y, 0)
  const bottomRight = transformRegion(defaultRegion, 'move', 100, 100)
  assert.equal(bottomRight.x + bottomRight.width, 1)
  assert.equal(bottomRight.y + bottomRight.height, 1)
  assert.equal(bottomRight.width, defaultRegion.width)
})

test('all resize corners stay bounded and cannot collapse or invert', () => {
  for (const action of ['nw', 'ne', 'sw', 'se'] as RegionAction[]) {
    for (const dx of [-10, -0.2, 0, 0.2, 10]) {
      for (const dy of [-10, -0.2, 0, 0.2, 10]) {
        const result = transformRegion(defaultRegion, action, dx, dy)
        assert.ok(result.x >= 0 && result.y >= 0)
        assert.ok(result.width >= minimumRegionSize - 1e-10)
        assert.ok(result.height >= minimumRegionSize - 1e-10)
        assert.ok(result.x + result.width <= 1 + 1e-10)
        assert.ok(result.y + result.height <= 1 + 1e-10)
        if (action.includes('w')) assert.ok(Math.abs(result.x + result.width - 0.8) < 1e-10)
        if (action.includes('n')) assert.ok(Math.abs(result.y + result.height - 0.65) < 1e-10)
      }
    }
  }
})

test('overlay excludes letterboxing in portrait and landscape', () => {
  assert.deepEqual(containRect(400, 600, 1920, 1080), { left: 0, top: 187.5, width: 400, height: 225 })
  assert.deepEqual(containRect(800, 450, 1080, 1920), { left: 273.4375, top: 0, width: 253.125, height: 450 })
  assert.deepEqual(containRect(400, 600, 0, 0), { left: 0, top: 0, width: 0, height: 0 })
})

test('preview uses the full available area without cropping and centers the portrait scan target', () => {
  for (const [width, height, vw, vh] of [
    [390, 680, 1080, 1920],
    [355, 495, 720, 1280],
    [720, 338, 1920, 1080],
    [988, 670, 640, 480],
  ]) {
    const fit = containRect(width, height, vw, vh)
    assert.ok(Math.abs(fit.width / fit.height - vw / vh) < 1e-10)
    assert.ok(fit.width <= width + 1e-9 && fit.height <= height + 1e-9)
    assert.ok(Math.abs(fit.width - width) < 1e-9 || Math.abs(fit.height - height) < 1e-9)
  }
  assert.equal(portraitRegion.x + portraitRegion.width / 2, 0.5)
  assert.equal(portraitRegion.y + portraitRegion.height / 2, 0.5)
  assert.ok(portraitRegion.width > defaultRegion.width)
  assert.ok(portraitRegion.height >= minimumRegionSize)
})

test('reopening realigns the scan overlay when the stream initially reports the previous orientation', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const video = Object.assign(new EventTarget(), { videoWidth: 960, videoHeight: 540 })
  const measurements: ReturnType<typeof containRect>[] = []
  function start() {
    return observeVideoSize(video as HTMLVideoElement, () => {
      measurements.push(containRect(370, 576, video.videoWidth, video.videoHeight))
    })
  }
  const stop = start()
  assert.deepEqual(measurements[0], containRect(370, 576, 960, 540))
  stop()
  const stopAgain = start()
  assert.equal(measurements.length, 2)
  video.videoWidth = 540
  video.videoHeight = 960
  t.mock.timers.tick(250)
  assert.deepEqual(measurements.at(-1), { width: 324, height: 576, left: 23, top: 0 })
  t.mock.timers.tick(1000)
  assert.equal(measurements.length, 3)
  video.videoWidth = 1280
  video.videoHeight = 720
  video.dispatchEvent(new Event('resize'))
  assert.deepEqual(measurements.at(-1), containRect(370, 576, 1280, 720))
  stopAgain()
  video.videoWidth = 0
  video.dispatchEvent(new Event('resize'))
  t.mock.timers.tick(1000)
  assert.equal(measurements.length, 4)
})
