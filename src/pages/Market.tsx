import { useMemo, useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { rpc } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { useAction, useAsync } from '../lib/useAsync'
import type { Order, VerifyLot } from '../lib/types'
import { GRADE_INFO } from '../lib/grading'
import { date, inr, usd } from '../lib/format'
import { Empty, ErrorNote, GradePill, LabVerified, Spinner } from '../components/ui'
import { LabTable } from '../components/LabTable'
import { IntegrityBadge, LedgerTimeline } from '../components/Ledger'
import { QR } from '../components/QR'
import { ConsignmentDetail } from '../components/Consignment'

interface MarketLot {
  id: string; code: string; fpo_name: string; district: string; village: string; variety: string
  harvest_date: string; quantity_t: number; bags: number; grade: 'A' | 'B'; ask_price_per_t: number
  protein: number | null; moisture: number | null; test_weight: number | null; is_simulated: boolean | null; listed_at: string
}
interface MarketConsignment {
  id: string; code: string; grade: 'A' | 'B'; ask_price_per_t: number; destination_port: string; destination_country: string | null
  exporter: string; created_at: string; lots: number; quantity_t: number; districts: string[]; protein_min: number | null; protein_max: number | null
}
interface Stats { lots_graded: number; tonnes_listed: number; tonnes_traded: number; avg_protein: number; fpos: number; export_listed: number }

/* ------------------------------------------------------------------ */
/* Marketplace home                                                    */
/* ------------------------------------------------------------------ */
export function Marketplace() {
  const { profile } = useAuth()
  const [sp, setSp] = useSearchParams()
  const tab = sp.get('tab') === 'export' ? 'export' : 'lots'
  const { data, loading, error } = useAsync(async () => {
    const [lots, cons, stats] = await Promise.all([
      rpc<MarketLot[]>('market_lots'), rpc<MarketConsignment[]>('market_consignments'), rpc<Stats>('market_stats'),
    ])
    return { lots, cons, stats }
  })
  const [q, setQ] = useState('')
  const [grade, setGrade] = useState<'all' | 'A' | 'B'>('all')
  const [district, setDistrict] = useState('all')
  const [variety, setVariety] = useState('all')
  const [minProtein, setMinProtein] = useState('')
  const [sort, setSort] = useState('new')

  const lots = useMemo(() => {
    const term = q.trim().toLowerCase()
    const out = (data?.lots ?? []).filter((l) =>
      (grade === 'all' || l.grade === grade) && (district === 'all' || l.district === district) &&
      (variety === 'all' || l.variety === variety) && (!minProtein || (l.protein ?? 0) >= Number(minProtein)) &&
      (!term || `${l.code} ${l.fpo_name} ${l.district} ${l.variety} ${l.village}`.toLowerCase().includes(term)))
    return out.sort((a, b) => sort === 'price' ? a.ask_price_per_t - b.ask_price_per_t : sort === 'protein' ? (b.protein ?? 0) - (a.protein ?? 0) : b.code.localeCompare(a.code))
  }, [data, q, grade, district, variety, minProtein, sort])
  const cons = useMemo(() => (data?.cons ?? []).filter((c) => (grade === 'all' || c.grade === grade) &&
    (!q.trim() || `${c.code} ${c.exporter} ${c.destination_port} ${c.districts.join(' ')}`.toLowerCase().includes(q.trim().toLowerCase()))), [data, q, grade])
  const districts = Array.from(new Set((data?.lots ?? []).map((l) => l.district))).sort()
  const varieties = Array.from(new Set((data?.lots ?? []).map((l) => l.variety))).sort()
  const s = data?.stats

  return (
    <div>
      {/* Hero */}
      <section className="overflow-hidden rounded-[28px] bg-white">
        <div className="field-bg relative grid gap-8 px-6 py-8 text-white sm:px-10 sm:py-10 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
          <p className="max-w-md text-[15px] leading-relaxed text-white/70">
            <span className="text-white">Lab-graded wheat from Punjab FPOs.</span> Every 25-tonne lot is tested, graded and sealed on a tamper-evident ledger — so you can buy on the grade.
          </p>
          <h1 className="mt-6 text-[40px] font-normal leading-[0.95] tracking-tightest sm:text-[64px] lg:text-[76px]">
            Graded. Sealed. <span className="text-white/55">Traded.</span>
          </h1>
          </div>
          <div className="flex w-full max-w-md lg:w-[420px] items-center gap-2 rounded-full bg-white/95 p-1.5 pl-5 text-ink shadow-lg">
            <span className="text-ink/35">⌕</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search variety, district, FPO or lot code"
              className="min-w-0 flex-1 bg-transparent py-2 text-[15px] outline-none placeholder:text-ink/40" />
            <a href="#listings" className="btn-primary !py-2.5">Browse</a>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-y-5 px-6 py-6 sm:px-10 lg:grid-cols-4">
          <BigStat value={s ? String(s.lots_graded) : '—'} label="Lots lab-graded" />
          <BigStat value={s ? `${s.tonnes_listed} t` : '—'} label="Available now" />
          <BigStat value={s ? `${s.avg_protein}%` : '—'} label="Average protein" />
          <BigStat value={s ? String(s.fpos) : '—'} label="FPOs selling" />
        </div>
      </section>

      {/* Listings */}
      <section id="listings" className="mt-10 scroll-mt-24">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-full border border-ink/[0.07] bg-white p-1">
            {([['lots', `Harvest lots`, data?.lots.length], ['export', 'Export consignments', data?.cons.length]] as const).map(([k, l, n]) => (
              <button key={k} onClick={() => setSp(k === 'export' ? { tab: 'export' } : {})}
                className={`rounded-full px-4 py-1.5 text-sm transition ${tab === k ? 'bg-forest-900 text-white' : 'text-ink/60 hover:text-ink'}`}>
                {l} <span className={tab === k ? 'text-white/60' : 'text-ink/35'}>{n ?? ''}</span>
              </button>
            ))}
          </div>
          <div className="text-[13px] text-ink/50">
            {tab === 'lots' ? 'Sold by FPOs to Indian wholesalers & exporters · 25 t per lot' : 'Sold by Indian exporters (IEC holders) to importers abroad'}
            {profile?.role === 'farmer' && <> · <Link to="/farmer/new" className="text-forest-700 underline">List your harvest</Link></>}
          </div>
        </div>

        <ErrorNote error={error} />
        {loading ? <Spinner label="Loading listings…" /> : tab === 'lots' ? (
          <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
            <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
              <Filter label="Grade">
                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'A', 'B'] as const).map((g) => (
                    <button key={g} onClick={() => setGrade(g)} className={`rounded-full border px-3 py-1 text-[13px] ${grade === g ? 'border-forest-900 bg-forest-900 text-white' : 'border-ink/10 bg-white'}`}>{g === 'all' ? 'All' : `Grade ${g}`}</button>
                  ))}
                </div>
              </Filter>
              <Filter label="District">
                <select className="input !py-2 text-sm" value={district} onChange={(e) => setDistrict(e.target.value)}><option value="all">All Punjab</option>{districts.map((d) => <option key={d}>{d}</option>)}</select>
              </Filter>
              <Filter label="Variety">
                <select className="input !py-2 text-sm" value={variety} onChange={(e) => setVariety(e.target.value)}><option value="all">All varieties</option>{varieties.map((d) => <option key={d}>{d}</option>)}</select>
              </Filter>
              <Filter label="Min. protein">
                <div className="flex flex-wrap gap-1.5">
                  {['', '11', '12', '12.5'].map((p) => (
                    <button key={p} onClick={() => setMinProtein(p)} className={`rounded-full border px-3 py-1 text-[13px] ${minProtein === p ? 'border-forest-900 bg-forest-900 text-white' : 'border-ink/10 bg-white'}`}>{p ? `${p}%+` : 'Any'}</button>
                  ))}
                </div>
              </Filter>
              <Filter label="Sort by">
                <select className="input !py-2 text-sm" value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option value="new">Newest</option><option value="price">Price: low to high</option><option value="protein">Protein: high to low</option>
                </select>
              </Filter>
            </aside>
            {lots.length === 0 ? <Empty title="No lots match">Try clearing a filter.</Empty> : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{lots.map((l) => <LotCard key={l.id} l={l} />)}</div>
            )}
          </div>
        ) : cons.length === 0 ? <Empty title="No export consignments listed right now">Exporters list new containers after each buying round.</Empty> : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{cons.map((c) => <ConsignmentCard key={c.id} c={c} />)}</div>
        )}
      </section>

      {/* How trading works — compact */}
      <section className="mt-14 grid gap-px overflow-hidden rounded-[28px] border border-ink/[0.07] bg-ink/[0.07] sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['01', 'Farmers list', 'FPOs register a 25 t lot and send a sealed sample to the lab.'],
          ['02', 'Lab grades it', 'PAU Ludhiana (NABL) tests it; the result is graded A, B or C and sealed.'],
          ['03', 'Wholesalers buy', 'Buy on the grade. Payment is held until you confirm the lot arrived.'],
          ['04', 'Ship abroad', 'Exporters bundle lots into containers; importers verify by QR on arrival.'],
        ].map(([n, t, d]) => (
          <div key={n} className="bg-white p-6">
            <div className="text-[13px] text-ink/40">{n}</div>
            <div className="mt-6 text-lg font-medium">{t}</div>
            <p className="mt-1 text-sm text-ink/55">{d}</p>
          </div>
        ))}
      </section>
    </div>
  )
}

