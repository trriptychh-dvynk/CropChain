export const inr = (n: number | null | undefined, opts: { compact?: boolean } = {}) => {
  if (n == null || isNaN(Number(n))) return '—'
  const v = Number(n)
  if (opts.compact) {
    if (Math.abs(v) >= 1e7) return `₹${(v / 1e7).toFixed(2)} Cr`
    if (Math.abs(v) >= 1e5) return `₹${(v / 1e5).toFixed(2)} L`
  }
  return '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: 0 })
}

export const usd = (inrValue: number, rate = 88) =>
  'US$' + Math.round(inrValue / rate).toLocaleString('en-US')

export const num = (n: number | null | undefined, d = 1) =>
  n == null ? '—' : Number(n).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d })

export const date = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

export const dateTime = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'

export const short = (h: string, n = 10) => (h ? `${h.slice(0, n)}…${h.slice(-4)}` : '')

export const verifyUrl = (code: string) =>
  `${window.location.origin}${import.meta.env.BASE_URL}#/verify/${encodeURIComponent(code)}`

export const LOT_STATUS_LABEL: Record<string, string> = {
  registered: 'Registered', testing: 'At lab', graded: 'Graded', listed: 'Listed', sold: 'Sold', in_consignment: 'In consignment',
}

export const CONSIGNMENT_STATUS_LABEL: Record<string, string> = {
  draft: 'Draft', listed: 'Listed', sold: 'Sold', escrow_held: 'Escrow held', shipped: 'Shipped',
  delivered: 'Delivered', released: 'Funds released', disputed: 'Disputed', refunded: 'Refunded',
}

export const EVENT_LABEL: Record<string, string> = {
  registered: 'Lot registered', sample_sealed: 'Sample sealed → lab', lab_result: 'Lab result sealed',
  listed: 'Listed for sale', unlisted: 'Withdrawn from sale', sold: 'Ownership transferred',
  added_to_consignment: 'Added to consignment', flagged: 'Flagged & held', created: 'Consignment created',
  escrow_held: 'Payment held in escrow', shipped: 'Shipped', delivered: 'Delivered at port',
  quality_confirmed: 'Quality confirmed by buyer', funds_released: 'Escrow released', disputed: 'Dispute raised',
  dispute_resolved: 'Dispute resolved', dispatched: 'Dispatched from FPO warehouse',
  received: 'Received by buyer', payment_released: 'Payment released to seller',
}

export const DISTRICTS = ['Ludhiana', 'Khanna', 'Amritsar', 'Moga', 'Patiala', 'Sangrur', 'Bathinda', 'Jalandhar', 'Ferozepur', 'Fatehgarh Sahib', 'Barnala', 'Kapurthala', 'Mansa', 'Hoshiarpur', 'Faridkot', 'Gurdaspur', 'Rupnagar']
export const VARIETIES = ['HD-3086', 'PBW-826', 'HD-2967', 'DBW-187', 'PBW-725', 'DBW-222']
export const PORTS: { port: string; country: string }[] = [
  { port: 'Jebel Ali', country: 'UAE' },
  { port: 'Chittagong', country: 'Bangladesh' },
  { port: 'Jakarta (Tanjung Priok)', country: 'Indonesia' },
  { port: 'Port Klang', country: 'Malaysia' },
  { port: 'Hamad Port', country: 'Qatar' },
  { port: 'Sohar', country: 'Oman' },
  { port: 'Colombo', country: 'Sri Lanka' },
]
