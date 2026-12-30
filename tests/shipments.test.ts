import test from 'node:test'
import assert from 'node:assert/strict'
import { isShipmentCode, parseShipments } from '../src/features/employee/shipment-code.ts'
import { ScanPolicy } from '../src/features/scanner/scan-policy.ts'
import { formatDuration } from '../src/features/recording/presentation.ts'

test('one-column CSV preserves zeros, trims quotes and counts duplicates', () => {
  assert.deepEqual(parseShipments('\uFEFF"Mã vận đơn"\r\n"000123"\r\nTEST_b-1\n 000123 \n'), {
    codes: ['000123', 'TEST_b-1'],
    repeated: 1,
    error: '',
  })
  assert.deepEqual(parseShipments('tracking_code\nX\nY').codes, ['X', 'Y'])
})

test('invalid rows and oversized lists cannot silently become tracking codes', () => {
  for (const value of ['A,B', 'A\tB', 'A B', '=1+2', 'X'.repeat(81)]) {
    assert.equal(isShipmentCode(value), false)
    assert.match(parseShipments('A\n' + value).error, /Dòng 2/)
  }
  assert.equal(isShipmentCode('a'.repeat(80)), true)
  assert.ok(parseShipments(Array.from({ length: 1001 }, (_, i) => 'X' + i).join('\n')).error)
})

test('a proposal requires two independent matching frames and never becomes a known scan', () => {
  const policy = new ScanPolicy([])
  assert.equal(policy.observe('NEW', 1).count, 1)
  assert.equal(policy.observe('NEW', 1).count, 1)
  assert.equal(policy.observe('NEW', 900).count, 1)
  assert.equal(policy.observe('NEW2', 901).count, 1)
  assert.deepEqual(policy.observe('NEW2', 950), { status: 'invalid', code: 'NEW2', count: 2 })
})

test('video duration uses a consistent hour, minute, second display', () => {
  assert.equal(formatDuration(3723000), '01:02:03')
  assert.equal(formatDuration(-1), '00:00:00')
})
