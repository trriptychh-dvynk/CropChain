import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, rpc } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { useAction, useAsync } from '../lib/useAsync'
import type { ConsignmentStatus, Order, VerifyConsignment } from '../lib/types'
import { date, dateTime, inr, usd } from '../lib/format'
import { ErrorNote, GradeBadge, LabVerified, Notice, Spinner, StatusPill } from './ui'
import { IntegrityBadge, LedgerTimeline } from './Ledger'
import { LotPassportView } from '../pages/Verify'
import { QR } from './QR'

const FLOW: { s: ConsignmentStatus; label: string }[] = [
  { s: 'listed', label: 'Listed' },
  { s: 'escrow_held', label: 'Paid into escrow' },
  { s: 'shipped', label: 'Shipped' },
  { s: 'delivered', label: 'Delivered' },
  { s: 'released', label: 'Funds released' },
]
const ORDER: Record<string, number> = { draft: -1, listed: 0, sold: 1, escrow_held: 1, shipped: 2, delivered: 3, released: 4, disputed: 3, refunded: 4 }

export function EscrowTimeline({ status, ledger }: { status: ConsignmentStatus; ledger: VerifyConsignment['ledger'] }) {
  const idx = ORDER[status]
  const at = (ev: string) => ledger.find((r) => r.event === ev)?.created_at
  const evFor: Record<string, string> = { listed: 'listed', escrow_held: 'escrow_held', shipped: 'shipped', delivered: 'delivered', released: 'funds_released' }
  return (
    <ol className="grid grid-cols-5 gap-2">
      {FLOW.map((f, i) => {
        const done = i <= idx
        const isDispute = status === 'disputed' && i === 4
        const isRefund = status === 'refunded' && i === 4
        return (
          <li key={f.s} className="flex flex-col gap-1.5">
            <span className={`h-2 rounded-full ${isDispute ? 'bg-red-400' : done ? 'bg-forest-600' : 'bg-forest-100'}`} />
            <span className={`text-[11px] font-semibold sm:text-xs ${isDispute ? 'text-red-700' : done ? 'text-forest-800' : 'text-ink/40'}`}>
              {isDispute ? 'Disputed — held' : isRefund ? 'Refunded' : f.label}
            </span>
            <span className="hidden text-[11px] text-ink/45 sm:block">{at(evFor[f.s]) ? date(at(evFor[f.s])) : ''}</span>
          </li>
        )
      })}
    </ol>
  )
}

async function loadConsignment(code: string) {
  const v = await rpc<VerifyConsignment | null>('verify_consignment', { p_code: code })
  if (!v) throw new Error('Consignment not found')
  const { data: orders } = await supabase.from('orders').select('*').eq('consignment_id', v.consignment.id).eq('stage', 2)
  const { data: cfg } = await supabase.from('app_config').select('*').maybeSingle()
  return { v, order: (orders?.[0] ?? null) as Order | null, cfg: cfg as { platform_fee_pct: number; usd_inr: number } | null }
}

