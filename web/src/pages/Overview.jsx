import { useState } from 'react'
import { Card, Chart, Kpi, Loader, Seg, usePalette } from '../components'
import { getSeries, useData, useJSON } from '../data'
import { alpha, baseLayout, line } from '../plotTheme'
import { fmtCompact, fmtDate, fmtNum, fmtPct } from '../format'

const CONTINENTS = ['OWID_AFR', 'OWID_ASI', 'OWID_EUR', 'OWID_NAM', 'OWID_SAM', 'OWID_OCE']

const RANKS = [
  ['deaths_per_million', 'Deaths / M'],
  ['cases_per_million', 'Cases / M'],
  ['total_deaths', 'Deaths'],
  ['fully_vaccinated_pct', 'Vaccinated %'],
]

export default function Overview() {
  const p = usePalette()
  const kpiState = useJSON('kpis.json')
  const world = useData(() => getSeries('OWID_WRL'), [])
  const conts = useData(() => Promise.all(CONTINENTS.map(getSeries)), [])
  const [rank, setRank] = useState('deaths_per_million')

  const k = kpiState.data?.kpis
  return (
    <>
      <div className="grid">
        <Kpi label="Total cases" value={k?.total_cases} format={fmtCompact} accent foot={k && `Reported to ${fmtDate(k.as_of)}`} />
        <Kpi label="Total deaths" value={k?.total_deaths} format={fmtCompact} accent foot={k && `${fmtNum(k.countries, 0)} countries & territories`} />
        <Kpi label="Case fatality" value={k?.cfr} format={(v) => fmtPct(v, 2)} foot="Deaths ÷ confirmed cases"
          tip="Case fatality rate (CFR) = cumulative deaths divided by cumulative confirmed cases. It depends heavily on how much testing a country did." />
        <Kpi label="Recovered" value={k?.total_recovered} format={fmtCompact} foot="JHU, to Aug 2021"
          tip="Johns Hopkins stopped publishing recoveries on 4 Aug 2021, and many countries stopped reporting earlier, so this is a lower bound." />
        <Kpi label="Fully vaccinated" value={k?.fully_vaccinated_pct} format={(v) => fmtPct(v, 1)} foot={k && `${fmtPct(k.boosters_pct, 0)} boosters per 100 people`} />
        <Kpi label="Doses given" value={k?.total_vaccinations} format={fmtCompact} foot="All vaccine doses worldwide" />
      </div>

      <div className="grid">
        <Card span={8} title="Daily new cases worldwide" sub="7-day average · markers show detected wave peaks"
          tip="Peaks found with scipy find_peaks on the 7-day average (prominence ≥ 8% of the all-time maximum, ≥ 60 days apart).">
          <Loader state={world} height={340}>
            {(s) => (
              <Chart height={340}
                data={[
                  line(s.date, s.cases, { name: 'Cases (7-day avg)', color: p.red, fill: 'tozeroy', fillcolor: alpha(p.red, 0.12) }),
                  {
                    type: 'scatter', mode: 'markers+text', name: 'Wave peak',
                    x: s.waves.map((w) => w.date), y: s.waves.map((w) => w.value),
                    text: s.waves.map((_, i) => `W${i + 1}`), textposition: 'top center',
                    textfont: { color: p.text, size: 11, family: 'JetBrains Mono' },
                    marker: { size: 9, color: p.surface, line: { color: p.red, width: 2 } },
                    hovertemplate: '%{y:,.0f}<extra>Wave peak</extra>',
                  },
                ]}
                layout={baseLayout(p, {
                  annotations: [{
                    x: '2022-12-25', y: 6.3e6, xanchor: 'right', yanchor: 'top', ax: -40, ay: 10, showarrow: true, arrowcolor: p.muted,
                    text: 'China reports a backlog<br>of cases (Dec 2022)', font: { color: p.muted, size: 11 }, align: 'right',
                  }],
                })} />
            )}
          </Loader>
        </Card>

        <Card span={4} title="Deaths per million by continent" sub="Cumulative, end of reporting">
          <Loader state={conts} height={340}>
            {(list) => {
              const rows = list.map((s) => ({ name: s.name, v: s.total_deaths_pm.at(-1) })).sort((a, b) => a.v - b.v)
              return (
                <Chart height={340}
                  data={[{
                    type: 'bar', orientation: 'h', x: rows.map((r) => r.v), y: rows.map((r) => r.name),
                    marker: { color: rows.map((_, i) => (i === rows.length - 1 ? p.red : p.grey)), cornerradius: 4 },
                    text: rows.map((r) => fmtNum(r.v, 0)), textposition: 'outside', cliponaxis: false,
                    textfont: { color: p.text2, family: 'JetBrains Mono', size: 11 },
                    hovertemplate: '%{y}: %{x:,.0f} deaths per million<extra></extra>',
                  }]}
                  layout={baseLayout(p, {
                    hovermode: 'closest', bargap: 0.35, margin: { l: 104, r: 8 },
                    xaxis: { range: [0, Math.max(...rows.map((r) => r.v)) * 1.22], showticklabels: false, ticks: '', showspikes: false, linecolor: 'rgba(0,0,0,0)' },
                    yaxis: { gridcolor: 'rgba(0,0,0,0)', tickfont: { color: p.text2 } },
                  })} />
              )
            }}
          </Loader>
        </Card>
      </div>

      <div className="grid">
        <Card span={6} title="Daily deaths worldwide" sub="7-day average">
          <Loader state={world} height={280}>
            {(s) => (
              <Chart height={280}
                data={[line(s.date, s.deaths, { name: 'Deaths (7-day avg)', color: p.red, fill: 'tozeroy', fillcolor: alpha(p.red, 0.12) })]}
                layout={baseLayout(p)} />
            )}
          </Loader>
        </Card>
        <Card span={6} title="Vaccination progress worldwide" sub="Share of the world population">
          <Loader state={world} height={280}>
            {(s) => (
              <Chart height={280}
                data={[
                  line(s.date, s.vax, { name: 'At least one dose', color: p.white, hover: '%{y:.1f}%' }),
                  line(s.date, s.full_vax, { name: 'Fully vaccinated', color: p.grey, hover: '%{y:.1f}%' }),
                  line(s.date, s.boost, { name: 'Boosters per 100', color: p.grey, dash: 'dot', hover: '%{y:.1f}' }),
                ]}
                layout={baseLayout(p, { showlegend: true, yaxis: { ticksuffix: '%', range: [0, 100] }, xaxis: { range: ['2020-12-01', s.date.at(-1)] } })} />
            )}
          </Loader>
        </Card>
      </div>

      <div className="grid">
        <Card span={12} title="Hardest-hit and most-vaccinated countries" sub="Top 15 · countries with more than 1 million people"
          actions={<Seg label="Ranking metric" value={rank} onChange={setRank} options={RANKS} />}>
          <Loader state={kpiState} height={420}>
            {(d) => {
              const rows = [...d.rankings[rank]].reverse()
              const isVax = rank === 'fully_vaccinated_pct'
              return (
                <Chart height={420}
                  data={[{
                    type: 'bar', orientation: 'h', x: rows.map((r) => r.value), y: rows.map((r) => r.name),
                    marker: { color: isVax ? p.white : p.red, cornerradius: 4 },
                    text: rows.map((r) => (isVax ? fmtPct(r.value, 1) : fmtCompact(r.value))), textposition: 'outside', cliponaxis: false,
                    textfont: { color: p.text2, family: 'JetBrains Mono', size: 11 },
                    hovertemplate: `%{y}: %{x:,.${isVax ? 1 : 0}f}<extra></extra>`,
                  }]}
                  layout={baseLayout(p, {
                    hovermode: 'closest', bargap: 0.3, margin: { l: 150, r: 8 },
                    xaxis: { range: [0, Math.max(...rows.map((r) => r.value)) * 1.12], showticklabels: false, ticks: '', showspikes: false, linecolor: 'rgba(0,0,0,0)' },
                    yaxis: { gridcolor: 'rgba(0,0,0,0)', tickfont: { color: p.text2 } },
                  })} />
              )
            }}
          </Loader>
        </Card>
      </div>
    </>
  )
}
