// Explicit opt-in live test. Synthetic fixtures are removed in finally.
import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { defaultOptions } from 'tus-js-client'
import { adminClient, checked } from '../scripts/supabase-admin.mjs'
import { createCloud, videoPath, videoBucket } from '../src/features/sync/supabase-cloud-core.ts'
import type { Database } from '../src/lib/database.types.ts'
import type { SavedVideo } from '../src/features/recording/types.ts'
import { LocalVideoStore } from '../src/features/recording/video-store.ts'
import { SyncQueue } from '../src/features/sync/sync-queue.ts'

if (!process.argv.includes('--run-live')) throw new Error('Pass --run-live to create temporary backend test fixtures.')
const { admin, url, publishable } = adminClient({ useCli: process.argv.includes('--use-cli') })
assert.ok(publishable, 'Publishable key is required')
const shops = [randomUUID(), randomUUID()]
const users: string[] = []
const clients: ReturnType<typeof createClient<Database>>[] = []
const passwords: string[] = []
const emails: string[] = []
const objects: string[] = []
const tokens: string[] = []
const reader = defaultOptions.fileReader
defaultOptions.fileReader = { openFile: async (input, chunkSize) => reader.openFile(input instanceof Blob ? Buffer.from(await input.arrayBuffer()) : input, chunkSize) }
// Match browser URL persistence while using Node's HTTP stack to test the production adapter.
const resumeEntries = new Map<string, { fingerprint: string; upload: Parameters<typeof defaultOptions.urlStorage.addUpload>[1] }>()
defaultOptions.urlStorage = {
  findUploadsByFingerprint: async (fingerprint) => [...resumeEntries].filter(([, entry]) => entry.fingerprint === fingerprint).map(([urlStorageKey, entry]) => ({ ...entry.upload, urlStorageKey })),
  findAllUploads: async () => [...resumeEntries].map(([urlStorageKey, entry]) => ({ ...entry.upload, urlStorageKey })),
  addUpload: async (fingerprint, upload) => { const key = randomUUID(); resumeEntries.set(key, { fingerprint, upload }); return key },
  removeUpload: async (key) => { resumeEntries.delete(key) },
}
try {
  for (let i = 0; i < 3; i++) {
    const email = `packguard-test-${randomUUID()}@example.invalid`, password = `${randomUUID()}-Aa1!`
    const { user } = checked(await admin.auth.admin.createUser({ email, password, email_confirm: true }))
    users.push(user.id); emails.push(email); passwords.push(password)
  }
  checked(await admin.from('shops').insert(shops.map((id, i) => ({ id, name: `TEST ONLY ${i}` }))))
  checked(await admin.from('profiles').insert(users.map((id, i) => ({ id, shop_id: shops[i === 1 ? 1 : 0], role: i === 2 ? 'employee' : 'owner', employee_code: `TEST-${i}` }))))
  checked(await admin.from('shipments').insert(shops.map((shop_id) => ({ shop_id, tracking_code: 'TEST-LIVE' }))))
  for (let i = 0; i < 3; i++) {
    const client = createClient<Database>(url, publishable!, { auth: { persistSession: false, autoRefreshToken: false } })
    const data = checked(await client.auth.signInWithPassword({ email: emails[i], password: passwords[i] }))
    tokens.push(data.session.access_token); clients.push(client)
  }
  const employee = clients[2], owner = clients[0], otherShop = clients[1]
  const cloud = createCloud(employee, url)
  const blob = new Blob([new Uint8Array(7 * 1024 * 1024)], { type: 'video/mp4' }) // synthetic bytes, not a playable video
  const video: SavedVideo = { id: randomUUID(), code: 'TEST-LIVE', employeeCode: 'TEST-2', shopId: shops[0], userId: users[2], startedAt: Date.now(), durationMs: 1000, mimeType: 'video/mp4', blob, outcome: 'complete', syncStatus: 'pending' }
  const path = videoPath(video); objects.push(path)
  await cloud.prepare(video); await cloud.prepare(video)
  assert.equal(await cloud.confirm(video), false)
  assert.equal(checked(await employee.from('videos').select('id')).length, 1)
  console.log('PASS: password Auth, active membership, idempotent metadata, missing-file confirmation')
  const controller = new AbortController()
  let interrupted = false
  defaultOptions.onChunkComplete = (_chunk, uploaded, total) => { if (!interrupted && uploaded < total && uploaded > 0) { interrupted = true; controller.abort() } }
  await assert.rejects(() => cloud.upload(video, controller.signal))
  assert.ok(interrupted, 'Interrupted after the first successful TUS chunk')
  assert.equal(resumeEntries.size, 1, 'Resume URL retained')
  defaultOptions.onChunkComplete = undefined
  // A new queue/adapter after reload finds the old upload, resumes, confirms and retains local data.
  const store = new LocalVideoStore(`live-${randomUUID()}`, { shopId: shops[0], userId: users[2], employeeCode: 'TEST-2' })
  await store.add(video)
  const queue = new SyncQueue(store, createCloud(employee, url))
  await queue.run(); await queue.stop()
  const [saved] = await store.list(); store.close()
  assert.equal(saved.syncStatus, 'synced', saved.syncError)
  assert.equal(saved.blob.size, blob.size)
  assert.equal(resumeEntries.size, 0)
  assert.equal(await cloud.confirm(video), true)
  console.log('PASS: production tus-js-client adapter, 6 MiB interruption/resume, queue reload, cloud size confirmation')
  const signed = checked(await owner.storage.from(videoBucket).createSignedUrl(path, 60))
  const download = await fetch(signed.signedUrl)
  assert.equal(download.status, 200); assert.equal((await download.arrayBuffer()).byteLength, blob.size)
  assert.equal(checked(await otherShop.from('videos').select('*').eq('id', video.id)).length, 0)
  assert.equal(checked(await otherShop.from('packing_sessions').select('*').eq('id', video.id)).length, 0)
  assert.ok((await otherShop.storage.from(videoBucket).createSignedUrl(path, 60)).error)
  assert.ok((await otherShop.storage.from(videoBucket).download(path)).error)
  assert.ok((await otherShop.storage.from(videoBucket).upload(`${shops[0]}/forbidden.mp4`, new Blob(['test']), { contentType: 'video/mp4' })).error)
  assert.ok((await employee.storage.from(videoBucket).upload(path, blob, { upsert: true, contentType: 'video/mp4' })).error)
  assert.ok((await employee.from('profiles').update({ role: 'owner' }).eq('id', users[2])).error)
  checked(await owner.rpc('set_employee_active', { p_id: users[2], p_active: false }))
  assert.ok((await employee.storage.from(videoBucket).createSignedUrl(path, 60)).error)
  const anonymous = createClient<Database>(url, publishable!, { auth: { persistSession: false } })
  assert.ok((await anonymous.from('videos').select('*')).error)
  console.log('PASS: signed playback/download bytes; shop B denied REST/read/sign/upload; overwrite, role escalation, inactive and anon denied')
} finally {
  let failed = false
  if (objects.length && (await admin.storage.from(videoBucket).remove(objects)).error) failed = true
  for (const table of ['videos', 'packing_sessions', 'shipments', 'profiles']) {
    if ((await admin.from(table).delete().in('shop_id', shops)).error) failed = true
  }
  if ((await admin.from('shops').delete().in('id', shops)).error) failed = true
  for (const token of tokens) await admin.auth.admin.signOut(token)
  for (const id of users) if ((await admin.auth.admin.deleteUser(id)).error) failed = true
  for (const client of clients) await client.auth.signOut({ scope: 'local' })
  if (failed) { console.error(`Fixture cleanup needs review for test shops ${shops.join(', ')}`); process.exitCode = 1 }
  else console.log('Temporary test shops, users and objects removed.')
}