export function ConsignmentDetail({ code }: { code: string }) {
  const { profile } = useAuth()
  const { data, loading, error, reload } = useAsync(() => loadConsignment(code), [code])
  const [open, setOpen] = useState<string | null>(null)
  if (loading && !data) return <Spinner />
  if (error || !data) return <ErrorNote error={error ?? 'Not found'} />
  const { v, order, cfg } = data
  const c = v.consignment
  const qty = v.lots.reduce((s, l) => s + Number(l.lot.quantity_t), 0)
  const total = qty * Number(c.ask_price_per_t ?? 0)
  const rate = Number(cfg?.usd_inr ?? 88)

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-4">
          <GradeBadge grade={c.grade} size="lg" />
          <div>
            <div className="eyebrow">Consignment · {c.exporter}</div>
            <h1 className="font-mono text-2xl font-semibold text-forest-900 sm:text-3xl">{c.code}</h1>
            <div className="text-sm text-ink/60">{v.lots.length} lots · {qty} t → {c.destination_port}{c.destination_country ? `, ${c.destination_country}` : ''} · IEC {c.exporter_iec ?? '—'}</div>
          </div>
        </div>
        <StatusPill kind="consignment" status={c.status} />
      </div>

      {c.status !== 'draft' && <div className="card p-5"><EscrowTimeline status={c.status} ledger={v.ledger} /></div>}
      {c.status === 'disputed' && <Notice tone="gold"><b>Dispute:</b> {c.dispute_reason} — escrow stays held and all lots are flagged until Crop Chain QA resolves it.</Notice>}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-forest-900/10 px-5 py-4">
              <h2 className="text-lg font-semibold text-forest-900">Lots &amp; Crop Passports</h2>
              <span className="text-xs text-ink/50">Tap a lot to open its passport</span>
            </div>
            <div className="divide-y divide-forest-900/5">
              {v.lots.map((l) => (
                <div key={l.lot.code}>
                  <button onClick={() => setOpen(open === l.lot.code ? null : l.lot.code)} className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-forest-50/50">
                    <div className="flex items-center gap-3">
                      <GradeBadge grade={l.lot.grade} size="sm" />
                      <div>
                        <div className="font-mono text-sm text-forest-900">{l.lot.code}</div>
                        <div className="text-xs text-ink/55">{l.lot.fpo_name} · {l.lot.village}, {l.lot.district} · {l.lot.variety}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-right text-xs text-ink/60">
                      {l.lab && <span className="hidden sm:inline">Protein <b>{l.lab.protein}%</b> · Moist. <b>{l.lab.moisture}%</b> · TW <b>{l.lab.test_weight}</b></span>}
                      {l.lab && <LabVerified simulated={l.lab.is_simulated} />}
                      <span>{open === l.lot.code ? '▴' : '▾'}</span>
                    </div>
                  </button>
                  {open === l.lot.code && <div className="bg-cream px-3 py-4 sm:px-5"><LotPassportView data={l} embedded /></div>}
                </div>
              ))}
            </div>
          </section>
          <section className="card p-5">
            <h2 className="mb-4 text-lg font-semibold text-forest-900">Consignment ledger</h2>
            <LedgerTimeline rows={v.ledger} />
          </section>
        </div>
        <aside className="space-y-4">
          <Actions code={code} c={c} order={order} total={total} qty={qty} feePct={Number(cfg?.platform_fee_pct ?? 1)} rate={rate} role={profile?.role} uid={profile?.id} onDone={reload} />
          <IntegrityBadge rows={v.ledger} extra={v.lots.map((l) => l.ledger)} />
          <div className="card flex flex-col items-center p-5"><QR code={c.code} size={150} /></div>
        </aside>
      </div>
    </div>
  )
}

