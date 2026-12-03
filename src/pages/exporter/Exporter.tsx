import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase, rpc } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { useAction, useAsync } from '../../lib/useAsync'
import type { Consignment, LabResult, Lot, Order } from '../../lib/types'
import { PORTS, date, inr } from '../../lib/format'
import { BackLink, Empty, ErrorNote, Field, GradeBadge, LabVerified, Notice, PageHeader, Spinner, Stat, StatusPill } from '../../components/ui'
import { ConsignmentDetail } from '../../components/Consignment'

const labOf = (l: Lot) => (Array.isArray(l.lab_results) ? l.lab_results[0] : l.lab_results) as LabResult | null

export function ExporterBrowse() {
  const { data, loading, error, reload } = useAsync(async () => {
    const { data, error } = await supabase.from('lots').select('*, lab_results(*)').eq('status', 'listed').order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as Lot[]
  })
  const [grade, setGrade] = useState('all')
  const [district, setDistrict] = useState('all')
  const [minProtein, setMinProtein] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const lots = (data ?? []).filter((l) => {
    const lab = labOf(l)
    return (grade === 'all' || l.grade === grade) && (district === 'all' || l.district === district)
      && (!minProtein || (lab && lab.protein >= Number(minProtein))) && (!maxPrice || Number(l.ask_price_per_t) <= Number(maxPrice))
  })
  const districts = Array.from(new Set((data ?? []).map((l) => l.district).filter(Boolean))) as string[]

  return (
    <div>
      <PageHeader eyebrow="Stage 1 · Zero-doubt compliance" title="Graded lots for sale" subtitle="Every lot is sampled, lab-tested and sealed on the ledger. Buy on the grade — you don’t need to see the heap." />
      <div className="card mb-5 grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
        <Field label="Grade"><select className="input" value={grade} onChange={(e) => setGrade(e.target.value)}><option value="all">All export grades</option><option value="A">A — Premium</option><option value="B">B — Standard</option></select></Field>
        <Field label="District"><select className="input" value={district} onChange={(e) => setDistrict(e.target.value)}><option value="all">All Punjab</option>{districts.map((d) => <option key={d}>{d}</option>)}</select></Field>
        <Field label="Min protein %"><input className="input" type="number" step="0.1" placeholder="e.g. 12" value={minProtein} onChange={(e) => setMinProtein(e.target.value)} /></Field>
        <Field label="Max ₹/t"><input className="input" type="number" step="100" placeholder="e.g. 26500" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} /></Field>
      </div>
      <ErrorNote error={error} />
      {loading ? <Spinner /> : lots.length === 0 ? <Empty title="No lots match">Try widening the filters.</Empty> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {lots.map((l) => <LotOffer key={l.id} lot={l} onBought={reload} />)}
        </div>
      )}
    </div>
  )
}

