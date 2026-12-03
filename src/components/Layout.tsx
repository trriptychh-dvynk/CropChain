import { useState, type ReactNode } from 'react'
import { Link, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth, homeFor } from '../lib/auth'
import { TRY_AS } from '../lib/demo'
import type { Role } from '../lib/types'
import { Logo, Spinner } from './ui'

const NAV: Record<Role, { to: string; label: string; pa?: string }[]> = {
  farmer: [
    { to: '/farmer', label: 'My lots', pa: 'ਮੇਰੇ ਲਾਟ' },
    { to: '/farmer/new', label: 'Register lot', pa: 'ਨਵਾਂ ਲਾਟ' },
    { to: '/farmer/sales', label: 'Sales & payouts', pa: 'ਵਿਕਰੀ' },
  ],
  exporter: [
    { to: '/exporter', label: 'Graded lots' },
    { to: '/exporter/lots', label: 'My lots' },
    { to: '/exporter/consignments', label: 'Consignments' },
    { to: '/exporter/orders', label: 'Orders' },
  ],
  buyer: [
    { to: '/buyer', label: 'Consignments' },
    { to: '/buyer/orders', label: 'My orders' },
    { to: '/verify', label: 'Scan / verify' },
  ],
  admin: [
    { to: '/admin', label: 'Overview' },
    { to: '/admin/lab', label: 'Lab queue' },
    { to: '/admin/lots', label: 'Lots' },
    { to: '/admin/consignments', label: 'Shipments' },
    { to: '/admin/ledger', label: 'Ledger' },
    { to: '/admin/demo', label: 'Demo tools' },
  ],
}

const ROLE_LABEL: Record<Role, string> = { farmer: 'Farmer / FPO', exporter: 'Exporter', buyer: 'Foreign buyer', admin: 'Crop Chain admin' }

export function RoleSwitcher({ compact = false }: { compact?: boolean }) {
  const { signInDemo, profile } = useAuth()
  const nav = useNavigate()
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const go = async (key: string) => {
    setBusy(key); setErr(null)
    try {
      const p = await signInDemo(key)
      nav(homeFor(p?.role))
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {!compact && <span className="mr-1 text-xs font-medium text-white/60">Demo · switch role:</span>}
      {TRY_AS.map((a) => (
        <button key={a.key} onClick={() => go(a.key)} disabled={!!busy}
          className={`rounded-full px-3 py-1 text-xs font-semibold transition ${profile?.role === a.role && profile?.is_demo ? 'bg-wheat-400 text-forest-900' : 'bg-white/10 text-white hover:bg-white/20'}`}>
          {busy === a.key ? '…' : a.role[0].toUpperCase() + a.role.slice(1)}
        </button>
      ))}
      {err && <span className="text-xs text-red-200">{err}</span>}
    </div>
  )
}

export function AppLayout({ role, children }: { role: Role; children: ReactNode }) {
  const { profile, session, loading, signOut } = useAuth()
  const loc = useLocation()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  if (loading) return <Spinner label="Loading…" />
  if (!session) return <Navigate to="/login" state={{ from: loc.pathname }} replace />
  if (!profile) return <Spinner label="Loading profile…" />
  if (!profile.onboarding_done) return <Navigate to="/onboarding" replace />
  if (profile.role !== role) return <Navigate to={homeFor(profile.role)} replace />

  return (
    <div className="min-h-screen">
      <div className="bg-forest-900 px-4 py-1.5">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <RoleSwitcher />
          <span className="hidden text-[11px] text-white/50 sm:block">Demo environment · fictional data · simulated escrow</span>
        </div>
      </div>
      <header className="sticky top-0 z-30 border-b border-forest-900/10 bg-cream/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-6">
            <Link to={homeFor(role)}><Logo /></Link>
            <nav className="hidden items-center gap-1 md:flex">
              {NAV[role].map((n) => (
                <NavLink key={n.to} to={n.to} end
                  className={({ isActive }) => `rounded-lg px-3 py-1.5 text-sm font-medium ${isActive ? 'bg-forest-700 text-white' : 'text-ink/70 hover:bg-forest-50 hover:text-forest-900'}`}>
                  {n.label}
                </NavLink>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <div className="text-sm font-semibold leading-tight text-forest-900">{profile.org_name ?? profile.display_name}</div>
              <div className="text-xs leading-tight text-ink/55">{ROLE_LABEL[role]}{profile.is_demo ? ' · demo' : ''}</div>
            </div>
            <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={async () => { await signOut(); nav('/') }}>Sign out</button>
            <button className="btn-ghost !px-2.5 !py-1.5 md:hidden" onClick={() => setOpen(!open)} aria-label="Menu">☰</button>
          </div>
        </div>
        {open && (
          <nav className="border-t border-forest-900/10 px-4 py-2 md:hidden">
            {NAV[role].map((n) => (
              <NavLink key={n.to} to={n.to} end onClick={() => setOpen(false)}
                className={({ isActive }) => `flex items-center justify-between rounded-lg px-3 py-2.5 text-[15px] font-medium ${isActive ? 'bg-forest-700 text-white' : 'text-ink/80'}`}>
                <span>{n.label}</span>{n.pa && <span className="text-xs opacity-70">{n.pa}</span>}
              </NavLink>
            ))}
          </nav>
        )}
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:py-8">{children}</main>
    </div>
  )
}

export function PublicHeader() {
  const { session, profile } = useAuth()
  return (
    <header className="border-b border-forest-900/10 bg-cream">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
        <Link to="/"><Logo /></Link>
        <div className="flex items-center gap-2">
          <Link to="/verify" className="btn-ghost !py-1.5 text-xs">Verify a lot</Link>
          {session && profile ? (
            <Link to={homeFor(profile.role)} className="btn-primary !py-1.5 text-xs">My dashboard</Link>
          ) : (
            <Link to="/login" className="btn-primary !py-1.5 text-xs">Sign in</Link>
          )}
        </div>
      </div>
    </header>
  )
}

export function Footer() {
  return (
    <footer className="mt-16 border-t border-forest-900/10 bg-forest-900 text-white/70">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Logo light />
          <p className="mt-2 max-w-md text-white/60">Setting the standard for every crop, from farm to fork.</p>
        </div>
        <div className="text-xs text-white/50 sm:text-right">
          Prototype for jury review · fictional demo data · escrow is simulated<br />
          Built by Divyank, Arundhathi &amp; Monika — NIFT Mumbai
        </div>
      </div>
    </footer>
  )
}
