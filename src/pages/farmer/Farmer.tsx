import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase, rpc } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { useAction, useAsync } from '../../lib/useAsync'
import type { LabResult, Lot, Order, VerifyLot } from '../../lib/types'
import { GRADE_INFO, gradeLot, simulateLabValues, FIELDS, type LabValues } from '../../lib/grading'
import { VARIETIES, date, inr, num } from '../../lib/format'
import { BackLink, Empty, ErrorNote, Field, GradeBadge, LabVerified, Notice, PageHeader, Spinner, Stat, StatusPill } from '../../components/ui'
import { LabTable } from '../../components/LabTable'
import { QR } from '../../components/QR'
import { IntegrityBadge, LedgerTimeline } from '../../components/Ledger'

async function myLots(uid: string) {
  const { data, error } = await supabase.from('lots').select('*, lab_results(*)').eq('farmer_id', uid).order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as Lot[]
}
async function myStage1Orders(uid: string) {
  const { data, error } = await supabase.from('orders').select('*').eq('seller_id', uid).eq('stage', 1).order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as Order[]
}
const payout = (o: Order) => Number(o.total) - Number(o.platform_fee) - Number(o.cert_fee)

export function FarmerDashboard() {
  const { profile } = useAuth()
  const { data: lots, loading, error } = useAsync(() => myLots(profile!.id), [profile?.id])
  const { data: orders } = useAsync(() => myStage1Orders(profile!.id), [profile?.id])
  if (loading) return <Spinner />
  const l = lots ?? []
  const earned = (orders ?? []).reduce((s, o) => s + payout(o), 0)
  const gradeCounts = { A: l.filter((x) => x.grade === 'A').length, B: l.filter((x) => x.grade === 'B').length, C: l.filter((x) => x.grade === 'C').length }
  return (
    <div>
      <PageHeader eyebrow="Your grade. Your price. · ਤੁਹਾਡਾ ਗ੍ਰੇਡ, ਤੁਹਾਡੀ ਕੀਮਤ" title={`Sat Sri Akal, ${profile?.display_name?.split(' ')[0] ?? ''}`}
        subtitle={`${profile?.org_name} · ${profile?.village}, ${profile?.district}`}
        actions={<Link to="/farmer/new" className="btn-gold">+ Register a lot · ਨਵਾਂ ਲਾਟ</Link>} />
      <ErrorNote error={error} />
      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Lots registered" value={l.length} hint={`${l.reduce((s, x) => s + Number(x.quantity_t), 0)} t total`} />
        <Stat label="Grades" value={<span className="flex gap-3 text-xl"><span className="text-forest-700">A {gradeCounts.A}</span><span className="text-wheat-600">B {gradeCounts.B}</span><span className="text-stone-500">C {gradeCounts.C}</span></span>} />
        <Stat label="Listed now" value={l.filter((x) => x.status === 'listed').length} hint="visible to verified exporters" />
        <Stat label="Net payouts" value={inr(earned, { compact: true })} hint={`${orders?.length ?? 0} lots sold`} />
      </div>
      <h2 className="mb-3 text-xl font-semibold text-forest-900">My lots · ਮੇਰੇ ਲਾਟ</h2>
      {l.length === 0 ? (
        <Empty title="No lots yet">Register your first 25 t lot and get it lab-graded. <Link to="/farmer/new" className="text-forest-700 underline">Register a lot →</Link></Empty>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {l.map((lot) => <LotCard key={lot.id} lot={lot} />)}
        </div>
      )}
    </div>
  )
}

