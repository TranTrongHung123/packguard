import test from 'node:test'
import assert from 'node:assert/strict'
import {
  containRect,
  previewSize,
  defaultRegion,
  portraitRegion,
  minimumRegionSize,
  transformRegion,
  type RegionAction,
} from '../src/features/camera/scan-region.ts'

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

test('the camera keeps its last aspect ratio across stop, permission and restart', () => {
  const last = { width: 960, height: 1280, landscape: false }
  assert.deepEqual(previewSize(false, null), { width: 9, height: 16 })
  assert.deepEqual(previewSize(true, null), { width: 16, height: 9 })
  assert.deepEqual(previewSize(false, last), { width: 960, height: 1280 })
  assert.deepEqual(previewSize(true, last), { width: 1280, height: 960 })
  const before = containRect(365, 605, last.width, last.height)
  const stopped = previewSize(false, last)
  assert.deepEqual(containRect(365, 605, stopped.width, stopped.height), before)
})
