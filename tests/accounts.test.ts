import test from 'node:test'
import assert from 'node:assert/strict'
import { loginEmail, parseAccountAction, validPassword } from '../supabase/functions/_shared/account-input.ts'

test('usernames normalize to internal Auth identifiers; existing email logins stay compatible', () => {
  assert.equal(loginEmail(' Shop.NV01 '), 'shop.nv01@accounts.packguard.invalid')
  assert.equal(loginEmail(' Owner@Example.com '), 'owner@example.com')
})
test('account requests strip privilege fields and validate username/employee code/shop name', () => {
  assert.deepEqual(parseAccountAction({ action: 'create_employee', username: ' Shop.NV01 ', employeeCode: 'NV01', password: '123', role: 'owner', shopId: 'foreign', active: true }),
    { action: 'create_employee', username: 'shop.nv01', employeeCode: 'NV01', password: '123' })
  assert.throws(() => parseAccountAction({ action: 'register', username: 'real@email.test', password: '123', employeeCode: 'OWN', shopName: 'shop' }))
  assert.throws(() => parseAccountAction({ action: 'register', username: 'valid', password: '123', employeeCode: 'OWN', shopName: ' ' }))
  assert.throws(() => parseAccountAction({ action: 'create_employee', username: 'valid', password: '123', employeeCode: 'NV 01' }))
})
test('password accepts any non-empty length up to 72 bytes, rejects reuse, requires current credential for sensitive actions', () => {
  assert.equal(validPassword(''), false)
  assert.equal(validPassword('1'), true)
  assert.equal(validPassword('short'), true)
  assert.equal(validPassword('a'.repeat(73)), false)
  assert.equal(validPassword('ắ'.repeat(25)), false)
  assert.equal(validPassword('passphrase-long-enough'), true)
  assert.throws(() => parseAccountAction({ action: 'change_password', password: 'same-password', currentPassword: 'same-password' }))
  assert.throws(() => parseAccountAction({ action: 'reset_employee', employeeId: crypto.randomUUID(), password: 'new-password' }))
  assert.throws(() => parseAccountAction({ action: 'reset_employee', employeeId: 'not-a-uuid', password: 'new-password', currentPassword: 'old' }))
})