function LotCard({ lot }: { lot: Lot }) {
  const next = { registered: 'Test your harvest →', testing: 'At the lab — enter or simulate →', graded: lot.grade === 'C' ? 'Sell domestically' : 'Set price & list →', listed: `Listed at ${inr(lot.ask_price_per_t)}/t`, sold: 'Sold to exporter', in_consignment: 'Shipping abroad' }[lot.status]
  return (
    <Link to={`/farmer/lot/${lot.id}`} className="card group flex flex-col p-4 transition hover:border-forest-500 hover:shadow-md">
      <div className="flex items-start justify-between">
        <div>
          <div className="font-mono text-sm text-forest-900">{lot.code}</div>
          <div className="text-xs text-ink/55">{lot.variety} · harvested {date(lot.harvest_date)}</div>
        </div>
        <GradeBadge grade={lot.grade} />
      </div>
      <div className="mt-3 flex items-center justify-between">
        <StatusPill status={lot.status} />
        <span className="text-xs text-ink/55">{lot.quantity_t} t · {lot.bags} bags</span>
      </div>
      <div className="mt-3 border-t border-forest-900/5 pt-3 text-sm font-medium text-forest-700">{next}</div>
    </Link>
  )
}

export function RegisterLot() {
  const { profile } = useAuth()
  const nav = useNavigate()
  const { busy, error, run } = useAction()
  const [variety, setVariety] = useState('HD-3086')
  const [harvest, setHarvest] = useState('2026-04-20')
  const [qty, setQty] = useState('25')
  const [bags, setBags] = useState('500')
  const [village, setVillage] = useState(profile?.village ?? '')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const lot = await run(() => rpc<Lot>('register_lot', { p_variety: variety, p_harvest_date: harvest, p_quantity_t: Number(qty), p_bags: Number(bags), p_village: village }))
    if (lot) nav(`/farmer/lot/${lot.id}?new=1`)
  }
  return (
    <div className="mx-auto max-w-xl">
      <BackLink to="/farmer">My lots</BackLink>
      <PageHeader eyebrow="Step 1 · ਕਦਮ 1" title="Register a harvest lot · ਨਵਾਂ ਲਾਟ" subtitle="One lot = 25 t ≈ one 20-ft container = 500 bags × 50 kg. It gets a permanent code and Crop Passport." />
      <form onSubmit={submit} className="card grid gap-4 p-6 sm:grid-cols-2">
        <Field label="Variety · ਕਿਸਮ">
          <select className="input" value={variety} onChange={(e) => setVariety(e.target.value)}>{VARIETIES.map((v) => <option key={v}>{v}</option>)}</select>
        </Field>
        <Field label="Harvest date · ਵਾਢੀ ਦੀ ਤਾਰੀਖ"><input className="input" type="date" required value={harvest} max="2026-12-31" onChange={(e) => setHarvest(e.target.value)} /></Field>
        <Field label="Quantity (t)"><input className="input" type="number" step="0.5" min="1" max="30" required value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
        <Field label="Bags (50 kg)"><input className="input" type="number" min="1" required value={bags} onChange={(e) => setBags(e.target.value)} /></Field>
        <div className="sm:col-span-2"><Field label="Village · ਪਿੰਡ" hint={`District: ${profile?.district} · FPO: ${profile?.org_name}`}><input className="input" value={village} onChange={(e) => setVillage(e.target.value)} /></Field></div>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
        <button className="btn-primary sm:col-span-2" disabled={busy}>{busy ? 'Registering…' : 'Register lot · ਰਜਿਸਟਰ ਕਰੋ'}</button>
      </form>
    </div>
  )
}

async function loadLot(id: string) {
  const { data, error } = await supabase.from('lots').select('*, lab_results(*)').eq('id', id).single()
  if (error) throw error
  const lot = data as Lot
  const v = await rpc<VerifyLot>('verify_lot', { p_code: lot.code })
  return { lot, verify: v }
}

