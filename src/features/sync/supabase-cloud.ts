import { backend, supabaseUrl } from '../../lib/supabase'
import { createCloud } from './supabase-cloud-core'
import type { CloudPort } from './sync-queue'
export { videoBucket } from './supabase-cloud-core'
export const cloud: CloudPort = {
  prepare: (v) => createCloud(backend(), supabaseUrl!).prepare(v),
  confirm: (v) => createCloud(backend(), supabaseUrl!).confirm(v),
  status: (v, s) => createCloud(backend(), supabaseUrl!).status(v, s),
  upload: (v, s) => createCloud(backend(), supabaseUrl!).upload(v, s),
}
