import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { rpc } from '../lib/supabase'
import { useAsync } from '../lib/useAsync'
import type { VerifyConsignment, VerifyLot } from '../lib/types'
import { GRADE_INFO } from '../lib/grading'
import { date, verifyUrl } from '../lib/format'
import { PublicHeader } from '../components/Layout'
import { Empty, ErrorNote, GradeBadge, LabVerified, Spinner, StatusPill } from '../components/ui'
import { IntegrityBadge, LedgerTimeline } from '../components/Ledger'
import { LabTable } from '../components/LabTable'
import { QR } from '../components/QR'

export default function Verify() {
  const { code = '' } = useParams()
  const isConsignment = code.toUpperCase().startsWith('CC-X-')
  return (
    <div className="min-h-screen">
      <PublicHeader />
      <main className="mx-auto max-w-3xl px-4 py-6 sm:py-10">
        {!code ? <VerifyForm /> : isConsignment ? <ConsignmentPassport code={code} /> : <LotPassport code={code} />}
      </main>
    </div>
  )
}

function VerifyForm() {
  const nav = useNavigate()
  const [c, setC] = useState('')
  const submit = (e: FormEvent) => { e.preventDefault(); if (c.trim()) nav(`/verify/${c.trim().toUpperCase()}`) }
  return (
    <div>
      <div className="eyebrow">Scan. See. Trust.</div>
      <h1 className="mt-1 text-3xl font-semibold text-forest-900">Verify a Crop Passport</h1>
      <p className="mt-2 text-ink/65">Scan the QR on any bag, or type the lot code (CC-W26-…) or consignment code (CC-X-…). No login needed.</p>
      <form onSubmit={submit} className="mt-6 flex gap-2">
        <input className="input font-mono uppercase" placeholder="CC-W26-0001" value={c} onChange={(e) => setC(e.target.value)} />
        <button className="btn-primary">Verify</button>
      </form>
      <div className="mt-4 flex flex-wrap gap-2 text-sm">
        <span className="text-ink/50">Try:</span>
        {['CC-W26-0001', 'CC-W26-0013', 'CC-X-0003'].map((x) => <Link key={x} to={`/verify/${x}`} className="font-mono text-forest-700 underline">{x}</Link>)}
      </div>
    </div>
  )
}

export function LotPassport({ code, embedded = false }: { code: string; embedded?: boolean }) {
  const { data, loading, error } = useAsync(() => rpc<VerifyLot | null>('verify_lot', { p_code: code }), [code])
  if (loading) return <Spinner label="Fetching passport…" />
  if (error) return <ErrorNote error={error} />
  if (!data) return <Empty title={`No lot found for ${code}`}>Check the code on the bag tag and try again.</Empty>
  return <LotPassportView data={data} embedded={embedded} />
}

