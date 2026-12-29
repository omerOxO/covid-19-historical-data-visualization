import { Card, Chart, Legend, Loader, useApp, usePalette } from '../components'
import { slice, useSeriesList } from '../data'
import { baseLayout, line, seriesStyle } from '../plotTheme'

/** Small multiples: one measure per chart, one line per country (never a dual axis). */
export default function Compare() {
  const { countries, range, mode } = useApp()
  const state = useSeriesList(countries)
  const pm = mode === 'pm'

  const charts = [
    { key: pm ? 'cases_pm' : 'cases', title: 'Daily new cases', sub: `7-day average${pm ? ' per million' : ''}`, fmt: '%{y:,.0f}' },
    { key: pm ? 'deaths_pm' : 'deaths', title: 'Daily deaths', sub: `7-day average${pm ? ' per million' : ''}`, fmt: pm ? '%{y:,.2f}' : '%{y:,.0f}' },
    { key: pm ? 'total_deaths_pm' : 'total_deaths', title: 'Cumulative deaths', sub: pm ? 'Per million people' : 'Total', fmt: '%{y:,.0f}' },
    { key: 'cfr', title: 'Case fatality rate', sub: 'Cumulative deaths ÷ cumulative cases', fmt: '%{y:.2f}%', suffix: '%',
      tip: 'Early in 2020 CFR was inflated by limited testing; it falls as testing expands and treatment improves.' },
  ]

  return (
    <>
    <Loader state={state} height={20}>{(list) => <Legend items={list.map((s) => s.name)} note="· hover a chart for exact values" />}</Loader>
    <div className="grid">
      {charts.map((c) => (
        <Card key={c.key} span={6} title={c.title} sub={c.sub} tip={c.tip}>
          <Loader state={state} height={300}>
            {(list) => <CompareChart list={list} c={c} range={range} />}
          </Loader>
        </Card>
      ))}
    </div>
    </>
  )
}

function CompareChart({ list, c, range }) {
  const p = usePalette()
  const data = list.map((s, i) => {
    const { x, y: raw } = slice(s, c.key, range)
    // CFR is meaningless with only a handful of cases (it starts at 0% or 100%); hide it until 1,000 cases.
    const total = c.key === 'cfr' ? slice(s, 'total_cases', range).y : null
    const y = total ? raw.map((v, j) => (total[j] >= 1000 ? v : null)) : raw
    return line(x, y, { name: s.name, ...seriesStyle(p, i), hover: c.fmt })
  })
  return (
    <Chart height={300} data={data}
      layout={baseLayout(p, {
        yaxis: { ticksuffix: c.suffix ?? '', rangemode: 'tozero', range: c.key === 'cfr' ? [0, null] : undefined },
      })} />
  )
}
