import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Download } from 'lucide-react'
import { Card, Empty, Loader, Seg, useApp } from '../components'
import { rangeIdx, useSeriesList } from '../data'
import { fmtNum } from '../format'

const COLUMNS = [
  ['date', 'Date', 0],
  ['cases', 'New cases (7d)', 0],
  ['deaths', 'New deaths (7d)', 0],
  ['total_cases', 'Total cases', 0],
  ['total_deaths', 'Total deaths', 0],
  ['cfr', 'CFR %', 2],
  ['recovered', 'Recovered', 0],
  ['active', 'Active', 0],
  ['vax', '1+ dose %', 1],
  ['full_vax', 'Fully vax %', 1],
  ['boost', 'Boosters /100', 1],
]
const PAGE = 50

export default function Explorer() {
  const { countries } = useApp()
  const state = useSeriesList(countries)
  return <Loader state={state} height={560}>{(list) => <Table list={list} />}</Loader>
}

function toRows(s, range, freq) {
  const [i0, i1] = rangeIdx(s.date, range)
  const rows = []
  for (let i = i0; i < i1; i++) {
    // Weekly view keeps the last day of each ISO week (Sunday) and the final day.
    if (freq === 'week' && new Date(s.date[i] + 'T00:00:00Z').getUTCDay() !== 0 && i !== i1 - 1) continue
    const r = { location: s.name }
    for (const [k] of COLUMNS) r[k] = k === 'date' ? s.date[i] : s[k][i]
    rows.push(r)
  }
  return rows
}

function Table({ list }) {
  const { range } = useApp()
  const [focus, setFocus] = useState(list[0].iso)
  const [freq, setFreq] = useState('week')
  const [sort, setSort] = useState({ key: 'date', dir: -1 })
  const [page, setPage] = useState(0)
  const s = list.find((x) => x.iso === focus) ?? list[0]

  const rows = useMemo(() => {
    const r = toRows(s, range, freq)
    const { key, dir } = sort
    return r.sort((a, b) => {
      const x = a[key], y = b[key]
      if (x == null) return 1
      if (y == null) return -1
      return (x < y ? -1 : x > y ? 1 : 0) * dir
    })
  }, [s, range, freq, sort])

  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const cur = Math.min(page, pages - 1)
  const view = rows.slice(cur * PAGE, cur * PAGE + PAGE)

  const download = () => {
    const all = list.flatMap((x) => toRows(x, range, freq))
    const head = ['location', ...COLUMNS.map((c) => c[0])]
    const esc = (v) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)
    const csv = [head.join(','), ...all.map((r) => head.map((h) => esc(r[h])).join(','))].join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: `covid_${list.map((x) => x.iso).join('_')}_${range[0]}_${range[1]}.csv` })
    a.click()
    URL.revokeObjectURL(url)
  }

  const sortBy = (key) => { setSort((o) => ({ key, dir: o.key === key ? -o.dir : -1 })); setPage(0) }

  return (
    <Card title={`${s.name} · ${rows.length.toLocaleString()} rows`} sub="Cleaned and merged OWID + JHU data · click a column to sort"
      actions={(
        <>
          {list.length > 1 && (
            <select className="select" value={s.iso} onChange={(e) => { setFocus(e.target.value); setPage(0) }} aria-label="Country">
              {list.map((x) => <option key={x.iso} value={x.iso}>{x.name}</option>)}
            </select>
          )}
          <Seg label="Frequency" value={freq} onChange={(v) => { setFreq(v); setPage(0) }} options={[['week', 'Weekly'], ['day', 'Daily']]} />
          <button type="button" className="btn" onClick={download}><Download size={14} /> CSV ({list.length} {list.length > 1 ? 'locations' : 'location'})</button>
        </>
      )}>
      {rows.length === 0 ? <Empty title="No rows">No data in the selected date range.</Empty> : (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {COLUMNS.map(([k, label]) => (
                    <th key={k} onClick={() => sortBy(k)} aria-sort={sort.key === k ? (sort.dir > 0 ? 'ascending' : 'descending') : undefined}
                      tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && sortBy(k)}>
                      {label}{sort.key === k ? (sort.dir > 0 ? ' ↑' : ' ↓') : ''}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {view.map((r) => (
                  <tr key={r.date}>
                    {COLUMNS.map(([k, , d]) => (
                      <td key={k} className={k === 'date' ? '' : 'mono'}>{k === 'date' ? r.date : r[k] == null ? '—' : fmtNum(r[k], d)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 12 }}>
            <span className="card-sub">Rows {cur * PAGE + 1}–{Math.min(rows.length, cur * PAGE + PAGE)} of {rows.length}</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="icon-btn" disabled={cur === 0} onClick={() => setPage(cur - 1)} aria-label="Previous page"><ChevronLeft size={16} /></button>
              <button type="button" className="icon-btn" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)} aria-label="Next page"><ChevronRight size={16} /></button>
            </div>
          </div>
        </>
      )}
    </Card>
  )
}
