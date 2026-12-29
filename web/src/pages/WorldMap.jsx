import { useEffect, useMemo, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { Card, Chart, Loader, Seg, usePalette } from '../components'
import { useJSON } from '../data'
import { baseLayout } from '../plotTheme'
import { fmtDate, fmtNum } from '../format'

const METRICS = {
  cases_pm: { label: 'Cases / M', title: 'Cumulative cases per million', unit: 'per million', red: true },
  deaths_pm: { label: 'Deaths / M', title: 'Cumulative deaths per million', unit: 'per million', red: true },
  new_cases_pm: { label: 'New cases / M', title: 'Daily new cases per million (7-day avg)', unit: 'per million / day', red: true },
  vax: { label: 'Vaccinated %', title: 'Share of population fully vaccinated', unit: '%', red: false },
}

function quantile(values, q) {
  const v = values.filter((x) => x != null).sort((a, b) => a - b)
  return v.length ? v[Math.floor((v.length - 1) * q)] : 1
}

export default function WorldMap() {
  const state = useJSON('map.json')
  return <Loader state={state} height={560}>{(d) => <MapView d={d} />}</Loader>
}

function MapView({ d }) {
  const p = usePalette()
  const [metric, setMetric] = useState('deaths_pm')
  const [idx, setIdx] = useState(d.months.length - 1)
  const [playing, setPlaying] = useState(false)

  // Real countries only (OWID_ codes are not ISO-3 and cannot be drawn).
  const keep = useMemo(() => d.isos.map((iso, i) => (iso.startsWith('OWID_') ? -1 : i)).filter((i) => i >= 0), [d])

  // Fixed colour scale across all months so the animation is comparable over time.
  const zmax = useMemo(() => {
    if (metric === 'vax') return 100
    const all = metric === 'new_cases_pm'
      ? d.months.flatMap((m) => d.frames[m][metric])
      : d.frames[d.months.at(-1)][metric]
    return quantile(all, metric === 'new_cases_pm' ? 0.98 : 0.95)
  }, [d, metric])

  useEffect(() => {
    if (!playing) return
    const t = setInterval(() => {
      setIdx((i) => {
        if (i >= d.months.length - 1) { setPlaying(false); return i }
        return i + 1
      })
    }, 450)
    return () => clearInterval(t)
  }, [playing, d.months.length])

  const month = d.months[idx]
  const values = d.frames[month][metric]
  const m = METRICS[metric]
  const top = keep
    .map((i) => ({ name: d.names[i], v: values[i] }))
    .filter((r) => r.v != null)
    .sort((a, b) => b.v - a.v)
    .slice(0, 10)

  const play = () => {
    if (idx >= d.months.length - 1) setIdx(0)
    setPlaying(!playing)
  }

  return (
    <div className="grid">
      <Card span={9} title={m.title} sub={`End of ${fmtDate(month, { month: 'long', year: 'numeric' })} · colour scale fixed across months`}
        actions={<Seg label="Map metric" value={metric} onChange={setMetric} options={Object.entries(METRICS).map(([k, v]) => [k, v.label])} />}>
        <Chart height={500}
          data={[{
            type: 'choropleth', locationmode: 'ISO-3',
            locations: keep.map((i) => d.isos[i]),
            z: keep.map((i) => values[i]),
            text: keep.map((i) => d.names[i]),
            zmin: 0, zmax,
            colorscale: m.red ? p.seqRed : p.seqMono,
            marker: { line: { color: p.bg, width: 0.4 } },
            colorbar: {
              thickness: 10, len: 0.6, outlinewidth: 0, x: 1, tickfont: { color: p.muted, size: 11 },
              ticksuffix: metric === 'vax' ? '%' : '',
            },
            hovertemplate: `<b>%{text}</b><br>%{z:,.1f} ${m.unit}<extra></extra>`,
          }]}
          layout={baseLayout(p, {
            hovermode: 'closest', margin: { l: 0, r: 0, t: 0, b: 0 },
            geo: {
              bgcolor: 'rgba(0,0,0,0)', showframe: false, showcoastlines: false,
              showland: true, landcolor: p.faint, showcountries: false,
              projection: { type: 'natural earth' }, lataxis: { range: [-58, 85] },
            },
          })} />
        <div className="player">
          <button className="icon-btn" type="button" onClick={play} aria-label={playing ? 'Pause animation' : 'Play animation'}>
            {playing ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <span className="month mono">{month}</span>
          <input type="range" min={0} max={d.months.length - 1} value={idx}
            onChange={(e) => { setPlaying(false); setIdx(+e.target.value) }} aria-label="Month" />
        </div>
      </Card>

      <Card span={3} className="side" title="Top 10" sub={`${m.label}, ${month}`}>
        <ol className="wave-list">
          {top.map((r, i) => (
            <li key={r.name}>
              <span><span className="idx mono">{String(i + 1).padStart(2, '0')}</span>{r.name}</span>
              <span className="mono">{metric === 'vax' ? `${fmtNum(r.v, 1)}%` : fmtNum(r.v, 0)}</span>
            </li>
          ))}
        </ol>
        {top.length === 0 && <p className="card-sub">No data reported for this month yet.</p>}
        <p className="card-sub" style={{ marginTop: 12 }}>Small territories with tiny populations can top per-million rankings.</p>
      </Card>
    </div>
  )
}