function BigStat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <div className="text-[30px] font-normal leading-none tracking-tight text-ink sm:text-[40px]">{value}</div>
      <div className="mt-2 text-[14px] text-ink/55">{label}</div>
    </div>
  )
}

function Filter({ label, children }: { label: string; children: ReactNode }) {
  return <div><div className="mb-2 text-[13px] font-medium text-ink/55">{label}</div>{children}</div>
}

function LotCard({ l }: { l: MarketLot }) {
  return (
    <Link to={`/lot/${l.code}`} className="card group flex flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-[0_8px_30px_rgba(20,40,27,0.08)]">
      <div className="flex items-center justify-between">
        <GradePill grade={l.grade} />
        {l.is_simulated != null && <LabVerified simulated={!!l.is_simulated} />}
      </div>
      <div className="mt-4 text-lg font-medium leading-tight">{l.variety} wheat · {l.quantity_t} t</div>
      <div className="mt-1 text-[13px] text-ink/55">{l.fpo_name} · {l.village}, {l.district}</div>
      <div className="mt-4 grid grid-cols-3 divide-x divide-ink/[0.07] rounded-xl bg-cream py-2.5 text-center">
        <Spec k="Protein" v={l.protein != null ? `${l.protein}%` : '—'} />
        <Spec k="Moisture" v={l.moisture != null ? `${l.moisture}%` : '—'} />
        <Spec k="Test wt" v={l.test_weight != null ? `${l.test_weight}` : '—'} />
      </div>
      <div className="mt-5 flex items-end justify-between">
        <div>
          <div className="text-[22px] font-medium tracking-tight">{inr(l.ask_price_per_t)}<span className="text-sm font-normal text-ink/45"> /t</span></div>
          <div className="text-[12px] text-ink/45">{inr(l.ask_price_per_t * l.quantity_t, { compact: true })} for the lot · harvest {date(l.harvest_date)}</div>
        </div>
        <span className="rounded-full bg-forest-900 px-3.5 py-1.5 text-[13px] font-medium text-white transition group-hover:bg-forest-700">View</span>
      </div>
      <div className="mt-3 font-mono text-[11px] text-ink/35">{l.code}</div>
    </Link>
  )
}

