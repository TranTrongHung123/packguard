import test from 'node:test'
import assert from 'node:assert/strict'
import { containRect, defaultRegion, minimumRegionSize, transformRegion, type RegionAction } from '../src/features/camera/scan-region.ts'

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
