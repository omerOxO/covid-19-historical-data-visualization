import { useState } from 'react'
import { Callout, Card, Chart, Empty, Kpi, Legend, Loader, useApp, usePalette } from '../components'
import { lastValue, slice, useSeriesList } from '../data'
import { alpha, baseLayout, line, seriesStyle } from '../plotTheme'
import { fmtCompact, fmtDate, fmtPct } from '../format'

export default function Recovery() {
  const { countries, meta } = useApp()
  const state = useSeriesList(countries)
  const range = ['2020-01-01', meta.recovery_cutoff]

  return (
    <>
      <Callout>
        Johns Hopkins CSSE stopped publishing recoveries on <b>{fmtDate(meta.recovery_cutoff)}</b>, and several countries
        (e.g. the United States in Dec 2020, the United Kingdom early on) stopped reporting before that. When a country's
        recovered line goes flat, its “active cases” stop being meaningful.
      </Callout>
      <Loader state={state} height={480}>
        {(list) => <RecoveryView list={list} range={range} />}
      </Loader>
    </>
  )
}

function RecoveryView({ list, range }) {
  const p = usePalette()
  const withData = list.filter((s) => s.recovered.some((v) => v != null))
  const [focus, setFocus] = useState(withData[0]?.iso)
  const s = withData.find((x) => x.iso === focus) ?? withData[0]

  if (!s) return <Empty title="No recovery data">None of the selected locations reported recoveries to JHU. Try India, Brazil or Germany.</Empty>

  const conf = slice(s, 'confirmed_jhu', range)
  const rec = slice(s, 'recovered', range)
  const act = slice(s, 'active', range)
  const dea = slice(s, 'total_deaths', range)

  return (
    <>
      <div className="grid">
        <Kpi span={3} label={`Confirmed · ${s.name}`} value={lastValue(conf.y)} format={fmtCompact} foot="JHU cumulative, Aug 2021" />
        <Kpi span={3} label="Recovered" value={lastValue(rec.y)} format={fmtCompact} foot="Cumulative" />
        <Kpi span={3} label="Recovery rate" value={lastValue(slice(s, 'recovery_rate', range).y)} format={(v) => fmtPct(v, 1)} accent
          tip="Recovered ÷ confirmed cases (both from JHU), as of the last reported day." foot="Recovered ÷ confirmed" />
        <Kpi span={3} label="Still active" value={lastValue(act.y)} format={fmtCompact} foot="Confirmed − recovered − deaths" />
      </div>

      <div className="grid">
        <Card span={8} title={`Case outcomes · ${s.name}`} sub="Cumulative confirmed cases split into recovered, active and deaths"
          actions={withData.length > 1 && (
            <select className="select" value={s.iso} onChange={(e) => setFocus(e.target.value)} aria-label="Country">
              {withData.map((x) => <option key={x.iso} value={x.iso}>{x.name}</option>)}
            </select>
          )}>
          <Chart height={360}
            data={[
              { ...line(rec.x, rec.y, { name: 'Recovered', color: p.grey }), stackgroup: 'o', fillcolor: alpha(p.grey, 0.45), line: { width: 1, color: p.grey } },
              { ...line(act.x, act.y, { name: 'Active', color: p.red }), stackgroup: 'o', fillcolor: alpha(p.red, 0.55), line: { width: 1, color: p.red } },
              { ...line(dea.x, dea.y, { name: 'Deaths', color: p.white }), stackgroup: 'o', fillcolor: alpha(p.white, 0.85), line: { width: 1, color: p.white } },
            ]}
            layout={baseLayout(p, { showlegend: true })} />
        </Card>

        <Card span={4} title="Recovery rate over time" sub="Recovered ÷ confirmed, selected countries">
          <Chart height={360}
            data={list.map((x, i) => {
              const r = slice(x, 'recovery_rate', ['2020-04-01', range[1]])
              return line(r.x, r.y, { name: x.name, ...seriesStyle(p, i), hover: '%{y:.1f}%' })
            })}
            layout={baseLayout(p, { yaxis: { range: [0, 100], ticksuffix: '%' } })} />
          <Legend items={list.map((x) => (withData.includes(x) ? x.name : null))}
            note={list.length > withData.length && `· no recovery data: ${list.filter((x) => !withData.includes(x)).map((x) => x.name).join(', ')}`} />
        </Card>
      </div>

      <div className="grid">
        <Card span={12} title={`Active cases · ${s.name}`} sub="Cases currently infected (confirmed − recovered − deaths); peaks mark the heaviest load on health systems">
          <Chart height={260}
            data={[line(act.x, act.y, { name: 'Active cases', color: p.red, fill: 'tozeroy', fillcolor: alpha(p.red, 0.12) })]}
            layout={baseLayout(p)} />
        </Card>
      </div>
    </>
  )
}

