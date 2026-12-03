import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth, homeFor } from '../lib/auth'
import { isConfigured } from '../lib/supabase'
import { Footer, PublicHeader } from '../components/Layout'
import { ErrorNote, GradeBadge, WheatMark } from '../components/ui'

const TRY = [
  { key: 'farmer', title: 'Farmer / FPO', line: 'Your grade. Your price.', body: 'Register a 25 t harvest lot, run the lab test, get a grade and list it to exporters.', pa: 'ਕਿਸਾਨ ਵਜੋਂ ਅਜ਼ਮਾਓ' },
  { key: 'exporter', title: 'Exporter', line: 'Zero-doubt compliance.', body: 'Buy lab-graded lots, bundle them into a container consignment and sell abroad.' },
  { key: 'buyer', title: 'Foreign buyer', line: 'Scan. See. Trust.', body: 'Buy a consignment you have never seen, pay into escrow and release on arrival.' },
  { key: 'admin', title: 'Crop Chain admin', line: 'QA lab & operations.', body: 'Enter lab results, move shipments, resolve disputes and run the tamper demo.' },
]

const STEPS = [
  { n: '01', t: 'Register the lot', d: 'An FPO logs a 25 t lot (500 bags × 50 kg) with origin, variety and harvest date.' },
  { n: '02', t: 'Sample & lab-test', d: 'A sealed composite sample goes to our QA partner lab — PAU Ludhiana (NABL). ~72 h turnaround.' },
  { n: '03', t: 'Grade & seal', d: 'Results become a grade A/B/C and are hashed onto a tamper-evident ledger with a QR Crop Passport.' },
  { n: '04', t: 'Trade on the grade', d: 'Exporters buy graded lots, bundle them into consignments and list them to importers abroad.' },
  { n: '05', t: 'Verify & release', d: 'The buyer scans the QR on arrival, sees the record is intact, and releases escrow.' },
]

