import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth, homeFor } from '../lib/auth'
import { rpc } from '../lib/supabase'
import { DISTRICTS, PORTS } from '../lib/format'
import { PublicHeader } from '../components/Layout'
import { ErrorNote, Field, Spinner } from '../components/ui'

const MARKETS = ['UAE', 'Saudi Arabia', 'Oman', 'Qatar', 'Bangladesh', 'Indonesia', 'Malaysia', 'Sri Lanka', 'Vietnam']

export default function Onboarding() {
  const { profile, session, loading, refreshProfile } = useAuth()
  const nav = useNavigate()
  const [f, setF] = useState<Record<string, string>>({})
  const [markets, setMarkets] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  if (loading) return <Spinner />
  if (!session) return <Navigate to="/login" replace />
  if (!profile) return <Spinner label="Loading profile…" />
  if (profile.onboarding_done) return <Navigate to={homeFor(profile.role)} replace />

  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const v = (k: string, d = '') => f[k] ?? d

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setErr(null)
    try {
      await rpc('complete_onboarding', { p: { display_name: profile.display_name, ...f, markets } })
      const p = await refreshProfile()
      nav(homeFor(p?.role))
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally { setBusy(false) }
  }

  const title = { farmer: 'Set up your FPO', exporter: 'Set up your export company', buyer: 'Set up your buying company', admin: 'Admin' }[profile.role]
  const sub = {
    farmer: 'Your grade. Your price. Tell us where your wheat grows — it goes on every Crop Passport.',
    exporter: 'Zero-doubt compliance. Your IEC makes you the legal seller abroad.',
    buyer: 'Scan. See. Trust. Tell us where your wheat needs to land.',
    admin: '',
  }[profile.role]

  return (
    <div className="min-h-screen">
      <PublicHeader />
      <div className="mx-auto max-w-xl px-4 py-10">
        <div className="eyebrow">Step 2 of 2 · Onboarding</div>
        <h1 className="mt-1 text-3xl font-semibold text-forest-900">{title}</h1>
        <p className="mt-1 text-ink/65">{sub}</p>
        <form onSubmit={submit} className="card mt-6 grid gap-4 p-6 sm:grid-cols-2">
          {profile.role === 'farmer' && <>
            <div className="sm:col-span-2"><Field label="FPO / farm name · ਐਫ.ਪੀ.ਓ ਦਾ ਨਾਮ"><input className="input" required value={v('org_name')} onChange={set('org_name')} placeholder="e.g. Sutlej Kisan FPO" /></Field></div>
            <Field label="District · ਜ਼ਿਲ੍ਹਾ">
              <select className="input" required value={v('district')} onChange={set('district')}>
                <option value="">Select…</option>{DISTRICTS.map((d) => <option key={d}>{d}</option>)}
              </select>
            </Field>
            <Field label="Village · ਪਿੰਡ"><input className="input" required value={v('village')} onChange={set('village')} /></Field>
            <Field label="Phone · ਫ਼ੋਨ"><input className="input" type="tel" required value={v('phone')} onChange={set('phone')} placeholder="+91" /></Field>
            <Field label="FPO members"><input className="input" type="number" min={1} value={v('members')} onChange={set('members')} /></Field>
          </>}
          {profile.role === 'exporter' && <>
            <div className="sm:col-span-2"><Field label="Company name"><input className="input" required value={v('org_name')} onChange={set('org_name')} /></Field></div>
            <Field label="IEC number" hint="10-character Importer-Exporter Code"><input className="input uppercase" required pattern="[A-Za-z0-9]{10}" value={v('iec_no')} onChange={set('iec_no')} /></Field>
            <Field label="City"><input className="input" required value={v('city')} onChange={set('city')} placeholder="Ludhiana" /></Field>
            <Field label="Phone"><input className="input" type="tel" value={v('phone')} onChange={set('phone')} /></Field>
            <div className="sm:col-span-2">
              <span className="label">Export markets</span>
              <div className="flex flex-wrap gap-2">
                {MARKETS.map((m) => (
                  <button type="button" key={m} onClick={() => setMarkets(markets.includes(m) ? markets.filter((x) => x !== m) : [...markets, m])}
                    className={`rounded-full border px-3 py-1 text-sm ${markets.includes(m) ? 'border-forest-600 bg-forest-600 text-white' : 'border-forest-900/15 bg-white'}`}>{m}</button>
                ))}
              </div>
            </div>
          </>}
          {profile.role === 'buyer' && <>
            <div className="sm:col-span-2"><Field label="Company name"><input className="input" required value={v('org_name')} onChange={set('org_name')} placeholder="Importer or flour mill" /></Field></div>
            <Field label="Destination port">
              <select className="input" required value={v('port')} onChange={(e) => {
                const p = PORTS.find((x) => x.port === e.target.value)
                setF({ ...f, port: e.target.value, country: p?.country ?? f.country ?? '' })
              }}>
                <option value="">Select…</option>{PORTS.map((p) => <option key={p.port} value={p.port}>{p.port} ({p.country})</option>)}
              </select>
            </Field>
            <Field label="Country"><input className="input" required value={v('country')} onChange={set('country')} /></Field>
            <Field label="Annual wheat volume (t)"><input className="input" type="number" min={0} value={v('annual_volume_t')} onChange={set('annual_volume_t')} /></Field>
            <Field label="Grade preference">
              <select className="input" value={v('grade_pref', 'A')} onChange={set('grade_pref')}>
                <option value="A">A — Premium export (high-protein)</option>
                <option value="B">B — Standard export (FAQ milling)</option>
                <option value="any">Either</option>
              </select>
            </Field>
          </>}
          <div className="sm:col-span-2"><ErrorNote error={err} /></div>
          <div className="sm:col-span-2"><button className="btn-primary w-full" disabled={busy}>{busy ? 'Saving…' : 'Finish setup →'}</button></div>
        </form>
      </div>
    </div>
  )
}
