import { createClient } from '@supabase/supabase-js'
import { accountHandler } from './handler.ts'
import type { Database } from '../../../src/lib/database.types.ts'

const url = Deno.env.get('SUPABASE_URL')!
const adminKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const publicKey = Deno.env.get('SUPABASE_ANON_KEY')!
const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
Deno.serve(accountHandler({
  admin: createClient<Database>(url, adminKey, { auth }),
  userClient: (token) => createClient<Database>(url, publicKey, { auth, global: { headers: { Authorization: `Bearer ${token}` } } }),
  passwordClient: () => createClient<Database>(url, publicKey, { auth }),
}))
