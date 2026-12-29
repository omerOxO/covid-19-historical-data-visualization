import { Component, createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import Plotly from 'plotly.js-dist-min'
import createPlotlyComponent from 'react-plotly.js/factory'
import { Info, Search, X, AlertTriangle, ChevronDown } from 'lucide-react'
import { PALETTES, plotConfig, seriesStyle } from './plotTheme'

const Plot = createPlotlyComponent(Plotly)

export const AppCtx = createContext(null)
export const useApp = () => useContext(AppCtx)
export const usePalette = () => PALETTES[useApp().theme]

/* ---------- Chart ---------- */
export function Chart({ data, layout, height = 320, config }) {
  return (
    <Plot
      data={data}
      layout={{ ...layout, height, autosize: true }}
      config={{ ...plotConfig, ...config }}
      useResizeHandler
      style={{ width: '100%', height }}
    />
  )
}

/* ---------- Card ---------- */
export function Card({ title, sub, tip, actions, span = 12, children, className = '' }) {
  return (
    <section className={`card span-${span} ${className}`}>
      {(title || actions) && (
        <header className="card-head">
          <div>
            {title && <h2 className="card-title">{title}{tip && <InfoTip text={tip} />}</h2>}
            {sub && <p className="card-sub">{sub}</p>}
          </div>
          {actions && <div className="card-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  )
}

/* ---------- KPI tile with count-up ---------- */
export function Kpi({ label, value, format, foot, accent, tip, span = 2 }) {
  const shown = useCountUp(value)
  return (
    <div className={`card kpi span-${span} ${accent ? 'accent' : ''}`}>
      <div className="kpi-label">{label}{tip && <InfoTip text={tip} />}</div>
      <div className={`kpi-value mono ${accent ? 'accent' : ''}`}>{value == null ? '—' : format(shown)}</div>
      {foot && <div className="kpi-foot">{foot}</div>}
    </div>
  )
}

function useCountUp(target, ms = 900) {
  const [v, setV] = useState(target ?? 0)
  const from = useRef(0)
  useEffect(() => {
    if (target == null) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setV(target); return }
    const start = performance.now()
    const a = from.current
    let raf
    const tick = (t) => {
      const k = Math.min(1, (t - start) / ms)
      const e = 1 - Math.pow(1 - k, 3)
      setV(a + (target - a) * e)
      if (k < 1) raf = requestAnimationFrame(tick)
      else from.current = target
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return v
}

/* ---------- Bits ---------- */
export function InfoTip({ text }) {
  return (
    <span className="tip" tabIndex={0} aria-label={text}>
      <Info size={13} />
      <span className="tip-body" role="tooltip">{text}</span>
    </span>
  )
}

export const Skeleton = ({ height = 320 }) => <div className="skeleton" style={{ height }} aria-busy="true" aria-label="Loading" />

export function Empty({ title, children }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      <span>{children}</span>
    </div>
  )
}

export function Callout({ children }) {
  return <div className="callout"><AlertTriangle size={16} /><div>{children}</div></div>
}

export function Seg({ value, onChange, options, label }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  )
}

/** Renders loading / error / content for a useData() state. */
export function Loader({ state, height = 320, children }) {
  if (state.loading && !state.data) return <Skeleton height={height} />
  if (state.error) return <Empty title="Could not load data">{String(state.error.message)}</Empty>
  return children(state.data)
}

/* ---------- Shared legend for the selected countries (colour + dash = identity) ---------- */
const dashCss = (d) => (d === 'dash' ? 'dashed' : d === 'dot' ? 'dotted' : 'solid')

export function Legend({ items, note }) {
  const p = usePalette()
  return (
    <div className="legend" aria-label="Legend">
      {items.map((name, i) => {
        if (!name) return null // keeps the slot so colours stay attached to the country
        const s = seriesStyle(p, i)
        return (
          <span className="legend-item" key={name}>
            <span className="legend-line" style={{ borderTopColor: s.color, borderTopStyle: dashCss(s.dash) }} />
            {name}
          </span>
        )
      })}
      {note && <span className="legend-note">{note}</span>}
    </div>
  )
}

/* ---------- Error boundary: one broken view never blanks the whole app ---------- */
export class ErrorBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  render() {
    if (this.state.error) return <Empty title="Something went wrong on this page">{String(this.state.error.message)}</Empty>
    return this.props.children
  }
}

/* ---------- Country picker (max 4, colour slot follows the country) ---------- */
export const MAX_COUNTRIES = 4

export function CountryPicker() {
  const { meta, countries, setCountries } = useApp()
  const p = usePalette()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const ref = useRef(null)
  const inputRef = useRef(null)

  const byIso = useMemo(() => Object.fromEntries(meta.locations.map((l) => [l.iso, l])), [meta])
  const options = useMemo(() => {
    const term = q.trim().toLowerCase()
    return meta.locations
      .filter((l) => l.total_cases && (!term || l.name.toLowerCase().includes(term) || l.iso.toLowerCase().includes(term)))
      .sort((a, b) => (a.aggregate - b.aggregate) || a.name.localeCompare(b.name))
      .slice(0, 80)
  }, [meta, q])

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
    const onDoc = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  const toggle = (iso) => {
    if (countries.includes(iso)) {
      if (countries.length > 1) setCountries(countries.filter((c) => c !== iso))
    } else if (countries.length < MAX_COUNTRIES) {
      setCountries([...countries, iso])
    }
  }

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, options.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
    else if (e.key === 'Enter' && options[active]) { toggle(options[active].iso); setQ('') }
    else if (e.key === 'Escape') setOpen(false)
  }

  return (
    <div className="picker" ref={ref}>
      <div className="picker-trigger" onClick={() => setOpen(true)} role="button" tabIndex={0}
        aria-haspopup="listbox" aria-expanded={open} aria-label="Select countries"
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setOpen(true))}>
        {countries.map((iso, i) => {
          const s = seriesStyle(p, i)
          return (
            <span className="chip" key={iso}>
              <span className="swatch" style={{ borderTopColor: s.color, borderTopStyle: dashCss(s.dash) }} />
              {byIso[iso]?.name ?? iso}
              {countries.length > 1 && (
                <button type="button" aria-label={`Remove ${byIso[iso]?.name}`}
                  onClick={(e) => { e.stopPropagation(); toggle(iso) }}><X size={12} /></button>
              )}
            </span>
          )
        })}
        <ChevronDown size={14} style={{ color: 'var(--muted)' }} />
      </div>
      {open && (
        <div className="picker-pop">
          <div style={{ display: 'flex', alignItems: 'center', paddingLeft: 12, gap: 4 }}>
            <Search size={14} style={{ color: 'var(--muted)' }} />
            <input ref={inputRef} value={q} placeholder="Search country or region…"
              onChange={(e) => { setQ(e.target.value); setActive(0) }} onKeyDown={onKey} aria-label="Search countries" />
          </div>
          <div className="picker-list" role="listbox" aria-multiselectable="true">
            {options.length === 0 && <div className="picker-note">No matches for “{q}”.</div>}
            {options.map((l, i) => (
              <button key={l.iso} type="button" className="picker-opt" role="option"
                aria-selected={countries.includes(l.iso)} data-active={i === active}
                onMouseEnter={() => setActive(i)} onClick={() => toggle(l.iso)}>
                <span>{l.name}</span>
                <small>{l.aggregate ? 'Region' : l.continent}</small>
              </button>
            ))}
          </div>
          <div className="picker-note">Compare up to {MAX_COUNTRIES} locations · {countries.length} selected</div>
        </div>
      )}
    </div>
  )
}
