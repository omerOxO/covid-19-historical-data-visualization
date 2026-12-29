import { useMemo } from 'react'
import { Card, Chart, Kpi, Legend, Loader, useApp, usePalette } from '../components'
import { slice, useJSON, useSeriesList } from '../data'
import { alpha, baseLayout, line, seriesStyle } from '../plotTheme'
import { fmtDate, fmtNum, fmtPct } from '../format'

export default function Vaccination() {
  const { countries, range } = useApp()
  const p = usePalette()
  const vax = useJSON('vaccination.json')
  const series = useSeriesList(countries)
  const v = vax.data

  return (
    <>
      <div className="grid">
        <Kpi span={3} label="Median CFR before 50% vaccinated" value={v?.median_cfr_before} format={(x) => fmtPct(x, 2)} accent
          foot={v && `${v.window_days} days before crossing, ${v.countries.length} countries`}
          tip="For each country with >1M people: deaths ÷ cases in the 180 days before vs. after it first had 50% of its population fully vaccinated." />
        <Kpi span={3} label="Median CFR after" value={v?.median_cfr_after} format={(x) => fmtPct(x, 2)}
          foot={v && `${v.window_days} days after crossing`} />
        <Kpi span={3} label="Countries where CFR fell" value={v ? v.share_improved * 100 : null} format={(x) => fmtPct(x, 0)}
          foot="Share with lower deaths per case after" />
        <Kpi span={3} label="Rank correlation" value={v?.spearman_vax_vs_cfr} format={(x) => fmtNum(x, 2)}
          foot="Spearman ρ, vaccinated % vs CFR"
          tip="Negative = countries with higher vaccination coverage tend to have lower case fatality. Correlation is not causation: richer countries also test more, which lowers CFR." />
      </div>

      <div className="grid">
        <Card span={7} title="Vaccination roll-out" sub="Share of population fully vaccinated">
          <Loader state={series} height={320}>
            {(list) => (
              <>
              <Legend items={list.map((s) => s.name)} />
              <Chart height={310}
                data={list.map((s, i) => {
                  const { x, y } = slice(s, 'full_vax', [range[0] < '2020-12-01' ? '2020-12-01' : range[0], range[1]])
                  return line(x, y, { name: s.name, ...seriesStyle(p, i), hover: '%{y:.1f}%' })
                })}
                layout={baseLayout(p, {
                  yaxis: { range: [0, 100], ticksuffix: '%' },
                  shapes: [{ type: 'line', xref: 'paper', x0: 0, x1: 1, y0: 50, y1: 50, line: { color: p.muted, width: 1, dash: 'dot' } }],
                  annotations: [{ xref: 'paper', x: 1, y: 50, yanchor: 'bottom', xanchor: 'right', showarrow: false, text: '50% threshold', font: { color: p.muted, size: 11 } }],
                })} />
              </>
            )}
          </Loader>
        </Card>

        <Card span={5} title="Coverage vs fatality" sub="Each dot is a country · size = population · log scale"
          tip="Final values at the end of reporting. Selected countries are highlighted.">
          <Loader state={vax} height={320}>
            {(d) => <Scatter d={d} />}
          </Loader>
        </Card>
      </div>

      <div className="grid">
        <Card span={12} title="Deaths per case, before vs after 50% vaccinated" sub="20 most populous countries in the analysis · each line joins the two periods · where CFR rose (e.g. India), delayed death reporting and changing testing are likely factors">
          <Loader state={vax} height={520}>
            {(d) => <Dumbbell d={d} />}
          </Loader>
        </Card>
      </div>
    </>
  )
}

