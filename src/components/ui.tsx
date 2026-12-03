import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Grade } from '../lib/grading'
import { GRADE_INFO } from '../lib/grading'
import { CONSIGNMENT_STATUS_LABEL, LOT_STATUS_LABEL } from '../lib/format'

const GRADE_STYLE: Record<Grade, string> = {
  A: 'bg-forest-700 text-white',
  B: 'bg-wheat-400 text-forest-900',
  C: 'bg-stone-200 text-stone-700',
}

export function GradePill({ grade }: { grade: Grade | null | undefined }) {
  if (!grade) return <span className="rounded-full bg-stone-100 px-2.5 py-1 text-[12px] font-medium text-stone-500">Ungraded</span>
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-semibold ${GRADE_STYLE[grade]}`}>Grade {grade} · {GRADE_INFO[grade].name.replace(' export', '').replace('Below export spec', 'Domestic')}</span>
}

export function GradeBadge({ grade, size = 'md', withLabel = false }: { grade: Grade | null | undefined; size?: 'sm' | 'md' | 'lg' | 'xl'; withLabel?: boolean }) {
  if (!grade) return <span className="inline-flex items-center rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-500">Ungraded</span>
  const dims = { sm: 'h-6 w-6 text-xs', md: 'h-8 w-8 text-sm', lg: 'h-12 w-12 text-xl', xl: 'h-20 w-20 text-4xl' }[size]
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`inline-flex ${dims} shrink-0 items-center justify-center rounded-full font-semibold ${GRADE_STYLE[grade]}`} title={`Grade ${grade} — ${GRADE_INFO[grade].name}`}>
        {grade}
      </span>
      {withLabel && <span className="text-sm font-medium">{GRADE_INFO[grade].name}</span>}
    </span>
  )
}

const PILL: Record<string, string> = {
  registered: 'bg-stone-100 text-stone-700', testing: 'bg-sky-50 text-sky-800', graded: 'bg-forest-50 text-forest-800',
  listed: 'bg-wheat-50 text-wheat-700', sold: 'bg-forest-100 text-forest-800', in_consignment: 'bg-indigo-50 text-indigo-800',
  draft: 'bg-stone-100 text-stone-700', escrow_held: 'bg-amber-50 text-amber-800', shipped: 'bg-sky-50 text-sky-800',
  delivered: 'bg-teal-50 text-teal-800', released: 'bg-forest-100 text-forest-800', disputed: 'bg-red-50 text-red-700',
  refunded: 'bg-stone-100 text-stone-700', settled: 'bg-forest-100 text-forest-800', held: 'bg-amber-50 text-amber-800',
}

export function StatusPill({ status, kind = 'lot' }: { status: string; kind?: 'lot' | 'consignment' | 'escrow' }) {
  const label = kind === 'lot' ? LOT_STATUS_LABEL[status] : kind === 'consignment' ? CONSIGNMENT_STATUS_LABEL[status] : ESCROW_LABEL[status]
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${PILL[status] ?? 'bg-stone-100'}`}>{label ?? status}</span>
}

const ESCROW_LABEL: Record<string, string> = {
  settled: 'Paid', held: 'Held in escrow', released: 'Released', disputed: 'Held — dispute', refunded: 'Refunded',
}

export function PageHeader({ eyebrow, title, subtitle, actions }: { eyebrow?: string; title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <div className="eyebrow mb-1.5">{eyebrow}</div>}
        <h1 className="text-[28px] font-medium tracking-tight text-ink sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-[15px] text-ink/65">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-ink/50">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-forest-200 border-t-forest-600" />
      {label && <span className="text-sm">{label}</span>}
    </div>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center justify-center px-6 py-14 text-center">
      <WheatMark className="mb-3 h-8 w-8 text-forest-200" />
      <div className="text-lg font-medium text-ink">{title}</div>
      {children && <div className="mt-1.5 max-w-md text-sm text-ink/60">{children}</div>}
    </div>
  )
}

export function ErrorNote({ error }: { error: string | null | undefined }) {
  if (!error) return null
  return <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
}

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'gold' | 'ok' }) {
  const c = { info: 'border-sky-200 bg-sky-50 text-sky-900', gold: 'border-wheat-200 bg-wheat-50 text-wheat-700', ok: 'border-forest-200 bg-forest-50 text-forest-800' }[tone]
  return <div className={`rounded-xl border px-4 py-3 text-sm ${c}`}>{children}</div>
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="card px-5 py-4">
      <div className="text-[13px] text-ink/50">{label}</div>
      <div className="mt-1 text-[26px] font-medium tracking-tight text-ink">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-ink/55">{hint}</div>}
    </div>
  )
}

export function Field({ label, children, hint }: { label: ReactNode; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink/50">{hint}</span>}
    </label>
  )
}

export function LabVerified({ simulated }: { simulated?: boolean }) {
  return simulated ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-wheat-50 px-2 py-0.5 text-[11px] font-semibold text-wheat-700 ring-1 ring-wheat-200">Demo result</span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-forest-50 px-2 py-0.5 text-[11px] font-semibold text-forest-700 ring-1 ring-forest-200">
      <svg viewBox="0 0 16 16" className="h-3 w-3" fill="currentColor"><path d="M8 0l2 2.3 3-.3.3 3L16 8l-2.7 2.9.3 3-3 .3L8 16l-2.4-1.8-3 .3-.3-3L0 8l2.3-2.6-.3-3 3-.3z" /><path d="M5 8.2l2 2 4-4" stroke="#fff" strokeWidth="1.6" fill="none" /></svg>
      Lab-verified
    </span>
  )
}

export function Hash({ value, n = 10 }: { value: string; n?: number }) {
  return <code className="mono rounded bg-forest-50 px-1.5 py-0.5 text-forest-800" title={value}>{value.slice(0, n)}…{value.slice(-4)}</code>
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link to={to} className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-forest-700 hover:underline">← {children}</Link>
}

export function WheatMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden>
      <path d="M16 5v22M16 10c-3-1-5-3-5-5 3 0 5 2 5 5zm0 0c3-1 5-3 5-5-3 0-5 2-5 5zm0 6c-3-1-5-3-5-5 3 0 5 2 5 5zm0 0c3-1 5-3 5-5-3 0-5 2-5 5zm0 6c-3-1-5-3-5-5 3 0 5 2 5 5zm0 0c3-1 5-3 5-5-3 0-5 2-5 5z" />
    </svg>
  )
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`inline-flex h-8 w-8 items-center justify-center rounded-full ${light ? 'bg-white/10' : 'bg-forest-900'}`}>
        <WheatMark className="h-[18px] w-[18px] text-lime-300" />
      </span>
      <span className={`text-[17px] font-medium tracking-tight ${light ? 'text-white' : 'text-ink'}`}>Crop Chain</span>
    </span>
  )
}
