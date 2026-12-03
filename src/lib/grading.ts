// Crop Chain grading — draft standard v0.1 (team draft).
// The single pure grading function used by the UI. The database mirrors it in
// `public.grade_lot` (supabase/schema.sql) and is the authority on saved grades.

export type Grade = 'A' | 'B' | 'C'

export interface LabValues {
  moisture: number        // %
  protein: number         // % (dry basis)
  test_weight: number     // kg/hl
  foreign_matter: number  // %
  damaged: number         // %
  residue_pass: boolean   // pesticide residue (one test per 5-lot consignment)
}

export const STANDARD_VERSION = 'draft standard v0.1'

export const LIMITS = {
  A: { moisture: 12, protein: 12, test_weight: 78, foreign_matter: 0.5, damaged: 1 },
  B: { moisture: 12.5, protein: 10.5, test_weight: 76, foreign_matter: 1, damaged: 2 },
} as const

export const GRADE_INFO: Record<Grade, { name: string; use: string }> = {
  A: { name: 'Premium export', use: 'High-protein milling' },
  B: { name: 'Standard export', use: 'Fair-average milling' },
  C: { name: 'Below export spec', use: 'Sell domestically' },
}

type Field = keyof typeof LIMITS.A
export const FIELDS: { key: Field; label: string; unit: string; dir: 'max' | 'min' }[] = [
  { key: 'moisture', label: 'Moisture', unit: '%', dir: 'max' },
  { key: 'protein', label: 'Protein', unit: '%', dir: 'min' },
  { key: 'test_weight', label: 'Test weight', unit: 'kg/hl', dir: 'min' },
  { key: 'foreign_matter', label: 'Foreign matter', unit: '%', dir: 'max' },
  { key: 'damaged', label: 'Damaged grains', unit: '%', dir: 'max' },
]

export function meets(v: LabValues, g: 'A' | 'B'): boolean {
  return FIELDS.every(({ key, dir }) => (dir === 'max' ? v[key] <= LIMITS[g][key] : v[key] >= LIMITS[g][key]))
}

export function gradeLot(v: LabValues): Grade {
  if (!v.residue_pass) return 'C'
  if (meets(v, 'A')) return 'A'
  if (meets(v, 'B')) return 'B'
  return 'C'
}

/** Which grade band a single value falls in (for colouring lab tables). */
export function fieldBand(key: Field, value: number): Grade {
  const f = FIELDS.find((x) => x.key === key)!
  const ok = (g: 'A' | 'B') => (f.dir === 'max' ? value <= LIMITS[g][key] : value >= LIMITS[g][key])
  return ok('A') ? 'A' : ok('B') ? 'B' : 'C'
}

const r1 = (x: number) => Math.round(x * 10) / 10
const rand = (a: number, b: number) => a + Math.random() * (b - a)

/** Plausible random lab values, weighted ~60% A, 30% B, 10% C. Demo only. */
export function simulateLabValues(): LabValues {
  const roll = Math.random()
  let v: LabValues
  if (roll < 0.6) {
    v = { moisture: r1(rand(10.8, 11.9)), protein: r1(rand(12.1, 13.6)), test_weight: r1(rand(78.2, 80.6)),
          foreign_matter: r1(rand(0.2, 0.5)), damaged: r1(rand(0.3, 0.9)), residue_pass: true }
  } else if (roll < 0.9) {
    v = { moisture: r1(rand(11.6, 12.4)), protein: r1(rand(10.7, 11.8)), test_weight: r1(rand(76.3, 77.8)),
          foreign_matter: r1(rand(0.6, 0.9)), damaged: r1(rand(1.1, 1.9)), residue_pass: true }
  } else {
    const failResidue = Math.random() < 0.3
    v = { moisture: r1(rand(12.6, 13.8)), protein: r1(rand(9.4, 11.2)), test_weight: r1(rand(73.8, 76.4)),
          foreign_matter: r1(rand(0.9, 1.8)), damaged: r1(rand(1.8, 3.2)), residue_pass: !failResidue }
  }
  return v
}
