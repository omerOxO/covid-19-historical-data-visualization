import { useEffect, useState } from 'react'

// One in-flight/settled promise per URL, shared by every component.
const cache = new Map()

export function fetchJSON(path) {
  if (!cache.has(path)) {
    const p = fetch(`${import.meta.env.BASE_URL}data/${path}`).then((r) => {
      if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`)
      return r.json()
    })
    p.catch(() => cache.delete(path))
    cache.set(path, p)
  }
  return cache.get(path)
}

export const getSeries = (iso) => fetchJSON(`series/${iso}.json`).then(withDates)

/** Rebuild the date axis from the start date (rows are consecutive days). */
function withDates(s) {
  if (s.date) return s
  const t0 = Date.parse(s.start + 'T00:00:00Z')
  const n = s.cases.length
  s.date = new Array(n)
  for (let i = 0; i < n; i++) s.date[i] = new Date(t0 + i * 86400000).toISOString().slice(0, 10)
  return s
}

/** Load a JSON file (or several series) and track loading/error state. */
export function useData(loader, deps) {
  const [state, setState] = useState({ data: null, error: null, loading: true })
  useEffect(() => {
    let alive = true
    setState((s) => ({ ...s, loading: true, error: null }))
    loader()
      .then((data) => alive && setState({ data, error: null, loading: false }))
      .catch((error) => alive && setState({ data: null, error, loading: false }))
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return state
}

export const useJSON = (path) => useData(() => fetchJSON(path), [path])
export const useSeriesList = (isos) => useData(() => Promise.all(isos.map(getSeries)), [isos.join(',')])

/** Indices [i0, i1) of a series' dates that fall within the selected range. */
export function rangeIdx(dates, [from, to]) {
  let i0 = 0
  let i1 = dates.length
  while (i0 < i1 && dates[i0] < from) i0++
  while (i1 > i0 && dates[i1 - 1] > to) i1--
  return [i0, i1]
}

export function slice(series, key, range) {
  const [i0, i1] = rangeIdx(series.date, range)
  return { x: series.date.slice(i0, i1), y: series[key].slice(i0, i1) }
}

/** Last non-null value of a column. */
export function lastValue(arr) {
  for (let i = arr.length - 1; i >= 0; i--) if (arr[i] != null) return arr[i]
  return null
}
