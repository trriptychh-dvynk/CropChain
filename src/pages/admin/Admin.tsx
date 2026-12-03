import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase, rpc } from '../../lib/supabase'
import { useAction, useAsync } from '../../lib/useAsync'
import type { Consignment, LedgerRow, Lot, Order } from '../../lib/types'
import { FIELDS, GRADE_INFO, gradeLot, type LabValues } from '../../lib/grading'
import { verifyChain } from '../../lib/ledger'
import { EVENT_LABEL, date, dateTime, inr } from '../../lib/format'
import { BackLink, Empty, ErrorNote, Field, GradeBadge, Hash, Notice, PageHeader, Spinner, Stat, StatusPill } from '../../components/ui'
import { ConsignmentDetail } from '../../components/Consignment'
import { ConsignmentTable } from '../exporter/Exporter'

export function AdminOverview() {
  const { data, loading, error } = useAsync(async () => {
    const [lots, cons, orders, ledger] = await Promise.all([
      supabase.from('lots').select('id, status, grade, district, quantity_t, flagged'),
      supabase.from('consignments').select('id, status'),
      supabase.from('orders').select('stage, total, platform_fee, cert_fee, escrow_status'),
      supabase.from('ledger').select('seq', { count: 'exact', head: true }),
    ])
    return { lots: (lots.data ?? []) as Lot[], cons: (cons.data ?? []) as Consignment[], orders: (orders.data ?? []) as Order[], ledgerCount: ledger.count ?? 0 }
  })
  if (loading) return <Spinner />
  if (error || !data) return <ErrorNote error={error} />
  const { lots, cons, orders } = data
  const graded = lots.filter((l) => l.grade)
  const by = (g: string) => graded.filter((l) => l.grade === g).length
  const gmv = orders.reduce((s, o) => s + Number(o.total), 0)
  const rev = orders.reduce((s, o) => s + Number(o.platform_fee) + Number(o.cert_fee ?? 0), 0)
  const escrow = orders.filter((o) => o.escrow_status === 'held' || o.escrow_status === 'disputed').reduce((s, o) => s + Number(o.total), 0)
  const districts = Object.entries(lots.reduce<Record<string, number>>((m, l) => { m[l.district ?? '—'] = (m[l.district ?? '—'] ?? 0) + 1; return m }, {})).sort((a, b) => b[1] - a[1])
  const max = Math.max(...districts.map((d) => d[1]), 1)
  return (
    <div>
      <PageHeader eyebrow="Crop Chain Ops & QA" title="Overview" />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Lots on platform" value={lots.length} hint={`${lots.reduce((s, l) => s + Number(l.quantity_t), 0)} t`} />
        <Stat label="Trade value (GMV)" value={inr(gmv, { compact: true })} hint={`${orders.length} orders`} />
        <Stat label="Crop Chain revenue" value={inr(rev, { compact: true })} hint="platform fees + certificates" />
        <Stat label="Held in escrow" value={inr(escrow, { compact: true })} hint={`${data.ledgerCount} ledger events`} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-5">
          <h2 className="mb-4 font-semibold text-forest-900">Grade mix</h2>
          <div className="flex h-4 overflow-hidden rounded-full">
            <div className="bg-forest-600" style={{ width: `${(by('A') / (graded.length || 1)) * 100}%` }} />
            <div className="bg-wheat-400" style={{ width: `${(by('B') / (graded.length || 1)) * 100}%` }} />
            <div className="bg-stone-300" style={{ width: `${(by('C') / (graded.length || 1)) * 100}%` }} />
          </div>
          <div className="mt-3 space-y-1.5 text-sm">
            {(['A', 'B', 'C'] as const).map((g) => <div key={g} className="flex items-center justify-between"><span className="flex items-center gap-2"><GradeBadge grade={g} size="sm" />{GRADE_INFO[g].name}</span><b>{by(g)}</b></div>)}
          </div>
        </div>
        <div className="card p-5">
          <h2 className="mb-4 font-semibold text-forest-900">Lots by district</h2>
          <div className="space-y-2">
            {districts.map(([d, n]) => (
              <div key={d} className="grid grid-cols-[80px_1fr_24px] items-center gap-2 text-sm">
                <span className="truncate">{d}</span>
                <span className="h-2.5 rounded-full bg-forest-500" style={{ width: `${(n / max) * 100}%` }} />
                <span className="text-right tabular-nums">{n}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="card p-5">
          <h2 className="mb-4 font-semibold text-forest-900">Needs attention</h2>
          <ul className="space-y-2 text-sm">
            <li className="flex justify-between"><Link className="underline" to="/admin/lab">Samples at lab</Link><b>{lots.filter((l) => l.status === 'testing').length}</b></li>
            <li className="flex justify-between"><Link className="underline" to="/admin/consignments">Ready to ship (escrow held)</Link><b>{cons.filter((c) => c.status === 'escrow_held').length}</b></li>
            <li className="flex justify-between"><Link className="underline" to="/admin/consignments">On the water</Link><b>{cons.filter((c) => c.status === 'shipped').length}</b></li>
            <li className="flex justify-between"><Link className="underline" to="/admin/consignments">Open disputes</Link><b className="text-red-700">{cons.filter((c) => c.status === 'disputed').length}</b></li>
            <li className="flex justify-between"><span>Flagged lots</span><b>{lots.filter((l) => l.flagged).length}</b></li>
          </ul>
        </div>
      </div>
    </div>
  )
}

export function LabQueue() {
  const { data, loading, error, reload } = useAsync(async () => {
    const { data, error } = await supabase.from('lots').select('*').in('status', ['testing', 'registered']).order('created_at')
    if (error) throw error
    return (data ?? []) as Lot[]
  })
  return (
    <div>
      <PageHeader eyebrow="QA partner lab · PAU Ludhiana (NABL)" title="Lab queue" subtitle="Enter results from the lab report. Results entered here are lab-verified (not simulated) and sealed onto the ledger." />
      <ErrorNote error={error} />
      {loading ? <Spinner /> : (data ?? []).length === 0 ? <Empty title="Queue is empty">Farmers send lots here with “send to the real lab queue”.</Empty> : (
        <div className="space-y-4">{data!.map((l) => <LabEntry key={l.id} lot={l} onDone={reload} />)}</div>
      )}
    </div>
  )
}

function LabEntry({ lot, onDone }: { lot: Lot; onDone: () => void }) {
  const [v, setV] = useState<Record<string, string>>({ moisture: '', protein: '', test_weight: '', foreign_matter: '', damaged: '' })
  const [residue, setResidue] = useState(true)
  const { busy, error, run } = useAction()
  const filled = FIELDS.every((f) => v[f.key] !== '')
  const vals: LabValues = { moisture: +v.moisture, protein: +v.protein, test_weight: +v.test_weight, foreign_matter: +v.foreign_matter, damaged: +v.damaged, residue_pass: residue }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    run(async () => { await rpc('record_lab_result', { p_lot_id: lot.id, p_moisture: vals.moisture, p_protein: vals.protein, p_test_weight: vals.test_weight, p_foreign_matter: vals.foreign_matter, p_damaged: vals.damaged, p_residue_pass: residue }); onDone() })
  }
  return (
    <form onSubmit={submit} className="card p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div><span className="font-mono font-semibold text-forest-900">{lot.code}</span> <span className="text-sm text-ink/60">· {lot.fpo_name} · {lot.district} · {lot.variety}</span></div>
        <StatusPill status={lot.status} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {FIELDS.map((f) => <Field key={f.key} label={`${f.label} (${f.unit})`}><input className="input" type="number" step="0.1" required value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} /></Field>)}
        <Field label="Residue"><select className="input" value={residue ? 'pass' : 'fail'} onChange={(e) => setResidue(e.target.value === 'pass')}><option value="pass">Pass</option><option value="fail">Fail</option></select></Field>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button className="btn-primary" disabled={busy || !filled}>{busy ? 'Sealing…' : 'Seal result'}</button>
        {filled && <span className="inline-flex items-center gap-2 text-sm"><GradeBadge grade={gradeLot(vals)} size="sm" /> will grade {gradeLot(vals)}</span>}
      </div>
      <div className="mt-2"><ErrorNote error={error} /></div>
    </form>
  )
}

export function AdminLots() {
  const { data, loading, error } = useAsync(async () => {
    const { data, error } = await supabase.from('lots').select('*').order('code')
    if (error) throw error
    return (data ?? []) as Lot[]
  })
  const [q, setQ] = useState('')
  const rows = (data ?? []).filter((l) => !q || `${l.code} ${l.fpo_name} ${l.district} ${l.status}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <div>
      <PageHeader title="All lots" actions={<input className="input !w-64" placeholder="Search code, FPO, district…" value={q} onChange={(e) => setQ(e.target.value)} />} />
      <ErrorNote error={error} />
      {loading ? <Spinner /> : (
        <div className="card overflow-x-auto">
          <table className="table-x">
            <thead><tr><th>Lot</th><th>FPO</th><th>District</th><th>Variety</th><th>Harvest</th><th className="text-right">Ask ₹/t</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map((l) => (
                <tr key={l.id}>
                  <td><Link to={`/verify/${l.code}`} className="inline-flex items-center gap-2"><GradeBadge grade={l.grade} size="sm" /><span className="font-mono underline">{l.code}</span></Link></td>
                  <td>{l.fpo_name}</td><td>{l.district}</td><td>{l.variety}</td><td>{date(l.harvest_date)}</td>
                  <td className="text-right tabular-nums">{inr(l.ask_price_per_t)}</td>
                  <td><StatusPill status={l.status} />{l.flagged && <span className="ml-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">flagged</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export function AdminConsignments() {
  const { data, loading, error } = useAsync(async () => {
    const { data, error } = await supabase.from('consignments').select('*, consignment_lots(lot_id)').order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as Consignment[]
  })
  const rows = data ?? []
  const groups: [string, Consignment[]][] = [
    ['Ready to ship — escrow held', rows.filter((c) => c.status === 'escrow_held')],
    ['On the water', rows.filter((c) => c.status === 'shipped')],
    ['Disputes', rows.filter((c) => c.status === 'disputed')],
    ['Delivered — awaiting buyer release', rows.filter((c) => c.status === 'delivered')],
    ['Everything else', rows.filter((c) => !['escrow_held', 'shipped', 'disputed', 'delivered'].includes(c.status))],
  ]
  return (
    <div>
      <PageHeader eyebrow="Logistics & escrow" title="Shipments" subtitle="Open a consignment to mark it shipped or delivered, or to resolve a dispute." />
      <ErrorNote error={error} />
      {loading ? <Spinner /> : groups.filter(([, r]) => r.length).map(([t, r]) => (
        <div key={t} className="mb-6"><h2 className="mb-2 text-lg font-semibold text-forest-900">{t}</h2><ConsignmentTable rows={r} base="/admin/consignment" /></div>
      ))}
    </div>
  )
}

export function AdminConsignment() {
  const { code = '' } = useParams()
  return <div><BackLink to="/admin/consignments">Shipments</BackLink><ConsignmentDetail code={code} /></div>
}

export function LedgerExplorer() {
  const { data, loading, error } = useAsync(async () => {
    const { data, error } = await supabase.from('ledger').select('*').order('seq', { ascending: false }).limit(1000)
    if (error) throw error
    const rows = (data ?? []) as LedgerRow[]
    const byEntity = new Map<string, LedgerRow[]>()
    rows.forEach((r) => byEntity.set(r.entity_code!, [...(byEntity.get(r.entity_code!) ?? []), r]))
    const status = new Map<string, boolean>()
    await Promise.all([...byEntity].map(async ([k, rs]) => status.set(k, (await verifyChain(rs)).ok)))
    return { rows, status }
  })
  const [q, setQ] = useState('')
  if (loading) return <Spinner label="Loading and re-hashing ledger…" />
  if (error || !data) return <ErrorNote error={error} />
  const rows = data.rows.filter((r) => !q || r.entity_code!.toLowerCase().includes(q.toLowerCase()) || r.event.includes(q.toLowerCase()))
  const broken = [...data.status].filter(([, ok]) => !ok).map(([k]) => k)
  return (
    <div>
      <PageHeader eyebrow="Permissioned ledger" title="Ledger explorer" subtitle="Every state change, newest first. Each entity has its own SHA-256 hash chain, re-verified in this browser."
        actions={<input className="input !w-56" placeholder="Filter by code or event" value={q} onChange={(e) => setQ(e.target.value)} />} />
      <div className="mb-4">{broken.length ? <ErrorNote error={`Broken chains: ${broken.join(', ')}`} /> : <Notice tone="ok">All {data.status.size} chains intact · {data.rows.length} events re-hashed.</Notice>}</div>
      <div className="card overflow-x-auto">
        <table className="table-x">
          <thead><tr><th>#</th><th>Time</th><th>Entity</th><th>Event</th><th>Hash</th><th>Prev</th><th>Chain</th></tr></thead>
          <tbody>
            {rows.slice(0, 300).map((r) => (
              <tr key={r.seq}>
                <td className="tabular-nums text-ink/50">{r.seq}</td>
                <td className="whitespace-nowrap text-xs">{dateTime(r.created_at)}</td>
                <td><Link className="font-mono underline" to={`/verify/${r.entity_code}`}>{r.entity_code}</Link></td>
                <td>{EVENT_LABEL[r.event] ?? r.event}</td>
                <td><Hash value={r.hash} /></td>
                <td><Hash value={r.prev_hash} n={6} /></td>
                <td>{data.status.get(r.entity_code!) ? <span className="text-forest-700">✓</span> : <span className="font-semibold text-red-600">✗</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function DemoTools() {
  const { busy, error, run } = useAction()
  const [msg, setMsg] = useState<string | null>(null)
  const [code, setCode] = useState('CC-W26-0013')
  const [confirmReset, setConfirmReset] = useState(false)
  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Jury demo" title="Demo tools" />
      <div className="space-y-6">
        <section className="card p-6">
          <h2 className="text-xl font-semibold text-forest-900">Tamper demo</h2>
          <p className="mt-1 text-sm text-ink/65">Simulates an insider editing the database directly: it raises a lot’s stored protein by +1.8% <b>without</b> going through the ledger. Open the lot’s verify page — the browser re-checks it against the sealed record and shows <b>Record changed ✗</b>.</p>
          <div className="mt-4 flex flex-wrap items-end gap-2">
            <Field label="Lot code"><input className="input font-mono uppercase" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /></Field>
            <button className="btn-danger" disabled={busy} onClick={() => run(async () => { await rpc('tamper_demo', { p_code: code }); setMsg(`Tampered with ${code}. Open its verify page.`) })}>Tamper with record</button>
            <button className="btn-ghost" disabled={busy} onClick={() => run(async () => { await rpc('untamper_demo', { p_code: code }); setMsg(`Restored ${code} from its sealed ledger record.`) })}>Restore</button>
            <Link to={`/verify/${code}`} className="btn-primary">Open verify page →</Link>
          </div>
        </section>
        <section className="card p-6">
          <h2 className="text-xl font-semibold text-forest-900">Reset demo data</h2>
          <p className="mt-1 text-sm text-ink/65">Wipes every lot, consignment, order and ledger event and re-seeds the original demo story (25 lots, 4 consignments). Accounts are kept. Lots created by jury members are removed.</p>
          {!confirmReset ? <button className="btn-danger mt-4" onClick={() => setConfirmReset(true)}>Reset demo data…</button> : (
            <div className="mt-4 flex gap-2">
              <button className="btn-danger" disabled={busy} onClick={() => run(async () => { const r = await rpc<string>('reset_demo'); setMsg(r); setConfirmReset(false) })}>{busy ? 'Resetting…' : 'Yes, wipe and re-seed'}</button>
              <button className="btn-ghost" onClick={() => setConfirmReset(false)}>Cancel</button>
            </div>
          )}
        </section>
        {msg && <Notice tone="ok">{msg}</Notice>}
        <ErrorNote error={error} />
      </div>
    </div>
  )
}
