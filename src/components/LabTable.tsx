import { FIELDS, LIMITS, fieldBand, STANDARD_VERSION } from '../lib/grading'
import type { LabValues } from '../lib/grading'
import { num } from '../lib/format'

const DOT = { A: 'bg-forest-600', B: 'bg-wheat-400', C: 'bg-stone-400' }

export function LabTable({ values, compact = false }: { values: LabValues; compact?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="table-x">
        <thead>
          <tr>
            <th className="!px-3">Parameter</th>
            <th className="!px-3 text-right">Result</th>
            {!compact && <th className="!px-3 text-right">Grade A limit</th>}
            {!compact && <th className="!px-3 text-right">Grade B limit</th>}
          </tr>
        </thead>
        <tbody>
          {FIELDS.map((f) => {
            const band = fieldBand(f.key, values[f.key])
            const sym = f.dir === 'max' ? '≤' : '≥'
            return (
              <tr key={f.key}>
                <td className="!px-3">{f.label}</td>
                <td className="!px-3 text-right font-semibold tabular-nums">
                  <span className="inline-flex items-center gap-2">
                    {num(values[f.key])} <span className="text-xs font-normal text-ink/50">{f.unit}</span>
                    <span className={`h-2 w-2 rounded-full ${DOT[band]}`} title={`Meets grade ${band}`} />
                  </span>
                </td>
                {!compact && <td className="!px-3 text-right tabular-nums text-ink/60">{sym} {LIMITS.A[f.key]}</td>}
                {!compact && <td className="!px-3 text-right tabular-nums text-ink/60">{sym} {LIMITS.B[f.key]}</td>}
              </tr>
            )
          })}
          <tr>
            <td className="!px-3">Pesticide residue</td>
            <td className={`!px-3 text-right font-semibold ${values.residue_pass ? 'text-forest-700' : 'text-red-700'}`}>{values.residue_pass ? 'Pass' : 'Fail'}</td>
            {!compact && <td className="!px-3 text-right text-ink/60" colSpan={2}>Must pass (MRL)</td>}
          </tr>
        </tbody>
      </table>
      {!compact && <p className="px-3 pt-2 text-[11px] text-ink/45">Limits: Crop Chain {STANDARD_VERSION}. Dot = best grade that value meets.</p>}
    </div>
  )
}
