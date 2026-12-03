import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { supabase, rpc } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { useAction, useAsync } from '../lib/useAsync'
import type { ConsignmentStatus, Grade, Order } from '../lib/types'
import { date, dateTime, inr } from '../lib/format'
import { Empty, ErrorNote, GradeBadge, Notice, PageHeader, Spinner, Stat, StatusPill } from '../components/ui'

type OrderRow = Order & {
  lots: { code: string; grade: Grade | null; variety: string; fpo_name: string; district: string; village: string } | null
  consignments: { code: string; grade: 'A' | 'B' | null; status: ConsignmentStatus; destination_port: string } | null
}

async function loadOrders(uid: string) {
  const { data, error } = await supabase.from('orders')
    .select('*, lots(code, grade, variety, fpo_name, district, village), consignments(code, grade, status, destination_port)')
    .or(`buyer_id.eq.${uid},seller_id.eq.${uid}`).order('created_at', { ascending: false })
  if (error) throw error
  const rows = (data ?? []) as OrderRow[]
  const ids = Array.from(new Set(rows.flatMap((o) => [o.buyer_id, o.seller_id]).filter(Boolean))) as string[]
  const { data: ps } = await supabase.from('profiles').select('id, org_name, display_name').in('id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000'])
  const names = new Map((ps ?? []).map((p) => [p.id, p.org_name ?? p.display_name]))
  return { rows, names }
}

/* Tracking steps ------------------------------------------------------ */
export function steps(o: OrderRow): { label: string; done: boolean; at?: string | null; bad?: boolean }[] {
  if (o.stage === 1) {
    const f = o.fulfilment ?? 'placed'
    return [
      { label: 'Order placed', done: true, at: o.created_at },
      { label: 'Payment held', done: true, at: o.created_at },
      { label: 'Dispatched', done: f !== 'placed', at: o.dispatched_at },
      { label: 'Received', done: f === 'received', at: o.received_at },
      { label: 'Seller paid', done: o.escrow_status === 'released', at: o.received_at },
    ]
  }
  const s = o.consignments?.status ?? 'escrow_held'
  const rank: Record<string, number> = { escrow_held: 0, sold: 0, shipped: 1, delivered: 2, disputed: 2, released: 3, refunded: 3 }
  const r = rank[s] ?? 0
  return [
    { label: 'Paid into escrow', done: true, at: o.created_at },
    { label: 'Shipped', done: r >= 1 },
    { label: 'Delivered', done: r >= 2 },
    { label: s === 'disputed' ? 'Disputed — held' : s === 'refunded' ? 'Refunded' : 'Funds released', done: r >= 3 || s === 'disputed', bad: s === 'disputed' },
  ]
}

function Tracker({ o, compact = false }: { o: OrderRow; compact?: boolean }) {
  const st = steps(o)
  const last = st.reduce((i, s, idx) => (s.done ? idx : i), 0)
  return (
    <ol className="flex w-full items-start">
      {st.map((s, i) => (
        <li key={s.label} className="relative flex flex-1 flex-col items-start">
          <div className="flex w-full items-center">
            <span className={`z-10 inline-flex shrink-0 items-center justify-center rounded-full ${compact ? 'h-3 w-3' : 'h-6 w-6 text-[11px]'} ${s.bad ? 'bg-red-500 text-white' : s.done ? 'bg-forest-900 text-lime-300' : 'border border-ink/15 bg-white text-ink/30'}`}>
              {!compact && (s.done ? '✓' : i + 1)}
            </span>
            {i < st.length - 1 && <span className={`h-[2px] flex-1 ${i < last ? 'bg-forest-900' : 'bg-ink/10'}`} />}
          </div>
          {!compact ? (
            <div className="mt-2 pr-2">
              <div className={`text-[13px] font-medium ${s.bad ? 'text-red-700' : s.done ? 'text-ink' : 'text-ink/40'}`}>{s.label}</div>
              {s.at && s.done && <div className="text-[11px] text-ink/45">{date(s.at)}</div>}
            </div>
          ) : i === last ? <div className="mt-1.5 whitespace-nowrap text-[11px] font-medium text-ink/70">{s.label}</div> : null}
        </li>
      ))}
    </ol>
  )
}

