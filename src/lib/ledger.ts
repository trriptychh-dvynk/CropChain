import type { LedgerRow, LabResult } from './types'

const GENESIS = '0'.repeat(64)

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

export interface ChainCheck {
  ok: boolean
  rows: { row: LedgerRow; computed: string; hashOk: boolean; linkOk: boolean }[]
  problems: string[]
}

/** Recompute an entity's hash chain in the browser: hash = sha256(prev_hash + '|' + payload_text). */
export async function verifyChain(rows: LedgerRow[]): Promise<ChainCheck> {
  const sorted = [...rows].sort((a, b) => a.seq - b.seq)
  const out: ChainCheck['rows'] = []
  const problems: string[] = []
  let expectedPrev = GENESIS
  for (const row of sorted) {
    const computed = await sha256Hex(`${row.prev_hash}|${row.payload_text}`)
    const hashOk = computed === row.hash
    const linkOk = row.prev_hash === expectedPrev
    if (!hashOk) problems.push(`Event #${row.seq} (${row.event}): contents no longer match its sealed hash`)
    if (!linkOk) problems.push(`Event #${row.seq} (${row.event}): chain link broken — an event was removed or reordered`)
    out.push({ row, computed, hashOk, linkOk })
    expectedPrev = row.hash
  }
  return { ok: problems.length === 0 && sorted.length > 0, rows: out, problems }
}

const LAB_KEYS = ['moisture', 'protein', 'test_weight', 'foreign_matter', 'damaged'] as const

/** Compare the live lab record against the values sealed into the ledger. */
export function compareLab(lab: LabResult | null, rows: LedgerRow[]): string[] {
  const sealed = [...rows].sort((a, b) => b.seq - a.seq).find((r) => r.event === 'lab_result')
  if (!lab || !sealed) return []
  const p = JSON.parse(sealed.payload_text)
  const diffs: string[] = []
  for (const k of LAB_KEYS) {
    if (Math.abs(Number(p[k]) - Number(lab[k])) > 1e-9)
      diffs.push(`${k.replace('_', ' ')}: database says ${lab[k]}, sealed record says ${p[k]}`)
  }
  if (Boolean(p.residue_pass) !== Boolean(lab.residue_pass)) diffs.push('residue result differs from sealed record')
  return diffs
}

export interface IntegrityResult {
  ok: boolean
  problems: string[]
  checkedEvents: number
}

export async function checkIntegrity(rows: LedgerRow[], lab?: LabResult | null): Promise<IntegrityResult> {
  const chain = await verifyChain(rows)
  const labDiffs = lab !== undefined ? compareLab(lab, rows) : []
  const problems = [...chain.problems, ...labDiffs]
  return { ok: rows.length > 0 && problems.length === 0, problems, checkedEvents: rows.length }
}
