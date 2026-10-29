import { randomUUID } from 'node:crypto'
import { adminClient, checked } from './supabase-admin.mjs'

// No default credentials and no email invitations. Read secrets from process env only.
const ownerEmail = process.env.PACKGUARD_OWNER_EMAIL
const employeeEmail = process.env.PACKGUARD_EMPLOYEE_EMAIL
const ownerPassword = process.env.PACKGUARD_OWNER_PASSWORD
const employeePassword = process.env.PACKGUARD_EMPLOYEE_PASSWORD
if (!ownerEmail || !employeeEmail || ownerEmail === employeeEmail || !ownerPassword || !employeePassword || ownerPassword.length < 12 || employeePassword.length < 12 || ownerPassword === employeePassword) {
  throw new Error('Set distinct PACKGUARD_OWNER_EMAIL / EMPLOYEE_EMAIL and distinct OWNER_PASSWORD / EMPLOYEE_PASSWORD (at least 12 characters each).')
}
const { admin } = adminClient({ useCli: process.argv.includes('--use-cli') })
const shopId = randomUUID()
const createdUsers = []
let createdShop = false
try {
  for (const [email, password] of [[ownerEmail, ownerPassword], [employeeEmail, employeePassword]]) {
    const { user } = checked(await admin.auth.admin.createUser({ email, password, email_confirm: true }))
    createdUsers.push(user.id)
  }
  checked(await admin.from('shops').insert({ id: shopId, name: 'DEMO · PackGuard' })); createdShop = true
  checked(await admin.from('profiles').insert([
    { id: createdUsers[0], shop_id: shopId, role: 'owner', employee_code: 'DEMO-OWNER' },
    { id: createdUsers[1], shop_id: shopId, role: 'employee', employee_code: 'DEMO-NV01' },
  ]))
  checked(await admin.from('shipments').insert(['SPX001', 'SPX002', 'SPX003'].map((tracking_code) => ({ shop_id: shopId, tracking_code }))))
  console.log(`Created DEMO shop ${shopId}, owner and employee. Credentials were not logged. Use the supplied passwords to sign in.`)
} catch (error) {
  // Roll back only records this invocation created. Existing accounts are never altered.
  let clean = true
  if (createdShop) {
    for (const table of ['shipments', 'profiles']) if ((await admin.from(table).delete().eq('shop_id', shopId)).error) clean = false
    if ((await admin.from('shops').delete().eq('id', shopId)).error) clean = false
  }
  for (const id of createdUsers) if ((await admin.auth.admin.deleteUser(id)).error) clean = false
  console.error(clean ? 'Provisioning failed; new records rolled back.' : `Provisioning failed; inspect only newly created shop ${shopId} and users ${createdUsers.join(', ')} for cleanup.`)
  throw error
}
