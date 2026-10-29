import { createClient } from '@supabase/supabase-js'
import type { Database, Tables } from './database.types'

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
// Fail closed: this application accepts only a public browser key.
export const supabase = supabaseUrl && key?.startsWith('sb_publishable_')
  ? createClient<Database>(supabaseUrl, key)
  : null
export type Profile = Tables<'profiles'>
export type Shipment = Tables<'shipments'>
export function backend() {
  if (!supabase) throw new Error('Thiếu VITE_SUPABASE_URL hoặc Publishable Key hợp lệ.')
  return supabase
}
