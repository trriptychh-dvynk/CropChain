import { useEffect, useState } from 'react'
import type { LabResult, LedgerRow } from '../lib/types'
import { checkIntegrity, verifyChain, type IntegrityResult } from '../lib/ledger'
import { EVENT_LABEL, dateTime } from '../lib/format'
import { Hash } from './ui'

const NONE: LedgerRow[][] = []

export function IntegrityBadge({ rows, lab, extra = NONE, onResult }: {
  rows: LedgerRow[]; lab?: LabResult | null; extra?: LedgerRow[][]; onResult?: (r: IntegrityResult) => void
}) {
  const [res, setRes] = useState<IntegrityResult | null>(null)
  useEffect(() => {
    let alive = true
    ;(async () => {
      const main = await checkIntegrity(rows, lab)
      const others = await Promise.all(extra.map((r) => checkIntegrity(r)))
      const merged: IntegrityResult = {
        ok: main.ok && others.every((o) => o.ok),
        problems: [...main.problems, ...others.flatMap((o) => o.problems)],
        checkedEvents: main.checkedEvents + others.reduce((s, o) => s + o.checkedEvents, 0),
      }
      // small delay so the check is visibly performed
      await new Promise((r) => setTimeout(r, 450))
      if (alive) { setRes(merged); onResult?.(merged) }
    })()
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, lab, extra])

  if (!res)
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-forest-900/10 bg-white px-5 py-4">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-forest-200 border-t-forest-600" />
        <span className="text-sm text-ink/70">Recomputing SHA-256 hash chain in your browser…</span>
      </div>
    )
  return res.ok ? (
    <div className="rise rounded-2xl border border-forest-200 bg-forest-50 px-5 py-4">
      <div className="flex items-center gap-3">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-forest-600 text-lg text-white">✓</span>
        <div>
          <div className="text-xl font-semibold text-forest-800">Record intact ✓</div>
          <div className="text-xs text-forest-800/70">{res.checkedEvents} events re-hashed in this browser — nothing has changed since it was sealed.</div>
        </div>
      </div>
    </div>
  ) : (
    <div className="rise rounded-2xl border border-red-300 bg-red-50 px-5 py-4">
      <div className="flex items-center gap-3">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-red-600 text-lg text-white">✗</span>
        <div>
          <div className="text-xl font-semibold text-red-800">Record changed ✗</div>
          <div className="text-xs text-red-800/80">This record no longer matches what was sealed. Do not accept without re-testing.</div>
        </div>
      </div>
      <ul className="mt-3 list-disc space-y-1 pl-6 text-sm text-red-900">
        {res.problems.map((p) => <li key={p}>{p}</li>)}
      </ul>
    </div>
  )
}

export function LedgerTimeline({ rows, showHashes = true }: { rows: LedgerRow[]; showHashes?: boolean }) {
  const [ok, setOk] = useState<Record<number, boolean>>({})
  useEffect(() => {
    verifyChain(rows).then((c) => setOk(Object.fromEntries(c.rows.map((r) => [r.row.seq, r.hashOk && r.linkOk]))))
  }, [rows])
  const sorted = [...rows].sort((a, b) => a.seq - b.seq)
  return (
    <ol className="relative ml-3 border-l-2 border-forest-100">
      {sorted.map((r) => {
        let p: Record<string, unknown> = {}
        try { p = JSON.parse(r.payload_text) } catch { /* ignore */ }
        return (
          <li key={r.seq} className="mb-5 ml-5 last:mb-0">
            <span className={`absolute -left-[9px] mt-1 h-4 w-4 rounded-full border-2 border-white ${ok[r.seq] === false ? 'bg-red-500' : 'bg-forest-600'}`} />
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <div className="font-medium text-forest-900">{EVENT_LABEL[r.event] ?? r.event}</div>
              <div className="text-xs text-ink/50">{dateTime(r.created_at)}</div>
            </div>
            <div className="mt-0.5 text-sm text-ink/65">{describe(r.event, p)}</div>
            {showHashes && (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink/45">
                <span>#{r.seq}</span><span>hash</span><Hash value={r.hash} />
                <span>prev</span><Hash value={r.prev_hash} n={6} />
                {ok[r.seq] === false && <span className="font-semibold text-red-600">mismatch</span>}
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

function describe(event: string, p: Record<string, unknown>): string {
  switch (event) {
    case 'registered': return `${p.fpo} · ${p.village}, ${p.district} · ${p.variety} · ${p.quantity_t} t / ${p.bags} bags`
    case 'sample_sealed': return `Composite sample sealed and sent to ${p.lab}`
    case 'lab_result': return `Grade ${p.grade} · protein ${p.protein}% · moisture ${p.moisture}% · ${p.simulated ? 'demo simulation' : String(p.lab)}`
    case 'listed': return p.market === 'exporters' ? `Offered to verified exporters (grade ${p.grade})` : 'Offered to verified foreign buyers'
    case 'sold': return `${p.from} → ${p.to}`
    case 'added_to_consignment': return `Bundled into ${p.consignment}`
    case 'created': return `${p.exporter} · ${(p.lots as string[] | undefined)?.length ?? 0} lots · ${p.quantity_t} t · grade ${p.grade} · to ${p.destination}`
    case 'escrow_held': return 'Buyer payment held by Crop Chain escrow (simulated)'
    case 'shipped': return `${p.vessel}: ${p.from_port} → ${p.to_port}`
    case 'delivered': return `Discharged at ${p.port}`
    case 'quality_confirmed': return `Confirmed by ${p.by}`
    case 'funds_released': return 'Funds released to exporter (simulated)'
    case 'disputed': return String(p.reason ?? '')
    case 'flagged': return `Held while ${p.consignment} is under dispute`
    case 'dispute_resolved': return String(p.outcome ?? '')
    case 'dispatched': return `Truck ${p.vehicle} · ${p.bags} bags`
    case 'received': return `${p.by} confirmed ${p.bags} bags received`
    case 'payment_released': return `Paid to ${p.to} (simulated)`
    default: return ''
  }
}
