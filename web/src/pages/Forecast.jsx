import { useState } from 'react'
import { Card, Chart, Empty, Kpi, Loader, useApp, usePalette } from '../components'
import { rangeIdx, useSeriesList } from '../data'
import { alpha, baseLayout, line } from '../plotTheme'
import { fmtCompact, fmtDate, fmtPct } from '../format'

export default function Forecast() {
  const { countries } = useApp()
  const state = useSeriesList(countries)
  return <Loader state={state} height={520}>{(list) => <ForecastView list={list} />}</Loader>
}

function ForecastView({ list }) {
  const p = usePalette()
  const [focus, setFocus] = useState(list[0].iso)
  const s = list.find((x) => x.iso === focus) ?? list[0]
  const fc = s.forecast
  const bt = fc?.backtest
  const pj = fc?.projection

  const picker = list.length > 1 && (
    <select className="select" value={s.iso} onChange={(e) => setFocus(e.target.value)} aria-label="Country">
      {list.map((x) => <option key={x.iso} value={x.iso}>{x.name}</option>)}
    </select>
  )

  const before = (endDate, days) => {
    const [i0, i1] = rangeIdx(s.date, ['0000', endDate])
    const from = Math.max(i0, i1 - days)
    return { x: s.date.slice(from, i1), y: s.cases.slice(from, i1) }
  }

  const history = (h) => line(h.x, h.y, { name: 'History', color: p.grey })

  // Keep the axis on the data: a wide interval is clipped (and noted) rather than flattening the history.
  const cappedLayout = (...arrays) => {
    const top = Math.max(1, ...arrays.flat().filter((v) => v != null)) * 1.35
    return baseLayout(p, { showlegend: true, yaxis: { range: [0, top] } })
  }

  const band = (f, name) => [
    { type: 'scatter', mode: 'lines', x: f.date, y: f.hi, line: { width: 0 }, hoverinfo: 'skip', showlegend: false },
    { type: 'scatter', mode: 'lines', x: f.date, y: f.lo, fill: 'tonexty', fillcolor: alpha(p.red, 0.16), line: { width: 0 }, name: `${fc.interval} interval`, hovertemplate: '%{y:,.0f}<extra>Lower bound</extra>' },
    line(f.date, f.mean, { name, color: p.red, dash: 'dash' }),
  ]

  return (
    <>
      <div className="grid">
        <Kpi span={3} label="Waves detected" value={s.waves.length} format={(v) => Math.round(v)} accent foot={s.name} />
        <Kpi span={3} label="Highest peak" value={s.waves.length ? Math.max(...s.waves.map((w) => w.value)) : null} format={fmtCompact}
          foot={s.waves.length ? fmtDate(s.waves.reduce((a, b) => (b.value > a.value ? b : a)).date) : 'No clear wave'} />
        <Kpi span={3} label="Backtest error (MAPE)" value={bt?.mape ?? null} format={(v) => fmtPct(v, 1)}
          foot="30 days from 1 Dec 2021"
          tip="Mean absolute percentage error between the forecast and what actually happened over the 30 days after 1 Dec 2021 — the start of the Omicron wave, a deliberately hard test." />
        <Kpi span={3} label="Model" value={0} format={() => 'ARIMA(2,1,2)'} foot={`log cases · ${fc?.train_days ?? 180}-day training window`} />
      </div>

      <div className="grid">
        <Card span={8} title={`Pandemic waves · ${s.name}`} sub="Daily new cases (7-day average) with detected peaks" actions={picker}>
          <Chart height={340}
            data={[
              line(s.date, s.cases, { name: 'Cases (7-day avg)', color: p.red, fill: 'tozeroy', fillcolor: alpha(p.red, 0.1) }),
              {
                type: 'scatter', mode: 'markers+text', name: 'Peak', x: s.waves.map((w) => w.date), y: s.waves.map((w) => w.value),
                text: s.waves.map((_, i) => `W${i + 1}`), textposition: 'top center', textfont: { color: p.text, size: 11, family: 'JetBrains Mono' },
                marker: { size: 9, color: p.surface, line: { color: p.red, width: 2 } }, hovertemplate: '%{y:,.0f}<extra>Wave peak</extra>',
              },
            ]}
            layout={baseLayout(p)} />
        </Card>
        <Card span={4} title="Wave peaks" sub="Date and size of each peak">
          {s.waves.length === 0 ? <Empty title="No distinct waves">Case counts were too low or too flat to detect clear peaks.</Empty> : (
            <ol className="wave-list">
              {s.waves.map((w, i) => (
                <li key={w.date}>
                  <span><span className="idx mono">W{i + 1}</span>{fmtDate(w.date)}</span>
                  <span className="mono">{fmtCompact(w.value)}/day</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      <div className="grid">
        <Card span={6} title="Backtest: forecasting the Omicron wave" sub="Trained on data up to 30 Nov 2021, compared with what really happened"
          tip="A backtest shows how a model would have performed if it had been used at the time. ARIMA extrapolates recent trends, so it cannot anticipate a new variant.">
          {bt ? (
            <Chart height={320}
              data={[
                history(before('2021-11-30', 120)),
                ...band(bt, 'Forecast'),
                line(bt.date, bt.actual, { name: 'Actual', color: p.white, width: 2.5 }),
              ]}
              layout={cappedLayout(before('2021-11-30', 120).y, bt.mean, bt.actual)} />
          ) : <Empty title="No backtest">Not enough data before Dec 2021 for this location.</Empty>}
        </Card>
        <Card span={6} title="30-day projection" sub={pj ? `From the last reported data (${fmtDate(pj.date[0])}) · illustrative` : 'Illustrative'}
          tip="Reporting became weekly and sparse in 2023–24, so this projection demonstrates the method rather than predicting the present.">
          {pj ? (
            <Chart height={320}
              data={[
                history(before(pj.date[0], 180)),
                ...band(pj, 'Projection'),
              ]}
              layout={cappedLayout(before(pj.date[0], 180).y, pj.mean)} />
          ) : <Empty title="No projection">Not enough recent data for this location.</Empty>}
        </Card>
      </div>
    </>
  )
}