export function FarmerLot() {
  const { id = '' } = useParams()
  const { data, loading, error, reload } = useAsync(() => loadLot(id), [id])
  if (loading && !data) return <Spinner />
  if (error || !data) return <ErrorNote error={error ?? 'Lot not found'} />
  const { lot, verify } = data
  const lab = (Array.isArray(lot.lab_results) ? lot.lab_results[0] : lot.lab_results) as LabResult | null
  return (
    <div>
      <BackLink to="/farmer">My lots</BackLink>
      <PageHeader eyebrow={`${lot.fpo_name} · ${lot.district}`} title={<span className="font-mono">{lot.code}</span>}
        subtitle={`${lot.variety} · ${lot.quantity_t} t · ${lot.bags} bags · harvested ${date(lot.harvest_date)}`}
        actions={<StatusPill status={lot.status} />} />
      <Progress status={lot.status} />
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {(lot.status === 'registered' || lot.status === 'testing') && <TestHarvest lot={lot} onDone={reload} />}
          {lab && lot.grade && <Certificate lot={lot} lab={lab} />}
          {(lot.status === 'graded' || lot.status === 'listed') && <ListLot lot={lot} onDone={reload} />}
          {lot.status === 'sold' || lot.status === 'in_consignment' ? <Notice tone="ok">Sold to <b>{verify.lot.owner}</b>. Payout details are under <Link className="underline" to="/farmer/sales">Sales &amp; payouts</Link>.</Notice> : null}
          <section className="card p-5">
            <h2 className="mb-4 text-lg font-semibold text-forest-900">Ledger · chain of custody</h2>
            <LedgerTimeline rows={verify.ledger} />
          </section>
        </div>
        <aside className="space-y-4">
          <div className="card flex flex-col items-center p-5 text-center">
            <div className="eyebrow mb-3">Crop Passport QR</div>
            <QR code={lot.code} size={180} />
            <p className="mt-3 text-xs text-ink/55">Printed on every bag. Anyone can scan it — no login — to see origin, grade and ledger integrity.</p>
          </div>
          <IntegrityBadge rows={verify.ledger} lab={verify.lab} />
        </aside>
      </div>
    </div>
  )
}

const STEPS = ['registered', 'testing', 'graded', 'listed', 'sold'] as const
function Progress({ status }: { status: Lot['status'] }) {
  const idx = status === 'in_consignment' ? 4 : STEPS.indexOf(status as (typeof STEPS)[number])
  const labels = ['Registered', 'Lab test', 'Graded', 'Listed', 'Sold']
  return (
    <ol className="grid grid-cols-5 gap-1.5">
      {labels.map((l, i) => (
        <li key={l} className="flex flex-col gap-1.5">
          <span className={`h-1.5 rounded-full ${i <= idx ? 'bg-forest-600' : 'bg-forest-100'}`} />
          <span className={`text-[11px] font-medium sm:text-xs ${i <= idx ? 'text-forest-800' : 'text-ink/40'}`}>{l}</span>
        </li>
      ))}
    </ol>
  )
}

const SIM_STEPS = [
  { t: 'Composite sample drawn & sealed', d: 'Probe samples from 50 of 500 bags, tamper-evident seal #' },
  { t: 'At QA partner lab — PAU Ludhiana (NABL)', d: 'NIR protein & moisture, test weight, sieving, residue screen' },
  { t: 'Results received', d: 'Values checked against Crop Chain draft standard v0.1' },
]

