import assert from 'node:assert/strict'
import test from 'node:test'
import { matchesVideo, recordingsByCode, shipmentBadge } from '../src/features/employee/recording-links.ts'

const local = { code: 'TEST-01', startedAt: 1, outcome: 'complete', syncStatus: 'pending' } as const

test('shipment links select exact codes, normal search still accepts parts of a code', () => {
  assert.equal(matchesVideo('TEST-01', 'TEST-01', 'TEST-01'), true)
  assert.equal(matchesVideo('TEST-010', 'TEST-01', 'TEST-01'), false)
  assert.equal(matchesVideo('test-01', 'TEST-01', 'TEST-01'), false)
  assert.equal(matchesVideo('TEST-010', 'test-0', 'TEST-01'), true)
  assert.equal(matchesVideo('TEST-010', ''), true)
})

test('local recordings explain pending shipments without declaring them complete', () => {
  assert.equal(shipmentBadge('pending').label, 'Chờ đóng')
  assert.equal(shipmentBadge('pending', local).label, 'Chờ đồng bộ')
  assert.equal(shipmentBadge('pending', { ...local, syncStatus: 'uploading' }).label, 'Đang tải lên')
  assert.equal(shipmentBadge('pending', { ...local, syncStatus: 'error' }).tone, 'error')
  assert.equal(shipmentBadge('pending', { ...local, syncStatus: 'synced' }).label, 'Đã quay')
  assert.equal(shipmentBadge('pending', { ...local, outcome: 'incomplete' }).label, 'Chờ đóng')
  assert.equal(shipmentBadge('completed', local).label, 'Đã đóng')
  assert.equal(shipmentBadge('interrupted', local).label, 'Gián đoạn')
})

test('the shipment badge follows the newest complete take even after an interrupted retake', () => {
  const newer = { ...local, startedAt: 2, syncStatus: 'uploading' as const }
  const interrupted = { ...local, startedAt: 3, outcome: 'interrupted' as const }
  for (const takes of [
    [newer, local, interrupted],
    [interrupted, local, newer],
  ]) {
    const recordings = recordingsByCode(takes)
    assert.equal(recordings.size, 1)
    assert.equal(recordings.get(local.code), newer)
    assert.equal(recordings.get('TEST-010'), undefined)
  }
})
