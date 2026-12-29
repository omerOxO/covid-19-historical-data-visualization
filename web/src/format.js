const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
const full = new Intl.NumberFormat('en')

export const fmtCompact = (v) => (v == null ? '—' : compact.format(v))
export const fmtInt = (v) => (v == null ? '—' : full.format(Math.round(v)))
export const fmtPct = (v, d = 1) => (v == null ? '—' : `${v.toFixed(d)}%`)
export const fmtNum = (v, d = 1) => (v == null ? '—' : v.toLocaleString('en', { maximumFractionDigits: d }))

export function fmtDate(iso, opts = { month: 'short', day: 'numeric', year: 'numeric' }) {
  if (!iso) return '—'
  return new Date(iso + (iso.length === 7 ? '-01' : '') + 'T00:00:00Z').toLocaleDateString('en', { ...opts, timeZone: 'UTC' })
}