function Actions({ c, order, total, qty, feePct, rate, role, uid, onDone }: {
  code: string; c: VerifyConsignment['consignment']; order: Order | null; total: number; qty: number; feePct: number; rate: number
  role?: string; uid?: string; onDone: () => void
}) {
  const { busy, error, run } = useAction()
  const [price, setPrice] = useState(String(c.ask_price_per_t ?? 31000))
  const [reason, setReason] = useState('')
  const [showDispute, setShowDispute] = useState(false)
  const call = (fn: string, args: Record<string, unknown>) => run(async () => { await rpc(fn, args); onDone() })
  const fee = Math.round(total * feePct / 100)

  return (
    <div className="card p-5">
      <div className="text-xs font-medium uppercase tracking-wider text-ink/50">{order ? 'Trade value' : 'Ask price'}</div>
      <div className="mt-1 font-serif text-3xl font-semibold text-forest-900">{inr(order?.price_per_t ?? c.ask_price_per_t)}<span className="text-base font-normal text-ink/50">/t</span></div>
      <div className="text-sm text-ink/60">{qty} t · {inr(order?.total ?? total)} · ≈ {usd(Number(order?.total ?? total), rate)}</div>
      <div className="mt-3 space-y-1 rounded-xl bg-cream px-3 py-2 text-xs text-ink/65">
        <div className="flex justify-between"><span>Platform fee ({feePct}%, demo)</span><span>{inr(order?.platform_fee ?? fee)}</span></div>
        <div className="flex justify-between"><span>Certificates (₹9,000 × {Math.round(qty / 25)} lots)</span><span>included</span></div>
        {order && <div className="flex justify-between"><span>Escrow</span><StatusPill kind="escrow" status={order.escrow_status} /></div>}
      </div>

      <div className="mt-4 space-y-2">
        {role === 'buyer' && c.status === 'listed' && (
          <>
            <button className="btn-primary w-full !py-3" disabled={busy} onClick={() => call('buy_consignment', { p_id: c.id })}>{busy ? 'Processing…' : `Buy now · pay ${inr(total + 0, { compact: true })} into escrow`}</button>
            <p className="text-center text-[11px] text-ink/50">Funds are held by Crop Chain (simulated) and only released after you verify on arrival.</p>
          </>
        )}
        {role === 'buyer' && order?.buyer_id === uid && c.status === 'escrow_held' && <Notice>Paid into escrow. Crop Chain ops will book the vessel and mark it shipped.</Notice>}
        {role === 'buyer' && order?.buyer_id === uid && c.status === 'shipped' && <Notice>On the water. You can verify and release once it is delivered.</Notice>}
        {role === 'buyer' && order?.buyer_id === uid && c.status === 'delivered' && (
          <>
            <Notice tone="ok">Delivered at {c.destination_port}. Scan any bag’s QR (or check the integrity panel below) — if the record is intact and the goods match, release the funds.</Notice>
            <Link to={`/verify/${c.code}`} className="btn-ghost w-full">Open verify page (what the QR shows)</Link>
            <button className="btn-primary w-full !py-3" disabled={busy} onClick={() => call('release_funds', { p_id: c.id })}>✓ Confirm quality → release funds</button>
          </>
        )}
        {role === 'buyer' && order?.buyer_id === uid && (c.status === 'delivered' || c.status === 'shipped') && (
          showDispute ? (
            <div className="space-y-2">
              <textarea className="input" rows={3} placeholder="What doesn’t match the record?" value={reason} onChange={(e) => setReason(e.target.value)} />
              <button className="btn-danger w-full" disabled={busy || !reason.trim()} onClick={() => call('raise_dispute', { p_id: c.id, p_reason: reason })}>Raise dispute &amp; hold funds</button>
            </div>
          ) : <button className="btn-danger w-full" onClick={() => setShowDispute(true)}>Raise dispute</button>
        )}
        {role === 'buyer' && c.status === 'released' && <Notice tone="ok">Funds released to the exporter. Trade complete.</Notice>}

        {role === 'exporter' && (c.status === 'draft' || c.status === 'listed') && (
          <form onSubmit={(e) => { e.preventDefault(); call('list_consignment', { p_id: c.id, p_price: Number(price) }) }} className="space-y-2">
            <label className="label">Ask price to foreign buyers (₹/t)</label>
            <input className="input" type="number" step="100" value={price} onChange={(e) => setPrice(e.target.value)} />
            <button className="btn-primary w-full" disabled={busy}>{c.status === 'draft' ? 'List to foreign buyers' : 'Update price'}</button>
          </form>
        )}
        {role === 'exporter' && c.status === 'escrow_held' && <Notice>Buyer has paid into escrow. Crop Chain ops will mark it shipped.</Notice>}

        {role === 'admin' && c.status === 'escrow_held' && <button className="btn-primary w-full" disabled={busy} onClick={() => call('mark_shipped', { p_id: c.id, p_vessel: 'MV Arabian Wheatfield' })}>Mark shipped (Mundra →)</button>}
        {role === 'admin' && c.status === 'shipped' && <button className="btn-primary w-full" disabled={busy} onClick={() => call('mark_delivered', { p_id: c.id })}>Mark delivered at {c.destination_port}</button>}
        {role === 'admin' && c.status === 'disputed' && (
          <div className="grid gap-2">
            <button className="btn-primary" disabled={busy} onClick={() => call('resolve_dispute', { p_id: c.id, p_outcome: 'release' })}>Resolve: release to exporter</button>
            <button className="btn-danger" disabled={busy} onClick={() => call('resolve_dispute', { p_id: c.id, p_outcome: 'refund' })}>Resolve: refund buyer</button>
          </div>
        )}
        <ErrorNote error={error} />
      </div>
      {order && <p className="mt-3 text-[11px] text-ink/45">Order placed {dateTime(order.created_at)}</p>}
    </div>
  )
}