function Scatter({ d }) {
  const p = usePalette()
  const { countries } = useApp()
  const size = (pop) => 5 + Math.sqrt(pop / 1e6) * 1.1
  const rest = d.scatter.filter((r) => !countries.includes(r.iso) && r.cfr > 0)
  const picked = countries.map((iso) => d.scatter.find((r) => r.iso === iso)).filter(Boolean)
  return (
    <>
    <Legend items={countries.map((iso) => picked.find((r) => r.iso === iso)?.name ?? null)} note="· grey = other countries" />
    <Chart height={300}
      data={[
        {
          type: 'scatter', mode: 'markers', name: 'Countries',
          x: rest.map((r) => r.vax), y: rest.map((r) => r.cfr), text: rest.map((r) => r.name),
          marker: { size: rest.map((r) => size(r.population)), sizemode: 'diameter', color: alpha(p.grey, 0.45), line: { color: p.surface, width: 1 } },
          hovertemplate: '<b>%{text}</b><br>%{x:.1f}% vaccinated · CFR %{y:.2f}%<extra></extra>',
        },
        ...picked.map((r) => {
          const s = seriesStyle(p, countries.indexOf(r.iso))
          return {
            type: 'scatter', mode: 'markers', name: r.name, x: [r.vax], y: [r.cfr],
            marker: { size: Math.max(10, size(r.population)), color: s.color, line: { color: p.surface, width: 2 } },
            hovertemplate: `<b>${r.name}</b><br>%{x:.1f}% vaccinated · CFR %{y:.2f}%<extra></extra>`,
          }
        }),
      ]}
      layout={baseLayout(p, {
        hovermode: 'closest',
        xaxis: { title: { text: 'Fully vaccinated (%)', font: { color: p.muted, size: 11 } }, range: [0, 100], showspikes: false, gridcolor: p.grid },
        yaxis: {
          type: 'log', title: { text: 'Case fatality rate (%)', font: { color: p.muted, size: 11 } }, rangemode: 'normal',
          tickvals: [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20], ticktext: ['0.05%', '0.1%', '0.2%', '0.5%', '1%', '2%', '5%', '10%', '20%'],
        },
        margin: { b: 44 },
      })} />
    </>
  )
}

function Dumbbell({ d }) {
  const p = usePalette()
  const rows = useMemo(() => {
    const pop = Object.fromEntries(d.scatter.map((r) => [r.iso, r.population]))
    return d.countries
      .filter((r) => pop[r.iso])
      .sort((a, b) => pop[b.iso] - pop[a.iso])
      .slice(0, 20)
      .sort((a, b) => a.cfr_before - b.cfr_before)
  }, [d])
  const y = rows.map((r) => r.name)
  return (
    <Chart height={520}
      data={[
        {
          type: 'scatter', mode: 'lines', showlegend: false, hoverinfo: 'skip',
          x: rows.flatMap((r) => [r.cfr_before, r.cfr_after, null]), y: rows.flatMap((r) => [r.name, r.name, null]),
          line: { color: p.faint, width: 2 },
        },
        {
          type: 'scatter', mode: 'markers', name: 'Before', x: rows.map((r) => r.cfr_before), y,
          customdata: rows.map((r) => fmtDate(r.crossed)),
          marker: { size: 11, color: p.red, line: { color: p.surface, width: 2 } },
          hovertemplate: '<b>%{y}</b><br>Before: %{x:.2f}%<br>Crossed 50% on %{customdata}<extra></extra>',
        },
        {
          type: 'scatter', mode: 'markers', name: 'After', x: rows.map((r) => r.cfr_after), y,
          marker: { size: 11, color: p.white, symbol: 'diamond', line: { color: p.surface, width: 2 } },
          hovertemplate: '<b>%{y}</b><br>After: %{x:.2f}%<extra></extra>',
        },
      ]}
      layout={baseLayout(p, {
        hovermode: 'closest', showlegend: true, margin: { l: 130 },
        xaxis: { title: { text: 'Deaths per 100 cases', font: { color: p.muted, size: 11 } }, ticksuffix: '%', gridcolor: p.grid, showspikes: false, rangemode: 'tozero' },
        yaxis: { gridcolor: 'rgba(0,0,0,0)', tickfont: { color: p.text2 }, rangemode: 'normal' },
      })} />
  )
}

