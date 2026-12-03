import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth, homeFor } from '../lib/auth'
import { TRY_AS } from '../lib/demo'
import type { Role } from '../lib/types'
import { Logo, Spinner } from './ui'

type Item = { to: string; label: string; end?: boolean }
const NAV: Record<Role | 'public', Item[]> = {
  public: [
    { to: '/', label: 'Marketplace', end: true },
    { to: '/sell', label: 'Sell & test harvest' },
    { to: '/orders', label: 'Track order' },
    { to: '/verify', label: 'Verify' },
  ],
  farmer: [
    { to: '/farmer', label: 'My listings', end: true },
    { to: '/farmer/new', label: 'Test & sell' },
    { to: '/orders', label: 'Orders' },
    { to: '/', label: 'Marketplace', end: true },
  ],
  exporter: [
    { to: '/', label: 'Marketplace', end: true },
    { to: '/orders', label: 'Orders' },
    { to: '/exporter/lots', label: 'Inventory' },
    { to: '/exporter/consignments', label: 'Export listings' },
  ],
  buyer: [
    { to: '/', label: 'Marketplace', end: true },
    { to: '/orders', label: 'Orders' },
    { to: '/verify', label: 'Verify' },
  ],
  admin: [
    { to: '/admin', label: 'Overview', end: true },
    { to: '/admin/lab', label: 'Lab' },
    { to: '/admin/consignments', label: 'Shipments' },
    { to: '/admin/ledger', label: 'Ledger' },
    { to: '/admin/demo', label: 'Demo' },
  ],
}

export const ROLE_LABEL: Record<Role, string> = { farmer: 'Farmer / FPO', exporter: 'Wholesaler / Exporter', buyer: 'Foreign buyer', admin: 'Crop Chain admin' }
const SHORT: Record<Role, string> = { farmer: 'Farmer', exporter: 'Wholesaler', buyer: 'Importer', admin: 'Admin' }

export function DemoBar() {
  const { signInDemo, profile } = useAuth()
  const nav = useNavigate()
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const go = async (key: string) => {
    setBusy(key); setErr(null)
    try { const p = await signInDemo(key); nav(homeFor(p?.role)) }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)) }
    finally { setBusy(null) }
  }
  return (
    <div className="bg-forest-900 text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[12px] text-white/55">Jury demo · try as</span>
          {TRY_AS.map((a) => {
            const on = profile?.is_demo && profile.role === a.role
            return (
              <button key={a.key} onClick={() => go(a.key)} disabled={!!busy}
                className={`rounded-full px-3 py-0.5 text-[12px] font-medium transition ${on ? 'bg-lime-300 text-forest-900' : 'bg-white/10 text-white/90 hover:bg-white/20'}`}>
                {busy === a.key ? '…' : SHORT[a.role]}
              </button>
            )
          })}
          {err && <span className="text-[12px] text-red-200">{err}</span>}
        </div>
        <span className="hidden text-[11px] text-white/45 md:block">Fictional data · simulated payments</span>
      </div>
    </div>
  )
}

function AccountMenu() {
  const { profile, session, signOut } = useAuth()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])
  if (!session || !profile) {
    return (
      <div className="flex items-center gap-2">
        <Link to="/login" className="btn-ghost !px-4 !py-2">Sign in</Link>
        <Link to="/signup" className="btn-primary hidden !px-4 !py-2 sm:inline-flex">Create account</Link>
      </div>
    )
  }
  const name = profile.org_name ?? profile.display_name ?? 'Account'
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(!open)} className="flex items-center gap-2 rounded-full border border-ink/10 bg-white py-1 pl-1 pr-3 text-sm hover:border-ink/25">
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-forest-900 text-[12px] font-semibold text-lime-300">{name[0]}</span>
        <span className="hidden max-w-[160px] truncate font-medium sm:block">{name}</span>
        <span className="text-ink/40">▾</span>
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-64 rounded-2xl border border-ink/10 bg-white p-2 shadow-xl">
          <div className="px-3 py-2">
            <div className="truncate text-sm font-medium">{name}</div>
            <div className="text-[12px] text-ink/50">{ROLE_LABEL[profile.role]}{profile.is_demo ? ' · demo account' : ''}</div>
          </div>
          <Link to={homeFor(profile.role)} onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2 text-sm hover:bg-cream">Dashboard</Link>
          {profile.role !== 'admin' && <Link to="/orders" onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2 text-sm hover:bg-cream">Orders</Link>}
          <button onClick={async () => { setOpen(false); await signOut(); nav('/') }} className="block w-full rounded-xl px-3 py-2 text-left text-sm text-red-700 hover:bg-red-50">Sign out</button>
        </div>
      )}
    </div>
  )
}

export function SiteHeader() {
  const { profile } = useAuth()
  const [open, setOpen] = useState(false)
  const items = NAV[profile?.onboarding_done ? profile.role : 'public']
  const loc = useLocation()
  useEffect(() => setOpen(false), [loc.pathname])
  return (
    <header className="sticky top-0 z-30 border-b border-ink/[0.06] bg-cream/85 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
        <Link to="/" className="shrink-0"><Logo /></Link>
        <nav className="hidden items-center gap-0.5 rounded-full border border-ink/[0.07] bg-white p-1 lg:flex">
          {items.map((n) => (
            <NavLink key={n.to + n.label} to={n.to} end={n.end}
              className={({ isActive }) => `rounded-full px-4 py-1.5 text-sm transition ${isActive ? 'bg-forest-900 text-white' : 'text-ink/65 hover:text-ink'}`}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <AccountMenu />
          <button className="btn-ghost !px-3 !py-2 lg:hidden" onClick={() => setOpen(!open)} aria-label="Menu">☰</button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-ink/[0.06] px-4 py-2 lg:hidden">
          {items.map((n) => (
            <NavLink key={n.to + n.label} to={n.to} end={n.end}
              className={({ isActive }) => `block rounded-xl px-3 py-2.5 text-[15px] ${isActive ? 'bg-forest-900 text-white' : 'text-ink/80'}`}>{n.label}</NavLink>
          ))}
        </nav>
      )}
    </header>
  )
}

export function Shell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="flex min-h-screen flex-col">
      <DemoBar />
      <SiteHeader />
      <main className={`mx-auto w-full flex-1 px-4 py-6 sm:py-8 ${wide ? 'max-w-7xl' : 'max-w-7xl'}`}>{children}</main>
      <Footer />
    </div>
  )
}

/** Guard: signed in, onboarded, and (optionally) one of the given roles. */
export function RequireRole({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { profile, session, loading } = useAuth()
  const loc = useLocation()
  if (loading) return <Spinner label="Loading…" />
  if (!session) return <Navigate to="/login" state={{ from: loc.pathname }} replace />
  if (!profile) return <Spinner label="Loading profile…" />
  if (!profile.onboarding_done) return <Navigate to="/onboarding" replace />
  if (roles && !roles.includes(profile.role)) return <Navigate to={homeFor(profile.role)} replace />
  return <>{children}</>
}

export function Footer() {
  return (
    <footer className="mt-16 border-t border-ink/[0.06]">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-8 text-[13px] text-ink/50 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3"><Logo /><span className="hidden sm:inline">Setting the standard for every crop, from farm to fork.</span></div>
        <div className="sm:text-right">QA partner: PAU Ludhiana (NABL) · Prototype — fictional data, simulated escrow<br />Divyank · Arundhathi · Monika — NIFT Mumbai</div>
      </div>
    </footer>
  )
}
