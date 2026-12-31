import { createClient } from '@supabase/supabase-js'
import { PERSIST_SESSION, SUPABASE_ANON_KEY, SUPABASE_URL } from '../config'

// The auth session token is the only thing ever written to browser storage,
// and only when PERSIST_SESSION is true.
// Read before the client starts, because it clears the link's details from the address.
const linkParams = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.hash.replace(/^#\/?/, ''))
/** The app was opened from a "reset your password" email. */
export const openedFromReset = linkParams.get('type') === 'recovery'
/** The app was opened from an email link that is used up or expired. */
export const openedFromBadLink = linkParams.has('error_code') || linkParams.has('error_description')

export const supabase = createClient(SUPABASE_URL || 'http://localhost', SUPABASE_ANON_KEY || 'missing-key', {
  auth: {
    persistSession: PERSIST_SESSION,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})
