import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, isConfigured } from './supabase'
import { DEMO_ACCOUNTS, DEMO_PASSWORD, isDemoEmail } from './demo'
import type { Profile } from './types'

interface AuthState {
  session: Session | null
  profile: Profile | null
  loading: boolean
  isDemo: boolean
  refreshProfile: () => Promise<Profile | null>
  signInDemo: (key: string) => Promise<Profile | null>
  signOut: () => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(isConfigured)

  const loadProfile = useCallback(async (s: Session | null) => {
    if (!s) { setProfile(null); return null }
    const { data } = await supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle()
    setProfile((data as Profile) ?? null)
    return (data as Profile) ?? null
  }, [])

  useEffect(() => {
    if (!isConfigured) return
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session)
      await loadProfile(data.session)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'SIGNED_OUT') setProfile(null)
      if (event === 'SIGNED_IN' || event === 'USER_UPDATED') setTimeout(() => loadProfile(s), 0)
    })
    return () => sub.subscription.unsubscribe()
  }, [loadProfile])

  const refreshProfile = useCallback(async () => {
    const { data } = await supabase.auth.getSession()
    return loadProfile(data.session)
  }, [loadProfile])

  const signInDemo = useCallback(async (key: string) => {
    const acct = DEMO_ACCOUNTS.find((a) => a.key === key)
    if (!acct) throw new Error('Unknown demo account')
    await supabase.auth.signOut()
    const { data, error } = await supabase.auth.signInWithPassword({ email: acct.email, password: DEMO_PASSWORD })
    if (error) throw new Error(error.message === 'Invalid login credentials'
      ? 'Demo accounts are not set up yet. Run `npm run demo:users` and seed.sql.'
      : error.message)
    setSession(data.session)
    return loadProfile(data.session)
  }, [loadProfile])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setSession(null)
    setProfile(null)
  }, [])

  return (
    <Ctx.Provider value={{ session, profile, loading, isDemo: isDemoEmail(session?.user.email), refreshProfile, signInDemo, signOut }}>
      {children}
    </Ctx.Provider>
  )
}

export function useAuth() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAuth outside provider')
  return c
}

export const homeFor = (role?: string | null) =>
  role === 'farmer' ? '/farmer' : role === 'exporter' ? '/exporter' : role === 'buyer' ? '/buyer' : role === 'admin' ? '/admin' : '/'