function Spec({ k, v }: { k: string; v: string }) {
  return <div><div className="text-[11px] text-ink/45">{k}</div><div className="text-[15px] font-medium">{v}</div></div>
}

function ConsignmentCard({ c }: { c: MarketConsignment }) {
  return (
    <Link to={`/consignment/${c.code}`} className="card group flex flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-[0_8px_30px_rgba(20,40,27,0.08)]">
      <div className="flex items-center justify-between"><GradePill grade={c.grade} /><span className="text-[12px] text-ink/45">{c.lots} lots · {c.quantity_t} t</span></div>
      <div className="mt-4 text-lg font-medium leading-tight">Punjab wheat → {c.destination_port}</div>
      <div className="mt-1 text-[13px] text-ink/55">{c.exporter} · from {c.districts.join(', ')}</div>
      <div className="mt-4 grid grid-cols-2 divide-x divide-ink/[0.07] rounded-xl bg-cream py-2.5 text-center">
        <Spec k="Protein" v={c.protein_min != null ? `${c.protein_min}–${c.protein_max}%` : '—'} />
        <Spec k="Destination" v={c.destination_country ?? '—'} />
      </div>
      <div className="mt-5 flex items-end justify-between">
        <div>
          <div className="text-[22px] font-medium tracking-tight">{inr(c.ask_price_per_t)}<span className="text-sm font-normal text-ink/45"> /t</span></div>
          <div className="text-[12px] text-ink/45">≈ {usd(c.ask_price_per_t)}/t · {inr(c.ask_price_per_t * c.quantity_t, { compact: true })} total</div>
        </div>
        <span className="rounded-full bg-forest-900 px-3.5 py-1.5 text-[13px] font-medium text-white group-hover:bg-forest-700">View</span>
      </div>
      <div className="mt-3 font-mono text-[11px] text-ink/35">{c.code}</div>
    </Link>
  )
}

