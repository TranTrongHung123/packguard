// Node-only administrative helper. Never imported by src/ or bundled by Vite.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

export const projectRef = 'rsfukuaixhkceeiveuac'
export function adminClient({ useCli = false } = {}) {
  const url = process.env.SUPABASE_URL || `https://${projectRef}.supabase.co`
  if (new URL(url).hostname !== `${projectRef}.supabase.co`) throw new Error('Project URL does not match PackGuard; refusing admin action.')
  let key = process.env.SUPABASE_SECRET_KEY
  let publishable = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!key && useCli) {
    if (readFileSync('supabase/.temp/project-ref', 'utf8').trim() !== projectRef) throw new Error('Linked project mismatch')
    // Credentials remain in process memory; never print or write the CLI response.
    let keys
    try {
      keys = JSON.parse(execFileSync(process.execPath, ['node_modules/supabase/dist/supabase.js', 'projects', 'api-keys', '--project-ref', projectRef, '--reveal', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }))
    } catch {
      // A subprocess exception can include stdout; do not forward credential-bearing output.
      throw new Error('Cannot retrieve project keys. Check CLI login and project permissions.')
    }
    key = keys.find((entry) => entry.type === 'secret')?.api_key
    publishable = keys.find((entry) => entry.type === 'publishable')?.api_key
  }
  if (!key?.startsWith('sb_secret_')) throw new Error('Set SUPABASE_SECRET_KEY on this admin process, or explicitly pass --use-cli.')
  return { admin: createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }), url, publishable }
}
export function checked(result) { if (result.error) throw new Error(result.error.message); return result.data }