export function LotPassportView({ data, embedded = false }: { data: VerifyLot; embedded?: boolean }) {
  const { lot, lab, consignment, ledger } = data
  return (
    <div className="space-y-5">
      <div className="card overflow-hidden">
        <div className="flex items-start justify-between gap-4 bg-forest-900 px-5 py-5 text-white">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.14em] text-wheat-400">Crop Passport · Wheat</div>
            <div className="mt-1 font-mono text-xl">{lot.code}</div>
            <div className="mt-1 text-sm text-white/70">{lot.fpo_name}</div>
          </div>
          <div className="text-center">
            <GradeBadge grade={lot.grade} size="xl" />
            {lot.grade && <div className="mt-2 text-xs text-white/80">{GRADE_INFO[lot.grade].name}</div>}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 px-5 py-5 text-sm sm:grid-cols-3">
          <Info k="Origin" v={`${lot.village}, ${lot.district}`} />
          <Info k="Variety" v={lot.variety} />
          <Info k="Harvest" v={date(lot.harvest_date)} />
          <Info k="Quantity" v={`${lot.quantity_t} t · ${lot.bags} bags × 50 kg`} />
          <Info k="Current holder" v={lot.owner} />
          <Info k="Status" v={<StatusPill status={lot.status} />} />
        </div>
        {lot.flagged && <div className="mx-5 mb-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200"><b>On hold:</b> this lot is flagged pending a quality dispute.</div>}
      </div>

      <IntegrityBadge rows={ledger} lab={lab} />

      {lab ? (
        <section className="card p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-forest-900">Lab results</h2>
            <div className="flex items-center gap-2"><LabVerified simulated={lab.is_simulated} /><span className="text-xs text-ink/50">{lab.lab_name} · {date(lab.tested_at)}</span></div>
          </div>
          <LabTable values={lab} />
        </section>
      ) : (
        <div className="card p-5 text-sm text-ink/60">Awaiting lab results — grade not yet assigned. (Lab turnaround ≈ 72 h.)</div>
      )}

      {consignment && (
        <section className="card p-5 text-sm">
          <h2 className="mb-2 text-lg font-semibold text-forest-900">Shipment</h2>
          <p>Part of consignment <Link className="font-mono text-forest-700 underline" to={`/verify/${consignment.code}`}>{consignment.code}</Link> by {consignment.exporter} to {consignment.destination_port}{consignment.destination_country ? `, ${consignment.destination_country}` : ''} · <StatusPill kind="consignment" status={consignment.status} /></p>
        </section>
      )}

      <section className="card p-5">
        <h2 className="mb-1 text-lg font-semibold text-forest-900">Chain of custody</h2>
        <p className="mb-4 text-xs text-ink/55">Each event is sealed on Crop Chain’s permissioned ledger: hash = SHA-256(previous hash | event). Change any past event and every later hash breaks.</p>
        <LedgerTimeline rows={ledger} />
      </section>

      {!embedded && (
        <div className="flex flex-col items-center gap-2 py-4">
          <QR code={lot.code} size={140} />
          <p className="max-w-sm text-center text-[11px] text-ink/45">This QR is printed on each of the lot’s 500 bags and opens {verifyUrl(lot.code).replace(/^https?:\/\//, '')}</p>
        </div>
      )}
    </div>
  )
}

function ConsignmentPassport({ code }: { code: string }) {
  const { data, loading, error } = useAsync(() => rpc<VerifyConsignment | null>('verify_consignment', { p_code: code }), [code])
  if (loading) return <Spinner label="Fetching consignment…" />
  if (error) return <ErrorNote error={error} />
  if (!data) return <Empty title={`No consignment found for ${code}`} />
  const c = data.consignment
  return (
    <div className="space-y-5">
      <div className="card overflow-hidden">
        <div className="flex items-start justify-between gap-4 bg-forest-900 px-5 py-5 text-white">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.14em] text-wheat-400">Consignment passport</div>
            <div className="mt-1 font-mono text-xl">{c.code}</div>
            <div className="mt-1 text-sm text-white/70">{c.exporter} → {c.buyer ?? 'open market'} · {c.destination_port}</div>
          </div>
          <GradeBadge grade={c.grade} size="xl" />
        </div>
        <div className="grid grid-cols-2 gap-4 px-5 py-5 text-sm sm:grid-cols-3">
          <Info k="Lots" v={`${data.lots.length} × 25 t`} />
          <Info k="Total" v={`${data.lots.reduce((s, l) => s + Number(l.lot.quantity_t), 0)} t`} />
          <Info k="Status" v={<StatusPill kind="consignment" status={c.status} />} />
          <Info k="Exporter IEC" v={c.exporter_iec ?? '—'} />
          <Info k="Destination" v={`${c.destination_port}${c.destination_country ? ', ' + c.destination_country : ''}`} />
          <Info k="Created" v={date(c.created_at)} />
        </div>
      </div>
      <IntegrityBadge rows={data.ledger} extra={data.lots.map((l) => l.ledger)} />
      <section className="card p-5">
        <h2 className="mb-3 text-lg font-semibold text-forest-900">Lots in this consignment</h2>
        <div className="divide-y divide-forest-900/5">
          {data.lots.map((l) => (
            <Link key={l.lot.code} to={`/verify/${l.lot.code}`} className="flex items-center justify-between gap-3 py-3 hover:bg-forest-50/50">
              <div className="flex items-center gap-3">
                <GradeBadge grade={l.lot.grade} size="sm" />
                <div>
                  <div className="font-mono text-sm text-forest-900">{l.lot.code}</div>
                  <div className="text-xs text-ink/55">{l.lot.fpo_name} · {l.lot.district} · {l.lot.variety}</div>
                </div>
              </div>
              <div className="text-right text-xs text-ink/60">{l.lab ? `Protein ${l.lab.protein}% · Moist. ${l.lab.moisture}%` : '—'}<div className="text-forest-700">Passport →</div></div>
            </Link>
          ))}
        </div>
      </section>
      <section className="card p-5">
        <h2 className="mb-4 text-lg font-semibold text-forest-900">Consignment ledger</h2>
        <LedgerTimeline rows={data.ledger} />
      </section>
      <div className="flex justify-center py-4"><QR code={c.code} size={140} /></div>
    </div>
  )
}

function Info({ k, v }: { k: string; v: ReactNode }) {
  return <div><div className="text-xs text-ink/50">{k}</div><div className="mt-0.5 font-medium text-ink">{v}</div></div>
}
