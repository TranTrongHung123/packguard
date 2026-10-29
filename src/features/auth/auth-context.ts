import { createContext, useContext } from 'react'
import type { Profile } from '../../lib/supabase'
export const AuthContext = createContext<Profile | null>(null)
export function useProfile() {
  const profile = useContext(AuthContext)
  if (!profile) throw new Error('Active profile required')
  return profile
}
