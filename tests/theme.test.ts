import test from 'node:test'
import assert from 'node:assert/strict'
import { parseTheme, resolveTheme } from '../src/features/theme/theme.ts'

test('an unset or invalid preference always opens in light mode, even on a dark device', () => {
  for (const value of [null, '', 'other', 'light']) {
    assert.equal(parseTheme(value), 'light')
    assert.equal(resolveTheme(parseTheme(value), true), 'light')
  }
})

test('only the system option follows the device appearance', () => {
  for (const systemDark of [true, false]) {
    assert.equal(resolveTheme(parseTheme('light'), systemDark), 'light')
    assert.equal(resolveTheme(parseTheme('dark'), systemDark), 'dark')
    assert.equal(resolveTheme(parseTheme('system'), systemDark), systemDark ? 'dark' : 'light')
  }
})
