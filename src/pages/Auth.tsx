import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth, homeFor } from '../lib/auth'
import { ErrorNote, Field } from '../components/ui'
import type { Role } from '../lib/types'

export function Login() {
  const { refreshProfile } = useAuth()
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setErr(null)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) { setErr(error.message); setBusy(false); return }
    const p = await refreshProfile()
    setBusy(false)
    nav(p && !p.onboarding_done ? '/onboarding' : homeFor(p?.role))
  }

  return (
    <div>
      <div className="mx-auto max-w-md py-6">
        <h1 className="text-[32px] font-medium tracking-tight">Sign in</h1>
        <form onSubmit={submit} className="card mt-6 space-y-4 p-6">
          <Field label="Email"><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
          <Field label="Password"><input className="input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></Field>
          <ErrorNote error={err} />
          <button className="btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <p className="text-center text-sm text-ink/60">New here? <Link to="/signup" className="font-medium text-forest-700 underline">Create an account</Link></p>
        </form>
        <p className="mt-4 text-center text-[13px] text-ink/50">Jury? Use “Try as” in the bar at the top — no password needed.</p>
      </div>
    </div>
  )
}

const ROLES: { role: Role; title: string; d: string }[] = [
  { role: 'farmer', title: 'Farmer / FPO', d: 'Test and sell your harvest' },
  { role: 'exporter', title: 'Wholesaler / Exporter', d: 'Buy graded lots, track delivery' },
  { role: 'buyer', title: 'Foreign buyer', d: 'Importer or flour miller' },
]

export function Signup() {
  const { refreshProfile } = useAuth()
  const nav = useNavigate()
  const [role, setRole] = useState<Role>('farmer')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setErr(null)
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { role, display_name: name } } })
    if (error) { setErr(error.message); setBusy(false); return }
    if (!data.session) {
      setErr('Account created, but email confirmation is switched on in Supabase. Turn off “Confirm email” for instant demo sign-ups.')
      setBusy(false); return
    }
    await refreshProfile()
    setBusy(false)
    nav('/onboarding')
  }

  return (
    <div>
      <div className="mx-auto max-w-lg py-6">
        <h1 className="text-[32px] font-medium tracking-tight">Create your account</h1>
        <p className="mt-1 text-ink/60">Choose how you’ll use Crop Chain. You’ll set up your details next.</p>
        <form onSubmit={submit} className="card mt-6 space-y-5 p-6">
          <div className="grid gap-2 sm:grid-cols-3">
            {ROLES.map((r) => (
              <button type="button" key={r.role} onClick={() => setRole(r.role)}
                className={`rounded-xl border p-3 text-left transition ${role === r.role ? 'border-forest-600 bg-forest-50 ring-2 ring-forest-200' : 'border-forest-900/15 hover:bg-forest-50/50'}`}>
                <div className="text-sm font-medium text-ink">{r.title}</div>
                <div className="text-xs text-ink/55">{r.d}</div>
              </button>
            ))}
          </div>
          <Field label="Your name"><input className="input" required value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Email"><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
          <Field label="Password" hint="At least 6 characters"><input className="input" type="password" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></Field>
          <ErrorNote error={err} />
          <button className="btn-primary w-full" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
          <p className="text-center text-sm text-ink/60">Already registered? <Link to="/login" className="font-medium text-forest-700 underline">Sign in</Link></p>
        </form>
      </div>
    </div>
  )
}
