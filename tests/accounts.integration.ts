// Opt-in live HTTP test of the deployed Edge Function. No email is sent.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { adminClient, checked } from '../scripts/supabase-admin.mjs'
import { loginEmail } from '../supabase/functions/_shared/account-input.ts'
import type { Database } from '../src/lib/database.types.ts'

if (!process.argv.includes('--run-live')) throw new Error('Pass --run-live for temporary account fixtures.')
const { admin, url, publishable } = adminClient({ useCli: process.argv.includes('--use-cli') })
assert.ok(publishable)
const username = () => `test.${randomUUID().replaceAll('-', '')}`
const ownerName = username(), otherName = username(), staffName = username(), duplicateName = username()
const names = [ownerName, otherName, staffName, duplicateName]
const signedInIds = new Set<string>()
const ownerPassword = '123', temporary = '456', permanent = '789', resetPassword = '321'
const client = () => createClient<Database>(url, publishable!, { auth: { persistSession: false, autoRefreshToken: false } })
const owner = client(), other = client(), staff = client()
async function call(body: object, token?: string) {
  const response = await fetch(`${url}/functions/v1/account-management`, { method: 'POST', headers: {
    'Content-Type': 'application/json', apikey: publishable!, ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }, body: JSON.stringify(body) })
  return { status: response.status, data: await response.json() }
}
async function login(api: ReturnType<typeof client>, name: string, password: string) {
  const data = checked(await api.auth.signInWithPassword({ email: loginEmail(name), password }))
  signedInIds.add(data.user.id)
  return { id: data.user.id, token: data.session.access_token }
}
try {
  for (const name of [ownerName, otherName]) {
    const result = await call({ action: 'register', username: name, password: ownerPassword, shopName: 'TEST ONLY ACCOUNT UI', employeeCode: 'OWNER' })
    assert.equal(result.status, 201, JSON.stringify(result.data))
  }
  const a = await login(owner, ownerName, ownerPassword), b = await login(other, otherName, ownerPassword)
  const aProfile = checked(await owner.from('profiles').select('*').eq('id', a.id).single())
  assert.equal(aProfile.role, 'owner'); assert.equal(aProfile.must_change_password, false)
  assert.equal((await call({ action: 'register', username: ownerName, password: ownerPassword, shopName: 'duplicate', employeeCode: 'OWNER' })).status, 409)
  const added = await call({ action: 'create_employee', username: staffName, password: temporary, employeeCode: 'NV01', role: 'owner', shopId: 'ignored-client-input' }, a.token)
  assert.equal(added.status, 201, JSON.stringify(added.data))
  const employee = await login(staff, staffName, temporary)
  const staffProfile = checked(await staff.from('profiles').select('*').eq('id', employee.id).single())
  assert.equal(staffProfile.role, 'employee'); assert.equal(staffProfile.shop_id, aProfile.shop_id); assert.equal(staffProfile.must_change_password, false)
  console.log('PASS: public shop creation, owner login, atomic employee provisioning with short password and no forced password change')
  const duplicate = await call({ action: 'create_employee', username: duplicateName, password: temporary, employeeCode: 'NV01' }, a.token)
  assert.equal(duplicate.status, 409)
  assert.ok((await client().auth.signInWithPassword({ email: loginEmail(duplicateName), password: temporary })).error, 'Failed profile creation rolls back Auth account')
  checked(await owner.from('shipments').insert({ shop_id: aProfile.shop_id, tracking_code: 'TEST-ACCOUNT' }))
  assert.equal(checked(await staff.from('shipments').select('*')).length, 1, 'Employee has immediate access on first login')
  assert.ok((await staff.auth.updateUser({ password: permanent })).error, 'Native Auth update cannot bypass the guarded flow')
  assert.equal((await call({ action: 'change_password', currentPassword: 'wrong-password', password: permanent }, employee.token)).status, 403)
  assert.equal((await call({ action: 'change_password', currentPassword: temporary, password: temporary }, employee.token)).status, 400)
  const changed = await call({ action: 'change_password', currentPassword: temporary, password: permanent }, employee.token)
  assert.equal(changed.status, 200, JSON.stringify(changed.data))
  assert.equal(checked(await staff.from('shipments').select('*')).length, 0, 'Old JWT rejected immediately')
  assert.ok([401, 403].includes((await call({ action: 'change_password', currentPassword: permanent, password: temporary }, employee.token)).status), 'Revoked JWT rejected by Auth or profile authorization')
  assert.ok((await client().auth.signInWithPassword({ email: loginEmail(staffName), password: temporary })).error)
  const ready = await login(staff, staffName, permanent)
  assert.equal(checked(await staff.from('shipments').select('*')).length, 1)
  assert.equal(checked(await staff.from('profiles').select('*').eq('id', ready.id).single()).must_change_password, false)
  console.log('PASS: correct current-password proof, password change revokes old sessions')
  const reset = { action: 'reset_employee', employeeId: employee.id, password: resetPassword, currentPassword: ownerPassword }
  assert.equal((await call(reset)).status, 401)
  assert.equal((await call(reset, b.token)).status, 403)
  assert.equal((await call(reset, ready.token)).status, 403)
  assert.equal((await call({ ...reset, employeeId: a.id }, a.token)).status, 403)
  assert.equal((await call({ ...reset, currentPassword: 'wrong-password' }, a.token)).status, 403)
  const resetResult = await call(reset, a.token)
  assert.equal(resetResult.status, 200, JSON.stringify(resetResult.data))
  assert.equal(checked(await staff.from('shipments').select('*')).length, 0)
  assert.ok((await client().auth.signInWithPassword({ email: loginEmail(staffName), password: permanent })).error)
  const resetSession = await login(staff, staffName, resetPassword)
  assert.equal(checked(await staff.from('profiles').select('*').eq('id', employee.id).single()).must_change_password, false)
  assert.equal(checked(await staff.from('shipments').select('*')).length, 1)
  console.log('PASS: reset scoped to own-shop employee, owner reauthentication, immediate access after reset, old password and old JWT denied')
  checked(await owner.rpc('set_employee_active', { p_id: employee.id, p_active: false }))
  assert.equal((await call({ action: 'change_password', currentPassword: resetPassword, password: permanent }, resetSession.token)).status, 403)
  checked(await owner.rpc('set_employee_active', { p_id: employee.id, p_active: true }))
  const ownerChanged = await call({ action: 'change_password', currentPassword: ownerPassword, password: permanent }, a.token)
  assert.equal(ownerChanged.status, 200, JSON.stringify(ownerChanged.data))
  assert.equal(checked(await owner.from('profiles').select('*')).length, 0)
  assert.ok((await client().auth.signInWithPassword({ email: loginEmail(ownerName), password: ownerPassword })).error)
  await login(owner, ownerName, permanent)
  assert.equal(checked(await owner.from('profiles').select('*').eq('id', a.id).single()).role, 'owner')
  console.log('PASS: locked employee cannot change password, owner self-change preserves role and revokes old sessions')
} finally {
  const records = checked(await admin.from('profiles').select('id,shop_id').in('username', names))
  const shopIds = [...new Set(records.map((r: { shop_id: string }) => r.shop_id))]
  let failed = false
  if (shopIds.length) {
    for (const table of ['shipments', 'profiles']) if ((await admin.from(table).delete().in('shop_id', shopIds)).error) failed = true
    if ((await admin.from('shops').delete().in('id', shopIds)).error) failed = true
  }
  for (const row of records) signedInIds.add(row.id)
  for (let page = 1; ; page++) {
    const listed = checked(await admin.auth.admin.listUsers({ page, perPage: 1000 }))
    for (const user of listed.users) if (names.some((name) => user.email === loginEmail(name))) signedInIds.add(user.id)
    if (listed.users.length < 1000) break
  }
  for (const id of signedInIds) if ((await admin.auth.admin.deleteUser(id)).error) failed = true
  for (const api of [owner,other,staff]) await api.auth.signOut({ scope: 'local' })
  if (failed) { console.error(`Review cleanup for temporary shops ${shopIds.join(', ')}`); process.exitCode = 1 }
  else console.log('Temporary account fixtures removed.')
}