function TestHarvest({ lot, onDone }: { lot: Lot; onDone: () => void }) {
  const [mode, setMode] = useState<'choose' | 'sim' | 'manual'>('choose')
  const [step, setStep] = useState(-1)
  const [values, setValues] = useState<LabValues | null>(null)
  const { busy, error, run } = useAction()
  const [manual, setManual] = useState<Record<string, string>>({ moisture: '11.6', protein: '12.4', test_weight: '78.6', foreign_matter: '0.4', damaged: '0.8' })
  const [residue, setResidue] = useState(true)
  const seal = useState(() => Math.floor(100000 + Math.random() * 899999))[0]

  useEffect(() => {
    if (mode !== 'sim' || step < 0 || step >= SIM_STEPS.length) return
    const t = setTimeout(() => setStep(step + 1), step === 1 ? 1600 : 1100)
    return () => clearTimeout(t)
  }, [mode, step])

  useEffect(() => {
    if (mode === 'sim' && step === SIM_STEPS.length && values) {
      run(async () => {
        await rpc('record_lab_result', { p_lot_id: lot.id, p_moisture: values.moisture, p_protein: values.protein, p_test_weight: values.test_weight, p_foreign_matter: values.foreign_matter, p_damaged: values.damaged, p_residue_pass: values.residue_pass })
      }).then(() => setTimeout(onDone, 900))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step])

  const startSim = async () => {
    setMode('sim')
    if (lot.status === 'registered') await rpc('request_lab_test', { p_lot_id: lot.id }).catch(() => {})
    setValues(simulateLabValues())
    setStep(0)
  }
  const requestLab = () => run(async () => { await rpc('request_lab_test', { p_lot_id: lot.id }); onDone() })
  const submitManual = (e: FormEvent) => {
    e.preventDefault()
    run(async () => {
      await rpc('record_lab_result', { p_lot_id: lot.id, p_moisture: +manual.moisture, p_protein: +manual.protein, p_test_weight: +manual.test_weight, p_foreign_matter: +manual.foreign_matter, p_damaged: +manual.damaged, p_residue_pass: residue })
      onDone()
    })
  }
  const preview: LabValues = { moisture: +manual.moisture, protein: +manual.protein, test_weight: +manual.test_weight, foreign_matter: +manual.foreign_matter, damaged: +manual.damaged, residue_pass: residue }

  return (
    <section className="card overflow-hidden">
      <div className="border-b border-forest-900/10 bg-wheat-50 px-5 py-4">
        <div className="eyebrow">Step 2 · ਕਦਮ 2</div>
        <h2 className="text-xl font-semibold text-forest-900">Test your harvest · ਫ਼ਸਲ ਦੀ ਜਾਂਚ</h2>
        <p className="mt-1 text-sm text-ink/65">In the real world a sealed sample goes to PAU Ludhiana and results come back in about 72 hours. For the demo you can simulate it in seconds.</p>
      </div>
      <div className="p-5">
        {mode === 'choose' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <button onClick={startSim} className="btn-gold !py-4 text-base">⚗ Simulate lab test · ਜਾਂਚ ਕਰੋ</button>
            <button onClick={() => setMode('manual')} className="btn-ghost !py-4 text-base">Type lab values</button>
            {lot.status === 'registered' && <button onClick={requestLab} disabled={busy} className="text-sm text-forest-700 underline sm:col-span-2">or send to the real lab queue (admin enters results)</button>}
            {lot.status === 'testing' && <p className="text-center text-xs text-ink/55 sm:col-span-2">Sample is in the lab queue — Crop Chain admin can enter results, or simulate here.</p>}
          </div>
        )}
        {mode === 'sim' && (
          <div>
            <ol className="space-y-4">
              {SIM_STEPS.map((s, i) => (
                <li key={s.t} className={`flex gap-3 transition ${i <= step ? 'opacity-100' : 'opacity-30'}`}>
                  <span className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${i < step ? 'bg-forest-600 text-white' : i === step ? 'bg-wheat-400 text-forest-900' : 'bg-forest-100 text-forest-700'}`}>
                    {i < step ? '✓' : i === step ? <span className="h-3 w-3 animate-spin rounded-full border-2 border-forest-900/30 border-t-forest-900" /> : i + 1}
                  </span>
                  <div><div className="font-medium text-forest-900">{s.t}</div><div className="text-sm text-ink/60">{s.d}{i === 0 ? seal : ''}</div></div>
                </li>
              ))}
            </ol>
            {step >= SIM_STEPS.length && values && (
              <div className="rise mt-6 flex items-center gap-4 rounded-2xl bg-forest-50 p-4">
                <GradeBadge grade={gradeLot(values)} size="lg" />
                <div>
                  <div className="font-serif text-xl font-semibold text-forest-900">Grade {gradeLot(values)} — {GRADE_INFO[gradeLot(values)].name}</div>
                  <div className="text-sm text-ink/60">{busy ? 'Sealing result onto the ledger…' : 'Sealed. Loading certificate…'}</div>
                </div>
              </div>
            )}
            <ErrorNote error={error} />
          </div>
        )}
        {mode === 'manual' && (
          <form onSubmit={submitManual} className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {FIELDS.map((f) => (
                <Field key={f.key} label={`${f.label} (${f.unit})`}>
                  <input className="input" type="number" step="0.1" required value={manual[f.key]} onChange={(e) => setManual({ ...manual, [f.key]: e.target.value })} />
                </Field>
              ))}
              <Field label="Residue screen">
                <select className="input" value={residue ? 'pass' : 'fail'} onChange={(e) => setResidue(e.target.value === 'pass')}><option value="pass">Pass</option><option value="fail">Fail</option></select>
              </Field>
            </div>
            <div className="flex items-center gap-3 rounded-xl bg-forest-50 px-4 py-3 text-sm">
              <GradeBadge grade={gradeLot(preview)} /> Preview: <b>Grade {gradeLot(preview)}</b> — {GRADE_INFO[gradeLot(preview)].name}
            </div>
            <p className="text-xs text-ink/55">Self-entered values are marked “Demo result” on the passport. Only Crop Chain’s QA lab can issue lab-verified results.</p>
            <ErrorNote error={error} />
            <div className="flex gap-2"><button className="btn-primary" disabled={busy}>{busy ? 'Sealing…' : 'Save & grade'}</button><button type="button" className="btn-ghost" onClick={() => setMode('choose')}>Back</button></div>
          </form>
        )}
      </div>
    </section>
  )
}

function Certificate({ lot, lab }: { lot: Lot; lab: LabResult }) {
  const g = lot.grade!
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-forest-900/10 px-5 py-4">
        <div className="flex items-center gap-4">
          <GradeBadge grade={g} size="lg" />
          <div>
            <div className="eyebrow">Grade certificate</div>
            <div className="font-serif text-xl font-semibold text-forest-900">Grade {g} — {GRADE_INFO[g].name}</div>
            <div className="text-sm text-ink/60">{GRADE_INFO[g].use}</div>
          </div>
        </div>
        <div className="text-right"><LabVerified simulated={lab.is_simulated} /><div className="mt-1 text-xs text-ink/50">{lab.lab_name}<br />{date(lab.tested_at)}</div></div>
      </div>
      <div className="p-2"><LabTable values={lab} /></div>
      {g === 'C' && <div className="m-5 mt-0"><Notice tone="gold">Grade C is below export spec — this lot can’t be listed for export. Sell it domestically (mandi/FCI), or re-clean and re-test.</Notice></div>}
    </section>
  )
}

function ListLot({ lot, onDone }: { lot: Lot; onDone: () => void }) {
  const [price, setPrice] = useState(String(lot.ask_price_per_t ?? (lot.grade === 'A' ? 26500 : 25600)))
  const { busy, error, run } = useAction()
  if (lot.grade === 'C') return null
  const total = Number(price) * Number(lot.quantity_t)
  const fee = Math.round(total * 0.01)
  return (
    <section className="card p-5">
      <div className="eyebrow">Step 3 · ਕਦਮ 3</div>
      <h2 className="text-xl font-semibold text-forest-900">{lot.status === 'listed' ? 'Listed to exporters' : 'Set your price · ਆਪਣੀ ਕੀਮਤ'}</h2>
      <p className="mt-1 text-sm text-ink/65">Your grade sets your price. Ex-Punjab wheat is trading around ₹25,000–27,000/t; grade A earns the top of the range.</p>
      <form onSubmit={(e) => { e.preventDefault(); run(async () => { await rpc('list_lot', { p_lot_id: lot.id, p_price: Number(price) }); onDone() }) }} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <Field label="Ask price (₹ per tonne)"><input className="input text-lg font-semibold" type="number" step="100" min="10000" max="60000" value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
        <button className="btn-primary !py-3" disabled={busy}>{busy ? 'Saving…' : lot.status === 'listed' ? 'Update price' : 'List to exporters · ਵੇਚੋ'}</button>
        {lot.status === 'listed' && <button type="button" className="btn-ghost !py-3" disabled={busy} onClick={() => run(async () => { await rpc('unlist_lot', { p_lot_id: lot.id }); onDone() })}>Withdraw</button>}
      </form>
      <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-cream px-4 py-3 text-sm">
        <div><div className="text-xs text-ink/50">Lot value</div><div className="font-semibold">{inr(total)}</div></div>
        <div><div className="text-xs text-ink/50">Platform fee (1%)</div><div className="font-semibold">−{inr(fee)}</div></div>
        <div><div className="text-xs text-ink/50">Certificate</div><div className="font-semibold">−₹9,000</div></div>
      </div>
      <p className="mt-2 text-xs text-ink/55">Estimated payout {inr(total - fee - 9000)} · ≈ {num(((total - fee - 9000) / Number(lot.quantity_t)), 0)} ₹/t net</p>
      <div className="mt-3"><ErrorNote error={error} /></div>
    </section>
  )
}

export function FarmerSales() {
  const { profile } = useAuth()
  const { data, loading, error } = useAsync(async () => {
    const orders = await myStage1Orders(profile!.id)
    const ids = orders.map((o) => o.lot_id!).filter(Boolean)
    const [{ data: lots }, { data: buyers }] = await Promise.all([
      supabase.from('lots').select('id, code, grade, variety').in('id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']),
      supabase.from('profiles').select('id, org_name').in('id', orders.map((o) => o.buyer_id!).filter(Boolean)),
    ])
    return { orders, lots: new Map((lots ?? []).map((l) => [l.id, l])), buyers: new Map((buyers ?? []).map((b) => [b.id, b.org_name])) }
  }, [profile?.id])
  if (loading) return <Spinner />
  const orders = data?.orders ?? []
  const gross = orders.reduce((s, o) => s + Number(o.total), 0)
  const net = orders.reduce((s, o) => s + payout(o), 0)
  return (
    <div>
      <PageHeader eyebrow="Sales · ਵਿਕਰੀ" title="Sales & payouts" subtitle="Stage 1 sales to exporters. Payments are simulated and settle on transfer of ownership." />
      <ErrorNote error={error} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Lots sold" value={orders.length} />
        <Stat label="Gross sales" value={inr(gross, { compact: true })} />
        <Stat label="Fees" value={inr(gross - net, { compact: true })} hint="1% platform + ₹9,000/lot certificate" />
        <Stat label="Net payout" value={inr(net, { compact: true })} />
      </div>
      {orders.length === 0 ? <Empty title="No sales yet">List a graded lot and exporters can buy it instantly.</Empty> : (
        <div className="card overflow-x-auto">
          <table className="table-x">
            <thead><tr><th>Date</th><th>Lot</th><th>Buyer</th><th className="text-right">Price/t</th><th className="text-right">Gross</th><th className="text-right">Fees</th><th className="text-right">Net payout</th><th>Status</th></tr></thead>
            <tbody>
              {orders.map((o) => {
                const lot = data!.lots.get(o.lot_id!)
                return (
                  <tr key={o.id}>
                    <td className="whitespace-nowrap">{date(o.created_at)}</td>
                    <td><span className="inline-flex items-center gap-2"><GradeBadge grade={lot?.grade} size="sm" /><span className="font-mono">{lot?.code}</span></span></td>
                    <td>{data!.buyers.get(o.buyer_id!) ?? '—'}</td>
                    <td className="text-right tabular-nums">{inr(o.price_per_t)}</td>
                    <td className="text-right tabular-nums">{inr(o.total)}</td>
                    <td className="text-right tabular-nums text-ink/60">−{inr(Number(o.platform_fee) + Number(o.cert_fee))}</td>
                    <td className="text-right font-semibold tabular-nums">{inr(payout(o))}</td>
                    <td><StatusPill kind="escrow" status={o.escrow_status} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