function LotOffer({ lot, onBought }: { lot: Lot; onBought: () => void }) {
  const lab = labOf(lot)
  const { busy, error, run } = useAction()
  const [confirm, setConfirm] = useState(false)
  const nav = useNavigate()
  const total = Number(lot.ask_price_per_t) * Number(lot.quantity_t)
  return (
    <div className="card flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-mono text-sm text-forest-900">{lot.code}</div>
          <div className="text-sm font-medium">{lot.fpo_name}</div>
          <div className="text-xs text-ink/55">{lot.village}, {lot.district} · {lot.variety} · {date(lot.harvest_date)}</div>
        </div>
        <GradeBadge grade={lot.grade} size="lg" />
      </div>
      {lab && (
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-cream p-3 text-center text-xs">
          <div><div className="text-ink/50">Protein</div><div className="text-base font-semibold">{lab.protein}%</div></div>
          <div><div className="text-ink/50">Moisture</div><div className="text-base font-semibold">{lab.moisture}%</div></div>
          <div><div className="text-ink/50">Test wt</div><div className="text-base font-semibold">{lab.test_weight}</div></div>
        </div>
      )}
      <div className="mt-3 flex items-center justify-between text-xs">
        {lab && <LabVerified simulated={lab.is_simulated} />}
        <Link to={`/verify/${lot.code}`} className="font-medium text-forest-700 underline">Passport</Link>
      </div>
      <div className="mt-4 flex items-end justify-between border-t border-forest-900/5 pt-4">
        <div>
          <div className="font-serif text-2xl font-semibold text-forest-900">{inr(lot.ask_price_per_t)}<span className="text-sm font-normal text-ink/50">/t</span></div>
          <div className="text-xs text-ink/55">{lot.quantity_t} t · {inr(total, { compact: true })}</div>
        </div>
        {!confirm ? <button className="btn-primary" onClick={() => setConfirm(true)}>Buy now</button> : (
          <div className="flex gap-1.5">
            <button className="btn-ghost !px-3" onClick={() => setConfirm(false)}>Cancel</button>
            <button className="btn-gold" disabled={busy} onClick={() => run(async () => { await rpc('buy_lot', { p_lot_id: lot.id }); onBought(); nav('/exporter/lots?bought=' + lot.code) })}>{busy ? '…' : `Confirm ${inr(total, { compact: true })}`}</button>
          </div>
        )}
      </div>
      {confirm && <p className="mt-2 text-[11px] text-ink/50">Includes 1% platform fee (demo) · ownership and the ledger record transfer instantly.</p>}
      <div className="mt-2"><ErrorNote error={error} /></div>
    </div>
  )
}

async function ownedLots(uid: string) {
  const { data, error } = await supabase.from('lots').select('*, lab_results(*)').eq('owner_id', uid).order('code')
  if (error) throw error
  return (data ?? []) as Lot[]
}

