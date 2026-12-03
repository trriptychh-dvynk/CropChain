import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { useAsync } from '../../lib/useAsync'
import type { Consignment, Lot, Order } from '../../lib/types'
import { date, inr, usd } from '../../lib/format'
import { BackLink, Empty, ErrorNote, Field, GradeBadge, PageHeader, Spinner, StatusPill } from '../../components/ui'
import { ConsignmentDetail } from '../../components/Consignment'

type Row = Consignment & { consignment_lots: { lot_id: string; lots: Lot | null }[] }

export function BuyerBrowse() {
  const { profile } = useAuth()
  const { data, loading, error } = useAsync(async () => {
    const { data, error } = await supabase.from('consignments')
      .select('*, consignment_lots(lot_id, lots(id, code, district, fpo_name, quantity_t, grade, lab_results(protein, moisture)))')
      .eq('status', 'listed').order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as unknown as Row[]
  })
  const [grade, setGrade] = useState('all')
  const [port, setPort] = useState('all')
  const rows = (data ?? []).filter((c) => (grade === 'all' || c.grade === grade) && (port === 'all' || c.destination_port === port))
  const ports = Array.from(new Set((data ?? []).map((c) => c.destination_port)))
  return (
    <div>
      <PageHeader eyebrow="Scan. See. Trust." title="Wheat consignments from Punjab" subtitle={`Lab-graded, ledger-sealed containers from verified Indian exporters. ${profile?.port ? `Your port: ${profile.port}.` : ''}`} />
      <div className="card mb-5 grid grid-cols-2 gap-3 p-4 sm:max-w-lg">
        <Field label="Grade"><select className="input" value={grade} onChange={(e) => setGrade(e.target.value)}><option value="all">A and B</option><option value="A">A — Premium</option><option value="B">B — Standard</option></select></Field>
        <Field label="Port"><select className="input" value={port} onChange={(e) => setPort(e.target.value)}><option value="all">All ports</option>{ports.map((p) => <option key={p}>{p}</option>)}</select></Field>
      </div>
      <ErrorNote error={error} />
      {loading ? <Spinner /> : rows.length === 0 ? <Empty title="No consignments listed right now">Exporters list new containers after each purchase round.</Empty> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((c) => {
            const lots = c.consignment_lots.map((x) => x.lots).filter(Boolean) as Lot[]
            const qty = lots.reduce((s, l) => s + Number(l.quantity_t), 0)
            const prot = lots.map((l) => (Array.isArray(l.lab_results) ? l.lab_results[0] : l.lab_results)?.protein).filter((x): x is number => x != null)
            const districts = Array.from(new Set(lots.map((l) => l.district)))
            return (
              <Link key={c.id} to={`/buyer/consignment/${c.code}`} className="card flex flex-col p-5 transition hover:border-forest-500 hover:shadow-md">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-mono text-sm text-forest-900">{c.code}</div>
                    <div className="text-sm text-ink/60">{lots.length} lots · {qty} t</div>
                  </div>
                  <GradeBadge grade={c.grade} size="lg" />
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div><div className="text-xs text-ink/50">Origin</div><div className="font-medium">{districts.join(', ')}, Punjab</div></div>
                  <div><div className="text-xs text-ink/50">Destination</div><div className="font-medium">{c.destination_port}</div></div>
                  <div><div className="text-xs text-ink/50">Protein</div><div className="font-medium">{prot.length ? `${Math.min(...prot)}–${Math.max(...prot)}%` : '—'}</div></div>
                  <div><div className="text-xs text-ink/50">Listed</div><div className="font-medium">{date(c.created_at)}</div></div>
                </div>
                <div className="mt-4 flex items-end justify-between border-t border-forest-900/5 pt-4">
                  <div>
                    <div className="font-serif text-2xl font-semibold text-forest-900">{inr(c.ask_price_per_t)}<span className="text-sm font-normal text-ink/50">/t</span></div>
                    <div className="text-xs text-ink/55">≈ {usd(Number(c.ask_price_per_t))}/t · total {inr(qty * Number(c.ask_price_per_t), { compact: true })}</div>
                  </div>
                  <span className="text-sm font-semibold text-forest-700">View passports →</span>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function BuyerConsignment() {
  const { code = '' } = useParams()
  return <div><BackLink to="/buyer">Consignments</BackLink><ConsignmentDetail code={code} /></div>
}

export function BuyerOrders() {
  const { profile } = useAuth()
  const { data, loading, error } = useAsync(async () => {
    const { data, error } = await supabase.from('orders').select('*, consignments(code, grade, status, destination_port)').eq('buyer_id', profile!.id).eq('stage', 2).order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as (Order & { consignments: { code: string; grade: 'A' | 'B'; status: string; destination_port: string } | null })[]
  }, [profile?.id])
  return (
    <div>
      <PageHeader eyebrow="Escrow" title="My orders" subtitle="Funds stay in Crop Chain escrow (simulated) until you verify the goods on arrival." />
      <ErrorNote error={error} />
      {loading ? <Spinner /> : (data ?? []).length === 0 ? <Empty title="No orders yet"><Link to="/buyer" className="underline">Browse consignments →</Link></Empty> : (
        <div className="grid gap-3">
          {data!.map((o) => (
            <Link key={o.id} to={`/buyer/consignment/${o.consignments?.code}`} className="card flex flex-wrap items-center justify-between gap-4 p-5 hover:border-forest-500">
              <div className="flex items-center gap-4">
                <GradeBadge grade={o.consignments?.grade} size="lg" />
                <div>
                  <div className="font-mono text-forest-900">{o.consignments?.code}</div>
                  <div className="text-sm text-ink/60">{o.qty_t} t → {o.consignments?.destination_port} · ordered {date(o.created_at)}</div>
                </div>
              </div>
              <div className="text-right">
                <div className="font-serif text-xl font-semibold">{inr(o.total, { compact: true })}</div>
                <div className="mt-1 flex justify-end gap-2"><StatusPill kind="consignment" status={o.consignments?.status ?? ''} /><StatusPill kind="escrow" status={o.escrow_status} /></div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
