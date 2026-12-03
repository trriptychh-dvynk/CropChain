import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase, rpc } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { useAction, useAsync } from '../../lib/useAsync'
import type { Consignment, LabResult, Lot } from '../../lib/types'
import { PORTS, date, inr } from '../../lib/format'
import { BackLink, Empty, ErrorNote, Field, GradeBadge, Notice, PageHeader, Spinner, StatusPill } from '../../components/ui'

const labOf = (l: Lot) => (Array.isArray(l.lab_results) ? l.lab_results[0] : l.lab_results) as LabResult | null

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
      <PageHeader eyebrow="Inventory" title="Lots you own" subtitle="Lots you own. Bundle free lots into a consignment to sell abroad."
        actions={<Link to="/exporter/consignments/new" className="btn-gold">Build consignment ({free.length} free)</Link>} />
      {sp.get('bought') && <div className="mb-4"><Notice tone="ok">Bought <b className="font-mono">{sp.get('bought')}</b> — ownership transferred and sealed on the ledger. Now bundle it into a consignment.</Notice></div>}
      <ErrorNote error={error} />
      {loading ? <Spinner /> : lots.length === 0 ? <Empty title="No lots yet"><Link className="underline" to="/">Browse the marketplace →</Link></Empty> : (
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
    if (c) nav(`/consignment/${c.code}`)
  }
  if (loading) return <Spinner />
  return (
    <div>
      <BackLink to="/exporter/consignments">Consignments</BackLink>
      <PageHeader eyebrow="Stage 2" title="Build a consignment" subtitle="Bundle lots you own into a shipment and list it to foreign buyers. The consignment grade is the lowest grade inside it." />
      {free.length === 0 ? <Empty title="No free lots">Buy graded lots first. <Link to="/" className="underline">Browse →</Link></Empty> : (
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
            <div className="flex items-center gap-3"><GradeBadge grade={grade as 'A' | 'B' | null} size="lg" /><div><div className="text-sm text-ink/60">{chosen.length} lots selected</div><div className="text-2xl font-semibold">{qty} t</div></div></div>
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
      <PageHeader eyebrow="Sell abroad" title="Export listings" actions={<Link to="/exporter/consignments/new" className="btn-gold">+ Build consignment</Link>} />
      <ErrorNote error={error} />
      {loading ? <Spinner /> : (data ?? []).length === 0 ? <Empty title="No consignments yet" /> : <ConsignmentTable rows={data!} base="/consignment" />}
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

