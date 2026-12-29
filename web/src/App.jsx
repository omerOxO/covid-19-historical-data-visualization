import { useEffect, useMemo, useState } from 'react'
import {
  LayoutDashboard, Globe2, GitCompareArrows, HeartPulse, Syringe, TrendingUp, Table2, Sun, Moon,
} from 'lucide-react'
import { AppCtx, CountryPicker, Seg, Skeleton, Empty, ErrorBoundary } from './components'
import { useJSON } from './data'
import Overview from './pages/Overview'
import WorldMap from './pages/WorldMap'
import Compare from './pages/Compare'
import Recovery from './pages/Recovery'
import Vaccination from './pages/Vaccination'
import Forecast from './pages/Forecast'
import Explorer from './pages/Explorer'

// filters: which global controls are relevant on the page
const PAGES = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, el: Overview, sub: 'Global picture, 2020 – 2024', filters: [] },
  { id: 'map', label: 'World map', icon: Globe2, el: WorldMap, sub: 'How the pandemic spread, month by month', filters: [] },
  { id: 'compare', label: 'Compare', icon: GitCompareArrows, el: Compare, sub: 'Side-by-side country trends', filters: ['countries', 'range', 'mode'] },
  { id: 'recovery', label: 'Recovery', icon: HeartPulse, el: Recovery, sub: 'Recovered vs active cases (to Aug 2021)', filters: ['countries'] },
  { id: 'vaccination', label: 'Vaccination', icon: Syringe, el: Vaccination, sub: 'Roll-out and its effect on fatality', filters: ['countries', 'range'] },
  { id: 'forecast', label: 'Waves & forecast', icon: TrendingUp, el: Forecast, sub: 'Detected waves and ARIMA forecasts', filters: ['countries'] },
  { id: 'explorer', label: 'Data explorer', icon: Table2, el: Explorer, sub: 'Browse and download the cleaned data', filters: ['countries', 'range'] },
]

const PRESETS = [
  ['all', 'All'], ['2020', '2020'], ['2021', '2021'], ['2022', '2022'], ['2023+', '2023+'],
]

function readTheme() {
  try {
    const t = localStorage.getItem('theme')
    if (t === 'dark' || t === 'light') return t
  } catch { /* storage unavailable */ }
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

const pageFromHash = () => PAGES.find((p) => `#${p.id}` === window.location.hash)?.id ?? 'overview'

export default function App() {
  const metaState = useJSON('meta.json')
  const [page, setPage] = useState(pageFromHash)
  const [theme, setTheme] = useState(readTheme)
  const [countries, setCountries] = useState(['IND', 'USA', 'GBR', 'BRA'])
  const [range, setRange] = useState(['2020-01-01', '2024-12-31'])
  const [preset, setPreset] = useState('all')
  const [mode, setMode] = useState('abs')

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('theme', theme) } catch { /* ignore */ }
  }, [theme])

  useEffect(() => {
    const onHash = () => { setPage(pageFromHash()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const applyPreset = (v) => {
    setPreset(v)
    const ranges = { all: ['2020-01-01', '2024-12-31'], 2020: ['2020-01-01', '2020-12-31'], 2021: ['2021-01-01', '2021-12-31'], 2022: ['2022-01-01', '2022-12-31'], '2023+': ['2023-01-01', '2024-12-31'] }
    setRange(ranges[v])
  }

  const meta = metaState.data
  const ctx = useMemo(() => ({ meta, theme, countries, setCountries, range, mode }), [meta, theme, countries, range, mode])
  const current = PAGES.find((p) => p.id === page)
  const Page = current.el
  const f = current.filters

  return (
    <AppCtx.Provider value={ctx}>
    <div className="shell">
      <nav className="sidebar" aria-label="Sections">
        <div className="brand">
          <div className="brand-mark"><span /></div>
          <div className="brand-text">
            <div className="brand-title">COVID-19 Atlas</div>
            <div className="brand-sub">Historical data</div>
          </div>
        </div>
        {PAGES.map(({ id, label, icon: Icon }) => (
          <a key={id} href={`#${id}`} className="nav-item" aria-current={page === id ? 'page' : undefined} style={{ textDecoration: 'none' }}>
            <Icon size={17} strokeWidth={2} />
            <span>{label}</span>
          </a>
        ))}
        <div className="sidebar-foot">
          {meta && <p>Data: {meta.date_min} → {meta.date_max}</p>}
          <p>Sources: <a href="https://github.com/owid/covid-19-data" target="_blank" rel="noreferrer">OWID</a>, <a href="https://github.com/CSSEGISandData/COVID-19" target="_blank" rel="noreferrer">JHU CSSE</a></p>
        </div>
      </nav>

      <div className="main">
        <header className="topbar">
          <div className="topbar-row">
            <h1>{current.label}<small>{current.sub}</small></h1>
            <button className="icon-btn" type="button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} title="Toggle theme">
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
          {meta && f.length > 0 && (
            <div className="filter-group">
              {f.includes('countries') && <CountryPicker />}
              {f.includes('range') && (
                <>
                  <Seg label="Date range" value={preset} onChange={applyPreset} options={PRESETS} />
                  <input type="date" className="date-input" aria-label="From date" value={range[0]} min={meta.date_min} max={range[1]}
                    onChange={(e) => { setPreset(null); setRange([e.target.value || meta.date_min, range[1]]) }} />
                  <input type="date" className="date-input" aria-label="To date" value={range[1] > meta.date_max ? meta.date_max : range[1]} min={range[0]} max={meta.date_max}
                    onChange={(e) => { setPreset(null); setRange([range[0], e.target.value || meta.date_max]) }} />
                </>
              )}
              {f.includes('mode') && (
                <Seg label="Scale" value={mode} onChange={setMode} options={[['abs', 'Absolute'], ['pm', 'Per million']]} />
              )}
            </div>
          )}
        </header>

        <main className="content">
          {metaState.error && <Empty title="Data not found">Run <code>python src/export.py</code> to generate <code>web/public/data</code>.</Empty>}
          {!meta && !metaState.error && <Skeleton height={480} />}
          {meta && (
            <ErrorBoundary key={page}>
              <Page />
            </ErrorBoundary>
          )}
        </main>
      </div>
    </div>
    </AppCtx.Provider>
  )
}
