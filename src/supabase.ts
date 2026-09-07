import { createClient, type User } from '@supabase/supabase-js'
const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
// Public client key only. Never add service-role or OAuth provider secrets here.
export const supabase = url && key ? createClient(url, key, {
  auth: { flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: true },
}) : null
let initialization: Promise<User | null> | undefined
// Share the one-time code exchange across React StrictMode effect remounts.
export function initializeAuth() {
  return initialization ??= (async () => {
    if (!supabase) return null
    try {
      const params = new URLSearchParams(location.search)
      const hash = new URLSearchParams(location.hash.slice(1))
      if (params.has('error') || hash.has('error')) throw new Error('Sign-in was cancelled or could not be completed. Please try again.')
      const code = params.get('code')
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code)
        if (error) throw new Error('This sign-in link has expired or belongs to another browser. Please try again.')
      }
      const { data, error } = await supabase.auth.getSession()
      if (error) throw error
      return data.session?.user ?? null
    } finally {
      if (location.pathname === '/auth/callback' || location.search || location.hash) history.replaceState(null, '', '/')
    }
  })()
}