export function ExporterLots() {
  const { profile } = useAuth()
  const [sp] = useSearchParams()
  const { data, loading, error } = useAsync(() => ownedLots(profile!.id), [profile?.id])
  const lots = data ?? []
  const free = lots.filter((l) => l.status === 'sold')
  return (
    <div>
      <PageHeader eyebrow="Inventory" title="My lots" subtitle="Lots you own. Bundle free lots into a consignment to sell abroad."
        actions={<Link to="/exporter/consignments/new" className="btn-gold">Build consignment ({free.length} free)</Link>} />
      {sp.get('bought') && <div className="mb-4"><Notice tone="ok">Bought <b className="font-mono">{sp.get('bought')}</b> — ownership transferred and sealed on the ledger. Now bundle it into a consignment.</Notice></div>}
      <ErrorNote error={error} />
      {loading ? <Spinner /> : lots.length === 0 ? <Empty title="No lots yet"><Link className="underline" to="/exporter">Browse graded lots →</Link></Empty> : (
        <div className="card overflow-x-auto">
          <table className="table-x">
            <thead><tr><th>Lot</th><th>Origin</th><th>Variety</th><th className="text-right">Protein</th><th className="text-right">Moisture</th><th className="text-right">Qty</th><th>Status</th><th /></tr></thead>
            <tbody>
              {lots.map((l) => {
                const lab = labOf(l)
                return (
                  <tr key={l.id}>
                    <td><span className="inline-flex items-center gap-2"><GradeBadge grade={l.grade} size="sm" /><span className="font-mono">{l.code}</span></span></td>
                    <td>{l.fpo_name}<div className="text-xs text-ink/50">{l.district}</div></td>
                    <td>{l.variety}</td>
                    <td className="text-right tabular-nums">{lab?.protein ?? '—'}%</td>
                    <td className="text-right tabular-nums">{lab?.moisture ?? '—'}%</td>
                    <td className="text-right tabular-nums">{l.quantity_t} t</td>
                    <td><StatusPill status={l.status} />{l.flagged && <span className="ml-1 text-xs text-red-600">held</span>}</td>
                    <td><Link className="text-xs font-medium text-forest-700 underline" to={`/verify/${l.code}`}>Passport</Link></td>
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

export function NewConsignment() {
  const { profile } = useAuth()
  const nav = useNavigate()
  const { data, loading } = useAsync(() => ownedLots(profile!.id), [profile?.id])
  const free = useMemo(() => (data ?? []).filter((l) => l.status === 'sold' && !l.flagged && l.grade !== 'C'), [data])
  const [sel, setSel] = useState<string[]>([])
  const [port, setPort] = useState('Jebel Ali')
  const [price, setPrice] = useState('31200')
  const { busy, error, run } = useAction()
  const chosen = free.filter((l) => sel.includes(l.id))
  const qty = chosen.reduce((s, l) => s + Number(l.quantity_t), 0)
  const grade = chosen.some((l) => l.grade === 'B') ? 'B' : chosen.length ? 'A' : null
  const cost = 0
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const c = await run(() => rpc<Consignment>('create_consignment', { p_lot_ids: sel, p_port: port, p_country: PORTS.find((p) => p.port === port)?.country ?? null, p_price: Number(price), p_list: true }))
    if (c) nav(`/exporter/consignment/${c.code}`)
  }
  if (loading) return <Spinner />
  return (
    <div>
      <BackLink to="/exporter/consignments">Consignments</BackLink>
      <PageHeader eyebrow="Stage 2" title="Build a consignment" subtitle="Bundle lots you own into a shipment and list it to foreign buyers. The consignment grade is the lowest grade inside it." />
      {free.length === 0 ? <Empty title="No free lots">Buy graded lots first. <Link to="/exporter" className="underline">Browse →</Link></Empty> : (
        <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="card divide-y divide-forest-900/5">
            {free.map((l) => {
              const lab = labOf(l)
              const on = sel.includes(l.id)
              return (
                <label key={l.id} className={`flex cursor-pointer items-center gap-4 px-5 py-3.5 ${on ? 'bg-forest-50' : 'hover:bg-cream'}`}>
                  <input type="checkbox" className="h-5 w-5 accent-forest-700" checked={on} onChange={() => setSel(on ? sel.filter((x) => x !== l.id) : [...sel, l.id])} />
                  <GradeBadge grade={l.grade} size="sm" />
                  <div className="flex-1">
                    <div className="font-mono text-sm">{l.code}</div>
                    <div className="text-xs text-ink/55">{l.fpo_name} · {l.district} · {l.variety}</div>
                  </div>
                  <div className="text-right text-xs text-ink/60">{lab ? `${lab.protein}% protein` : ''}<div>{l.quantity_t} t</div></div>
                </label>
              )
            })}
          </div>
          <aside className="card h-fit space-y-4 p-5">
            <div className="flex items-center gap-3"><GradeBadge grade={grade as 'A' | 'B' | null} size="lg" /><div><div className="text-sm text-ink/60">{chosen.length} lots selected</div><div className="font-serif text-2xl font-semibold">{qty} t</div></div></div>
            <Field label="Destination port">
              <select className="input" value={port} onChange={(e) => setPort(e.target.value)}>{PORTS.map((p) => <option key={p.port} value={p.port}>{p.port} ({p.country})</option>)}</select>
            </Field>
            <Field label="Ask price (₹/t, CIF-equivalent demo)"><input className="input" type="number" step="100" value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
            <div className="rounded-xl bg-cream px-3 py-2 text-sm">Consignment value <b>{inr(qty * Number(price) + cost, { compact: true })}</b></div>
            {chosen.length > 5 && <p className="text-xs text-ink/55">Residue screen applies per 5-lot block.</p>}
            <ErrorNote error={error} />
            <button className="btn-primary w-full !py-3" disabled={busy || chosen.length === 0}>{busy ? 'Sealing…' : 'Create & list to buyers'}</button>
          </aside>
        </form>
      )}
    </div>
  )
}

export function ExporterConsignments() {
  const { profile } = useAuth()
  const { data, loading, error } = useAsync(async () => {
    const { data, error } = await supabase.from('consignments').select('*, consignment_lots(lot_id)').eq('exporter_id', profile!.id).order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as Consignment[]
  }, [profile?.id])
  return (
    <div>
      <PageHeader eyebrow="Stage 2" title="My consignments" actions={<Link to="/exporter/consignments/new" className="btn-gold">+ Build consignment</Link>} />
      <ErrorNote error={error} />
      {loading ? <Spinner /> : (data ?? []).length === 0 ? <Empty title="No consignments yet" /> : <ConsignmentTable rows={data!} base="/exporter/consignment" />}
    </div>
  )
}

export function ConsignmentTable({ rows, base }: { rows: Consignment[]; base: string }) {
  return (
    <div className="card overflow-x-auto">
      <table className="table-x">
        <thead><tr><th>Consignment</th><th>Destination</th><th className="text-right">Lots</th><th className="text-right">Ask ₹/t</th><th>Created</th><th>Status</th></tr></thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id} className="cursor-pointer hover:bg-cream">
              <td><Link to={`${base}/${c.code}`} className="inline-flex items-center gap-2"><GradeBadge grade={c.grade} size="sm" /><span className="font-mono font-medium text-forest-800 underline">{c.code}</span></Link></td>
              <td>{c.destination_port}<div className="text-xs text-ink/50">{c.destination_country}</div></td>
              <td className="text-right">{c.consignment_lots?.length ?? '—'}</td>
              <td className="text-right tabular-nums">{inr(c.ask_price_per_t)}</td>
              <td>{date(c.created_at)}</td>
              <td><StatusPill kind="consignment" status={c.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ExporterConsignment() {
  const { code = '' } = useParams()
  return <div><BackLink to="/exporter/consignments">My consignments</BackLink><ConsignmentDetail code={code} /></div>
}

export function ExporterOrders() {
  const { profile } = useAuth()
  const { data, loading, error } = useAsync(async () => {
    const { data, error } = await supabase.from('orders').select('*, lots(code, grade), consignments(code, grade, status)').or(`buyer_id.eq.${profile!.id},seller_id.eq.${profile!.id}`).order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as (Order & { lots: { code: string; grade: 'A' | 'B' | 'C' } | null; consignments: { code: string; grade: 'A' | 'B'; status: string } | null })[]
  }, [profile?.id])
  const rows = data ?? []
  const bought = rows.filter((o) => o.stage === 1)
  const sold = rows.filter((o) => o.stage === 2)
  return (
    <div>
      <PageHeader eyebrow="Ledger-backed trades" title="Orders" />
      <ErrorNote error={error} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Lots bought" value={bought.length} hint={inr(bought.reduce((s, o) => s + Number(o.total), 0), { compact: true })} />
        <Stat label="Consignments sold" value={sold.length} hint={inr(sold.reduce((s, o) => s + Number(o.total), 0), { compact: true })} />
        <Stat label="In escrow" value={inr(sold.filter((o) => o.escrow_status === 'held' || o.escrow_status === 'disputed').reduce((s, o) => s + Number(o.total), 0), { compact: true })} />
        <Stat label="Released" value={inr(sold.filter((o) => o.escrow_status === 'released').reduce((s, o) => s + Number(o.total), 0), { compact: true })} />
      </div>
      {loading ? <Spinner /> : rows.length === 0 ? <Empty title="No orders yet" /> : (
        <div className="card overflow-x-auto">
          <table className="table-x">
            <thead><tr><th>Date</th><th>Type</th><th>Item</th><th className="text-right">Qty</th><th className="text-right">₹/t</th><th className="text-right">Total</th><th className="text-right">Fee</th><th>Payment</th></tr></thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id}>
                  <td className="whitespace-nowrap">{date(o.created_at)}</td>
                  <td>{o.stage === 1 ? 'Bought lot (stage 1)' : 'Sold consignment (stage 2)'}</td>
                  <td>{o.stage === 1
                    ? <Link className="font-mono underline" to={`/verify/${o.lots?.code}`}>{o.lots?.code}</Link>
                    : <Link className="font-mono underline" to={`/exporter/consignment/${o.consignments?.code}`}>{o.consignments?.code}</Link>}</td>
                  <td className="text-right">{o.qty_t} t</td>
                  <td className="text-right tabular-nums">{inr(o.price_per_t)}</td>
                  <td className="text-right font-semibold tabular-nums">{inr(o.total)}</td>
                  <td className="text-right tabular-nums text-ink/60">{inr(o.platform_fee)}</td>
                  <td><StatusPill kind="escrow" status={o.escrow_status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