/* ------------------------------------------------------------------ */
/* Lot product page                                                    */
/* ------------------------------------------------------------------ */
export function LotPage() {
  const { code = '' } = useParams()
  const { profile, session } = useAuth()
  const nav = useNavigate()
  const { data, loading, error } = useAsync(() => rpc<VerifyLot | null>('verify_lot', { p_code: code }), [code])
  const { busy, error: buyErr, run } = useAction()
  const [confirm, setConfirm] = useState(false)
  if (loading) return <Spinner />
  if (error) return <ErrorNote error={error} />
  if (!data) return <Empty title={`No lot ${code}`} />
  const { lot, lab, ledger } = data
  const price = Number(lot.ask_price_per_t ?? 0)
  const subtotal = price * Number(lot.quantity_t)
  const fee = Math.round(subtotal * 0.01)
  const forSale = lot.status === 'listed' && !lot.flagged

  const buy = () => run(async () => {
    const o = await rpc<Order>('buy_lot', { p_lot_id: lot.id })
    nav(`/orders/${o.id}?new=1`)
  })

  return (
    <div>
      <nav className="mb-5 text-[13px] text-ink/45"><Link to="/" className="hover:text-ink">Marketplace</Link> / <Link to="/" className="hover:text-ink">Harvest lots</Link> / <span className="text-ink/70">{lot.code}</span></nav>
      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <div>
            <div className="flex flex-wrap items-center gap-2"><GradePill grade={lot.grade} />{lab && <LabVerified simulated={lab.is_simulated} />}</div>
            <h1 className="mt-3 text-[32px] font-medium leading-tight tracking-tight sm:text-[44px]">{lot.variety} wheat · {lot.quantity_t} t</h1>
            <p className="mt-1 text-ink/55">{lot.fpo_name} · {lot.village}, {lot.district}, Punjab · harvested {date(lot.harvest_date)}</p>
          </div>

          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-ink/[0.07] bg-ink/[0.07] sm:grid-cols-4">
            {[['Quantity', `${lot.quantity_t} t`], ['Packing', `${lot.bags} × 50 kg bags`], ['Variety', lot.variety], ['Lot code', lot.code]].map(([k, v]) => (
              <div key={k} className="bg-white px-4 py-3.5"><div className="text-[12px] text-ink/45">{k}</div><div className={`mt-0.5 font-medium ${k === 'Lot code' ? 'font-mono text-sm' : ''}`}>{v}</div></div>
            ))}
          </div>

          <section className="card p-5">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-medium">Lab report</h2>
              {lab && <span className="text-[12px] text-ink/45">{lab.lab_name} · {date(lab.tested_at)}</span>}
            </div>
            {lab ? <LabTable values={lab} /> : <p className="text-sm text-ink/55">Awaiting lab results.</p>}
            {lot.grade && <p className="mt-3 rounded-xl bg-cream px-4 py-3 text-sm text-ink/65"><b className="font-medium text-ink">Grade {lot.grade} — {GRADE_INFO[lot.grade].name}.</b> {GRADE_INFO[lot.grade].use}.</p>}
          </section>

          <section className="card p-5">
            <h2 className="mb-1 text-lg font-medium">Seller</h2>
            <p className="text-sm text-ink/60">{lot.farmer} — a farmer producer organisation in {lot.village}, {lot.district}. Lot stored at the FPO warehouse; lifted by the buyer’s truck within 48 hours of dispatch.</p>
          </section>

          <details className="card group p-5">
            <summary className="flex cursor-pointer list-none items-center justify-between text-lg font-medium">Chain of custody <span className="text-sm font-normal text-ink/45 group-open:hidden">{ledger.length} sealed events ▾</span></summary>
            <div className="mt-4"><LedgerTimeline rows={ledger} /></div>
          </details>
        </div>

        {/* Buy box */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="card p-6">
            {forSale ? (
              <>
                <div className="text-[13px] text-ink/50">Price</div>
                <div className="text-[36px] font-medium leading-tight tracking-tight">{inr(price)}<span className="text-base font-normal text-ink/45"> /t</span></div>
                <div className="mt-4 space-y-2 border-t border-ink/[0.07] pt-4 text-sm">
                  <Row k={`${lot.quantity_t} t × ${inr(price)}`} v={inr(subtotal)} />
                  <Row k="Platform fee (1%)" v={inr(fee)} />
                  <Row k="Lab certificate" v="Paid by seller" muted />
                  <div className="flex justify-between border-t border-ink/[0.07] pt-2 text-base font-medium"><span>Total</span><span>{inr(subtotal + fee)}</span></div>
                </div>
                {profile?.role === 'exporter' ? (
                  !confirm ? <button className="btn-primary mt-5 w-full !py-3 text-[15px]" onClick={() => setConfirm(true)}>Buy this lot</button> : (
                    <div className="mt-5 space-y-2">
                      <button className="btn-gold w-full !py-3 text-[15px]" disabled={busy} onClick={buy}>{busy ? 'Placing order…' : `Confirm order · ${inr(subtotal + fee, { compact: true })}`}</button>
                      <button className="btn-ghost w-full" onClick={() => setConfirm(false)}>Cancel</button>
                    </div>
                  )
                ) : session && profile ? (
                  <p className="mt-5 rounded-xl bg-cream px-4 py-3 text-sm text-ink/60">Harvest lots are bought by registered wholesalers and exporters. {profile.role === 'farmer' ? 'This is a seller account.' : profile.role === 'buyer' ? 'Importers buy export consignments.' : ''}</p>
                ) : (
                  <div className="mt-5 space-y-2">
                    <Link to="/login" className="btn-primary w-full !py-3">Sign in to buy</Link>
                    <p className="text-center text-[12px] text-ink/45">Or use “Try as Wholesaler” in the demo bar above.</p>
                  </div>
                )}
                <ErrorNote error={buyErr} />
                <ul className="mt-5 space-y-1.5 text-[13px] text-ink/55">
                  <li>✓ Payment held by Crop Chain until you confirm receipt</li>
                  <li>✓ Ownership transfer sealed on the ledger</li>
                  <li>✓ Track dispatch from the FPO warehouse</li>
                </ul>
              </>
            ) : (
              <>
                <div className="text-[13px] text-ink/50">Availability</div>
                <div className="mt-1 text-2xl font-medium">{lot.flagged ? 'On hold' : lot.status === 'sold' || lot.status === 'in_consignment' ? 'Sold' : 'Not listed'}</div>
                <p className="mt-2 text-sm text-ink/55">{lot.status === 'sold' || lot.status === 'in_consignment' ? `Now held by ${lot.owner}.` : 'This lot is not currently for sale.'}</p>
                <Link to="/" className="btn-ghost mt-4 w-full">Browse available lots</Link>
              </>
            )}
          </div>
          <IntegrityBadge rows={ledger} lab={lab} />
          <div className="card flex items-center gap-4 p-4">
            <QR code={lot.code} size={84} caption={false} />
            <div className="text-[13px] text-ink/55">Crop Passport QR, printed on all {lot.bags} bags. <Link to={`/verify/${lot.code}`} className="text-forest-700 underline">Open verify page</Link></div>
          </div>
        </aside>
      </div>
    </div>
  )
}

function Row({ k, v, muted }: { k: string; v: string; muted?: boolean }) {
  return <div className={`flex justify-between ${muted ? 'text-ink/45' : 'text-ink/70'}`}><span>{k}</span><span className="tabular-nums">{v}</span></div>
}

export function ConsignmentPage() {
  const { code = '' } = useParams()
  return (
    <div>
      <nav className="mb-5 text-[13px] text-ink/45"><Link to="/" className="hover:text-ink">Marketplace</Link> / <Link to="/?tab=export" className="hover:text-ink">Export consignments</Link> / <span className="text-ink/70">{code}</span></nav>
      <ConsignmentDetail code={code} />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Sell page (public)                                                  */
/* ------------------------------------------------------------------ */
export function SellPage() {
  const { profile } = useAuth()
  const { signInDemo } = useAuth()
  const nav = useNavigate()
  const { busy, error, run } = useAction()
  if (profile?.role === 'farmer') return <Navigate to="/farmer/new" replace />
  return (
    <div className="mx-auto max-w-4xl">
      <div className="overflow-hidden rounded-[28px] bg-white">
        <div className="field-bg px-6 py-12 text-white sm:px-10">
          <div className="text-[13px] text-white/60">For farmers & FPOs · ਕਿਸਾਨਾਂ ਲਈ</div>
          <h1 className="mt-4 text-[40px] font-normal leading-[1] tracking-tightest sm:text-[64px]">Your grade.<br />Your price.</h1>
          <p className="mt-5 max-w-lg text-white/70">Register a 25-tonne lot, get it lab-tested by PAU Ludhiana, and list it to verified wholesalers at a price your grade can defend.</p>
          <div className="mt-7 flex flex-wrap gap-2">
            <Link to="/signup" className="btn-gold !px-6 !py-3">Create a seller account</Link>
            <button className="btn !px-6 !py-3 border border-white/25 text-white hover:bg-white/10" disabled={busy}
              onClick={() => run(async () => { await signInDemo('farmer'); nav('/farmer/new') })}>{busy ? 'Opening…' : 'Try with the demo farmer'}</button>
          </div>
          <div className="mt-3"><ErrorNote error={error} /></div>
        </div>
        <div className="grid gap-px bg-ink/[0.07] sm:grid-cols-3">
          {[['Register', 'Variety, harvest date, 500 bags × 50 kg. Your lot gets a permanent code and QR.'],
            ['Test', 'A sealed sample goes to the lab (≈72 h). Moisture, protein, test weight, purity, residue.'],
            ['Sell', 'Grade A or B lots go live to wholesalers. Payment is released when they receive it.']].map(([t, d], i) => (
            <div key={t} className="bg-white p-6"><div className="text-[13px] text-ink/40">0{i + 1}</div><div className="mt-4 text-lg font-medium">{t}</div><p className="mt-1 text-sm text-ink/55">{d}</p></div>
          ))}
        </div>
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="card p-5"><div className="text-[13px] text-ink/50">Lab certificate</div><div className="mt-1 text-2xl font-medium">₹9,000<span className="text-sm text-ink/45"> /lot</span></div><p className="mt-1 text-[13px] text-ink/50">≈1.4% of lot value · free in the 2027 pilot</p></div>
        <div className="card p-5"><div className="text-[13px] text-ink/50">Platform fee</div><div className="mt-1 text-2xl font-medium">1%</div><p className="mt-1 text-[13px] text-ink/50">of the sale, only when you sell</p></div>
        <div className="card p-5"><div className="text-[13px] text-ink/50">FPO plan</div><div className="mt-1 text-2xl font-medium">₹999<span className="text-sm text-ink/45"> /mo</span></div><p className="mt-1 text-[13px] text-ink/50">free in Year 1</p></div>
      </div>
    </div>
  )
}