/* Orders list --------------------------------------------------------- */
export function OrdersPage() {
  const { profile } = useAuth()
  const { data, loading, error } = useAsync(() => loadOrders(profile!.id), [profile?.id])
  const [tab, setTab] = useState<'all' | 'open' | 'done'>('all')
  if (loading) return <Spinner />
  const rows = data?.rows ?? []
  const isOpen = (o: OrderRow) => o.stage === 1 ? o.fulfilment !== 'received' : !['released', 'refunded'].includes(o.consignments?.status ?? '')
  const shown = rows.filter((o) => tab === 'all' || (tab === 'open' ? isOpen(o) : !isOpen(o)))
  const me = profile!.id
  const selling = rows.filter((o) => o.seller_id === me)
  const buying = rows.filter((o) => o.buyer_id === me)
  const net = (o: Order) => Number(o.total) - Number(o.platform_fee) - Number(o.cert_fee)

  return (
    <div>
      <PageHeader title="Orders" subtitle={profile?.role === 'farmer' ? 'Sales of your lots. Dispatch each sold lot; payment is released when the buyer confirms receipt.' : 'Track every purchase from placement to delivery. Payment stays in escrow until you confirm.'} />
      <ErrorNote error={error} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {profile?.role === 'farmer' ? <>
          <Stat label="Lots sold" value={selling.length} />
          <Stat label="Awaiting dispatch" value={selling.filter((o) => o.fulfilment === 'placed').length} />
          <Stat label="Paid out" value={inr(selling.filter((o) => o.escrow_status === 'released').reduce((s, o) => s + net(o), 0), { compact: true })} hint="after fees" />
          <Stat label="Pending payment" value={inr(selling.filter((o) => o.escrow_status === 'held').reduce((s, o) => s + net(o), 0), { compact: true })} />
        </> : <>
          <Stat label="Purchases" value={buying.length} hint={inr(buying.reduce((s, o) => s + Number(o.total), 0), { compact: true })} />
          <Stat label="In progress" value={buying.filter(isOpen).length} />
          <Stat label="Held in escrow" value={inr(buying.filter((o) => o.escrow_status === 'held' || o.escrow_status === 'disputed').reduce((s, o) => s + Number(o.total), 0), { compact: true })} />
          {profile?.role === 'exporter' ? <Stat label="Export sales" value={selling.length} hint={inr(selling.reduce((s, o) => s + Number(o.total), 0), { compact: true })} />
            : <Stat label="Completed" value={buying.filter((o) => !isOpen(o)).length} />}
        </>}
      </div>
      <div className="mb-4 inline-flex rounded-full border border-ink/[0.07] bg-white p-1">
        {(['all', 'open', 'done'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded-full px-4 py-1.5 text-sm ${tab === t ? 'bg-forest-900 text-white' : 'text-ink/60'}`}>{t === 'all' ? 'All' : t === 'open' ? 'In progress' : 'Completed'}</button>
        ))}
      </div>
      {shown.length === 0 ? <Empty title="No orders here">{profile?.role === 'farmer' ? 'List a graded lot and wholesalers can buy it.' : <Link to="/" className="underline">Browse the marketplace →</Link>}</Empty> : (
        <div className="space-y-3">
          {shown.map((o) => {
            const item = o.stage === 1 ? o.lots : o.consignments
            const sold = o.seller_id === me
            const counter = data!.names.get((sold ? o.buyer_id : o.seller_id) ?? '') ?? '—'
            return (
              <Link key={o.id} to={`/orders/${o.id}`} className="card grid items-center gap-5 p-5 transition hover:shadow-[0_8px_30px_rgba(20,40,27,0.07)] md:grid-cols-[1.3fr_1.6fr_auto]">
                <div className="flex items-center gap-3">
                  <GradeBadge grade={item?.grade} />
                  <div className="min-w-0">
                    <div className="truncate font-medium">{o.stage === 1 ? `${o.lots?.variety} wheat · ${o.qty_t} t` : `Consignment → ${o.consignments?.destination_port}`}</div>
                    <div className="truncate text-[13px] text-ink/50">{sold ? 'Sold to' : 'From'} {counter} · <span className="font-mono">{item?.code}</span></div>
                  </div>
                </div>
                <Tracker o={o} compact />
                <div className="text-right">
                  <div className="text-lg font-medium tabular-nums">{inr(o.total, { compact: true })}</div>
                  <div className="text-[12px] text-ink/45">{date(o.created_at)} · #{o.id.slice(0, 6).toUpperCase()}</div>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}

/* Order detail / tracking -------------------------------------------- */
export function OrderPage() {
  const { id = '' } = useParams()
  const [sp] = useSearchParams()
  const { profile } = useAuth()
  const { data, loading, error, reload } = useAsync(async () => {
    const { rows, names } = await loadOrders(profile!.id)
    let o = rows.find((r) => r.id === id)
    if (!o) {
      const { data } = await supabase.from('orders').select('*, lots(code, grade, variety, fpo_name, district, village), consignments(code, grade, status, destination_port)').eq('id', id).maybeSingle()
      o = (data as OrderRow) ?? undefined
    }
    return { o, names }
  }, [id, profile?.id])
  const { busy, error: actErr, run } = useAction()
  const [vehicle, setVehicle] = useState('')
  if (loading && !data) return <Spinner />
  if (error) return <ErrorNote error={error} />
  const o = data?.o
  if (!o) return <Empty title="Order not found" />
  const me = profile!.id
  const isSeller = o.seller_id === me
  const isBuyer = o.buyer_id === me
  const isAdmin = profile?.role === 'admin'
  const item = o.stage === 1 ? o.lots : o.consignments
  const sellerNet = Number(o.total) - Number(o.platform_fee) - Number(o.cert_fee)

  return (
    <div>
      <nav className="mb-5 text-[13px] text-ink/45"><Link to="/orders" className="hover:text-ink">Orders</Link> / <span className="text-ink/70">#{o.id.slice(0, 8).toUpperCase()}</span></nav>
      {sp.get('new') && <div className="mb-5"><Notice tone="ok">Order placed. Payment of {inr(Number(o.total) + Number(o.platform_fee))} is held by Crop Chain until you confirm the lot has arrived.</Notice></div>}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <GradeBadge grade={item?.grade} size="lg" />
          <div>
            <div className="text-[13px] text-ink/50">{o.stage === 1 ? 'Harvest lot order' : 'Export consignment order'} · placed {dateTime(o.created_at)}</div>
            <h1 className="text-[28px] font-medium tracking-tight sm:text-[36px]">{o.stage === 1 ? `${o.lots?.variety} wheat · ${o.qty_t} t` : `${o.consignments?.code} → ${o.consignments?.destination_port}`}</h1>
          </div>
        </div>
        <StatusPill kind="escrow" status={o.escrow_status} />
      </div>

      <div className="card mb-6 p-6"><Tracker o={o} /></div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          {o.stage === 1 ? (
            <section className="card p-5">
              <h2 className="mb-4 text-lg font-medium">Delivery</h2>
              <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
                <D k="Pickup" v={`${o.lots?.fpo_name} warehouse, ${o.lots?.village}, ${o.lots?.district}`} />
                <D k="Deliver to" v={data!.names.get(o.buyer_id ?? '') ?? '—'} />
                <D k="Load" v={`${o.qty_t} t · 500 bags × 50 kg`} />
                <D k="Truck" v={o.vehicle_no ?? 'Not dispatched yet'} />
                <D k="Dispatched" v={o.dispatched_at ? dateTime(o.dispatched_at) : '—'} />
                <D k="Received" v={o.received_at ? dateTime(o.received_at) : '—'} />
              </dl>
              {(isSeller || isAdmin) && o.fulfilment === 'placed' && (
                <form onSubmit={(e) => { e.preventDefault(); run(async () => { await rpc('dispatch_order', { p_order_id: o.id, p_vehicle: vehicle }); reload() }) }} className="mt-5 flex flex-col gap-2 border-t border-ink/[0.07] pt-5 sm:flex-row sm:items-end">
                  <label className="flex-1"><span className="label">Truck number (optional)</span><input className="input" placeholder="PB-10-AB-1234" value={vehicle} onChange={(e) => setVehicle(e.target.value)} /></label>
                  <button className="btn-primary !py-3" disabled={busy}>{busy ? 'Saving…' : 'Mark dispatched · ਭੇਜਿਆ'}</button>
                </form>
              )}
              {(isBuyer || isAdmin) && o.fulfilment === 'dispatched' && (
                <div className="mt-5 border-t border-ink/[0.07] pt-5">
                  <p className="mb-3 text-sm text-ink/60">Check the bag count and scan a few bag QRs. If the lot matches its passport, confirm to release payment to the FPO.</p>
                  <div className="flex flex-wrap gap-2">
                    <button className="btn-primary !py-3" disabled={busy} onClick={() => run(async () => { await rpc('confirm_receipt', { p_order_id: o.id }); reload() })}>{busy ? 'Confirming…' : 'Confirm receipt → release payment'}</button>
                    <Link to={`/verify/${o.lots?.code}`} className="btn-ghost !py-3">Verify passport</Link>
                  </div>
                </div>
              )}
              {o.fulfilment === 'placed' && isBuyer && <p className="mt-5 border-t border-ink/[0.07] pt-5 text-sm text-ink/55">Waiting for the FPO to load and dispatch the lot.</p>}
              {o.fulfilment === 'received' && <p className="mt-5 border-t border-ink/[0.07] pt-5 text-sm text-forest-700">Delivered and paid. Ownership is sealed on the lot’s ledger.</p>}
              <div className="mt-3"><ErrorNote error={actErr} /></div>
            </section>
          ) : (
            <section className="card p-5">
              <h2 className="mb-2 text-lg font-medium">Shipment</h2>
              <p className="text-sm text-ink/60">Shipping, delivery, verification and escrow release for this consignment are handled on its page.</p>
              <Link to={`/consignment/${o.consignments?.code}`} className="btn-primary mt-4">Open consignment {o.consignments?.code} →</Link>
            </section>
          )}
          <section className="card p-5 text-sm">
            <h2 className="mb-3 text-lg font-medium">Item</h2>
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-mono">{item?.code}</div>
                <div className="text-ink/55">{o.stage === 1 ? `${o.lots?.fpo_name} · ${o.lots?.district}` : `${o.qty_t} t to ${o.consignments?.destination_port}`}</div>
              </div>
              <Link to={o.stage === 1 ? `/lot/${item?.code}` : `/consignment/${item?.code}`} className="btn-ghost">View listing</Link>
            </div>
          </section>
        </div>
        <aside className="card h-fit p-5 text-sm">
          <h2 className="mb-3 text-lg font-medium">Payment</h2>
          <div className="space-y-2">
            <R k={`${o.qty_t} t × ${inr(o.price_per_t)}`} v={inr(o.total)} />
            <R k="Platform fee (1%)" v={inr(o.platform_fee)} />
            {o.stage === 1 && <R k="Lab certificate (seller)" v={inr(o.cert_fee)} />}
            <div className="flex justify-between border-t border-ink/[0.07] pt-2 font-medium"><span>{isSeller ? 'Your payout' : 'You pay'}</span><span>{inr(isSeller ? sellerNet : Number(o.total) + Number(o.platform_fee))}</span></div>
          </div>
          <div className="mt-4 rounded-xl bg-cream px-4 py-3">
            <div className="flex items-center justify-between"><span className="text-ink/60">Escrow</span><StatusPill kind="escrow" status={o.escrow_status} /></div>
            <p className="mt-2 text-[12px] text-ink/50">Simulated escrow. {o.escrow_status === 'held' ? 'Funds are held by Crop Chain and released on confirmed delivery.' : o.escrow_status === 'released' ? 'Funds have been released to the seller.' : ''}</p>
          </div>
          <div className="mt-4 text-[12px] text-ink/45">{isSeller ? 'Buyer' : 'Seller'}: {data!.names.get((isSeller ? o.buyer_id : o.seller_id) ?? '') ?? '—'}<br />Order #{o.id.toUpperCase()}</div>
        </aside>
      </div>
    </div>
  )
}

function D({ k, v }: { k: string; v: string }) {
  return <div><dt className="text-[12px] text-ink/45">{k}</dt><dd className="mt-0.5 font-medium">{v}</dd></div>
}
function R({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between text-ink/70"><span>{k}</span><span className="tabular-nums">{v}</span></div>
}