export default function Landing() {
  const { signInDemo } = useAuth()
  const nav = useNavigate()
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const tryAs = async (key: string) => {
    setBusy(key); setErr(null)
    try {
      const p = await signInDemo(key)
      nav(homeFor(p?.role))
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally { setBusy(null) }
  }

  return (
    <div>
      <PublicHeader />
      {/* Hero */}
      <section className="relative overflow-hidden bg-forest-900 text-white">
        <div className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, #DDB04F 1px, transparent 0)', backgroundSize: '22px 22px' }} />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:py-20 lg:grid-cols-[1.15fr_.85fr] lg:items-center">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-wheat-400/30 bg-wheat-400/10 px-3 py-1 text-xs font-medium text-wheat-200">
              <span className="h-1.5 w-1.5 rounded-full bg-wheat-400" /> Wheat exports moved to “Free” · DGFT Notification 35/2026-27
            </div>
            <h1 className="font-serif text-4xl font-semibold leading-[1.08] sm:text-6xl">
              Export-grade Punjab wheat,<br /><span className="text-wheat-400">verified before it sails.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-white/75">
              Every 25-tonne lot is sampled, lab-tested, graded and sealed onto a tamper-evident ledger — so buyers abroad can purchase wheat they have never seen.
            </p>
            <p className="mt-3 font-serif text-base italic text-wheat-200">Setting the standard for every crop, from farm to fork.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#try" className="btn-gold !px-5 !py-3 text-[15px]">Try the live demo</a>
              <Link to="/verify/CC-W26-0001" className="btn !px-5 !py-3 text-[15px] border border-white/25 text-white hover:bg-white/10">See a Crop Passport</Link>
            </div>
          </div>
          {/* Passport preview card */}
          <div className="rise mx-auto w-full max-w-sm rounded-3xl bg-cream p-5 text-ink shadow-2xl ring-1 ring-black/5">
            <div className="flex items-start justify-between">
              <div>
                <div className="eyebrow">Crop Passport</div>
                <div className="mt-1 font-mono text-sm text-forest-900">CC-W26-0042</div>
              </div>
              <GradeBadge grade="A" size="lg" />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div><div className="text-xs text-ink/50">Origin</div><div className="font-medium">Dakha, Ludhiana</div></div>
              <div><div className="text-xs text-ink/50">Variety</div><div className="font-medium">HD-3086</div></div>
              <div><div className="text-xs text-ink/50">Protein</div><div className="font-medium">12.8%</div></div>
              <div><div className="text-xs text-ink/50">Moisture</div><div className="font-medium">11.4%</div></div>
              <div><div className="text-xs text-ink/50">Lot</div><div className="font-medium">25 t · 500 bags</div></div>
              <div><div className="text-xs text-ink/50">Lab</div><div className="font-medium">PAU Ludhiana</div></div>
            </div>
            <div className="mt-4 flex items-center gap-3 rounded-2xl bg-forest-50 px-4 py-3">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-forest-600 text-white">✓</span>
              <div className="text-sm"><div className="font-semibold text-forest-800">Record intact</div><div className="font-mono text-[11px] text-forest-800/60">sha256 9f3c1a…e07b</div></div>
            </div>
          </div>
        </div>
      </section>

      {/* Try as */}
      <section id="try" className="mx-auto max-w-7xl scroll-mt-6 px-4 py-14">
        <div className="eyebrow">Jury demo</div>
        <h2 className="mt-1 text-3xl font-semibold text-forest-900">Step into any seat at the table</h2>
        <p className="mt-2 max-w-2xl text-ink/65">One click signs you into a pre-seeded demo account. Use the role switcher at the top of every page to follow a lot from field to foreign port.</p>
        {!isConfigured && <div className="mt-4"><ErrorNote error="Supabase is not configured for this build (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)." /></div>}
        {err && <div className="mt-4"><ErrorNote error={err} /></div>}
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TRY.map((t) => (
            <button key={t.key} onClick={() => tryAs(t.key)} disabled={!!busy}
              className="card group flex flex-col p-5 text-left transition hover:-translate-y-0.5 hover:border-forest-500 hover:shadow-lg disabled:opacity-60">
              <div className="text-xs font-semibold uppercase tracking-wider text-wheat-700">Try as</div>
              <div className="mt-1 font-serif text-xl font-semibold text-forest-900">{t.title}</div>
              <div className="mt-1 text-sm font-medium text-forest-700">{t.line}</div>
              <p className="mt-3 flex-1 text-sm text-ink/65">{t.body}</p>
              <div className="mt-4 flex items-center justify-between text-sm font-semibold text-forest-700">
                <span>{busy === t.key ? 'Signing in…' : 'Enter →'}</span>
                {t.pa && <span className="text-xs font-normal text-ink/45">{t.pa}</span>}
              </div>
            </button>
          ))}
        </div>
        <p className="mt-4 text-sm text-ink/55">Prefer your own account? <Link to="/signup" className="font-medium text-forest-700 underline">Sign up</Link> as a farmer, exporter or buyer — each has its own onboarding.</p>
      </section>

      {/* How it works */}
      <section className="border-y border-forest-900/10 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14">
          <div className="eyebrow">How it works</div>
          <h2 className="mt-1 text-3xl font-semibold text-forest-900">Five steps from field to foreign port</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-5">
            {STEPS.map((s) => (
              <div key={s.n} className="relative">
                <div className="font-serif text-3xl font-semibold text-wheat-400">{s.n}</div>
                <div className="mt-2 font-semibold text-forest-900">{s.t}</div>
                <p className="mt-1 text-sm text-ink/65">{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Grades + who it serves */}
      <section className="mx-auto grid max-w-7xl gap-8 px-4 py-14 lg:grid-cols-2">
        <div>
          <div className="eyebrow">The grade is the product</div>
          <h2 className="mt-1 text-3xl font-semibold text-forest-900">Three grades. One honest standard.</h2>
          <p className="mt-2 text-ink/65">Crop Chain draft standard v0.1 — moisture, protein, test weight, foreign matter, damaged grains and a pesticide-residue screen.</p>
          <div className="mt-6 space-y-3">
            {([['A', 'Premium export', 'High-protein milling · protein ≥ 12% · moisture ≤ 12% · test weight ≥ 78 kg/hl'],
               ['B', 'Standard export', 'Fair-average milling · protein ≥ 10.5% · moisture ≤ 12.5% · test weight ≥ 76 kg/hl'],
               ['C', 'Below export spec', 'Sold domestically — cannot be listed for export']] as const).map(([g, n, d]) => (
              <div key={g} className="card flex items-center gap-4 p-4">
                <GradeBadge grade={g} size="lg" />
                <div><div className="font-semibold text-forest-900">{n}</div><div className="text-sm text-ink/60">{d}</div></div>
              </div>
            ))}
          </div>
        </div>
        <div className="grid gap-4 self-start">
          {[
            ['Farmers & FPOs', 'Your grade. Your price.', 'A lab grade turns a heap of wheat into a priced asset. FPO plan ₹999/month — free in Year 1.'],
            ['Exporters', 'Zero-doubt compliance.', 'Buy lots with sealed lab results, build containers that meet the importer’s spec. ₹4,999/month.'],
            ['Foreign buyers', 'Scan. See. Trust.', 'Every bag’s QR opens its passport: origin, lab values, chain of custody, integrity check.'],
          ].map(([who, line, d]) => (
            <div key={who} className="card p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-wheat-700"><WheatMark className="h-4 w-4" />{who}</div>
              <div className="mt-1 font-serif text-xl font-semibold text-forest-900">{line}</div>
              <p className="mt-1 text-sm text-ink/65">{d}</p>
            </div>
          ))}
          <div className="rounded-2xl bg-wheat-50 p-5 text-sm text-wheat-700 ring-1 ring-wheat-200">
            <b>Pilot:</b> free 20-lot pilot at the Apr–May 2027 harvest with PAU Ludhiana (NABL) as QA partner. Certificate ₹9,000 per lot (~1.4% of lot value).
          </div>
        </div>
      </section>
      <Footer />
    </div>
  )
}
