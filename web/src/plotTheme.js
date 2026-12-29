// Shared Plotly look for the black / white / red theme.
// Series colours were checked with the dataviz palette validator (CVD + normal-vision separation pass);
// white/grey are achromatic by design, so every multi-series chart also varies line dash and shows a legend.

export const PALETTES = {
  dark: {
    text: '#ffffff', text2: '#d4d4d4', muted: '#a3a3a3', grid: '#232323', axis: '#3a3a3a',
    surface: '#141414', bg: '#0b0b0b',
    red: '#ff3b30', redDeep: '#c42b21', white: '#f2f2f2', grey: '#8c8c8c', faint: '#4a4a4a',
    series: ['#ff3b30', '#f2f2f2', '#c42b21', '#8c8c8c'],
    seqRed: [[0, '#1d0907'], [0.25, '#4d0f0b'], [0.55, '#9e1a12'], [0.8, '#e0281d'], [1, '#ff6b62']],
    seqMono: [[0, '#1c1c1c'], [0.5, '#7a7a7a'], [1, '#ffffff']],
  },
  light: {
    text: '#0b0b0b', text2: '#2b2b2b', muted: '#616161', grid: '#ececec', axis: '#cfcfcf',
    surface: '#ffffff', bg: '#f6f6f6',
    red: '#d70015', redDeep: '#8f0010', white: '#111111', grey: '#7a7a7a', faint: '#c4c4c4',
    series: ['#d70015', '#111111', '#e5484d', '#7a7a7a'],
    seqRed: [[0, '#fff1f0'], [0.25, '#fbc3be'], [0.55, '#ef6a5f'], [0.8, '#c8101c'], [1, '#7a000c']],
    seqMono: [[0, '#f2f2f2'], [0.5, '#8a8a8a'], [1, '#0b0b0b']],
  },
}

// Secondary encoding for identity: slot i always gets the same colour + dash.
export const DASHES = ['solid', 'solid', 'dash', 'dot']

export function seriesStyle(p, i) {
  return { color: p.series[i % 4], dash: DASHES[i % 4] }
}

export function baseLayout(p, overrides = {}) {
  const { xaxis, yaxis, margin, legend, ...rest } = overrides
  return {
    paper_bgcolor: 'rgba(0,0,0,0)',
    plot_bgcolor: 'rgba(0,0,0,0)',
    font: { family: 'Inter, system-ui, sans-serif', size: 12, color: p.text2 },
    margin: { l: 56, r: 16, t: 8, b: 36, ...margin },
    hovermode: 'x unified',
    hoverlabel: {
      bgcolor: p.surface, bordercolor: p.red,
      font: { family: 'Inter, system-ui, sans-serif', color: p.text, size: 12 },
    },
    xaxis: {
      gridcolor: 'rgba(0,0,0,0)', linecolor: p.axis, tickcolor: p.axis, ticks: 'outside', ticklen: 4,
      tickfont: { color: p.muted }, zeroline: false, showspikes: true, spikecolor: p.muted,
      spikethickness: 1, spikedash: 'dot', spikemode: 'across', ...xaxis,
    },
    yaxis: {
      gridcolor: p.grid, linecolor: 'rgba(0,0,0,0)', tickfont: { color: p.muted },
      zeroline: false, rangemode: 'tozero', separatethousands: true, ...yaxis,
    },
    legend: {
      orientation: 'h', x: 0, y: 1.02, yanchor: 'bottom', font: { color: p.text2, size: 12 },
      bgcolor: 'rgba(0,0,0,0)', ...legend,
    },
    showlegend: false,
    ...rest,
  }
}

export const plotConfig = {
  displaylogo: false,
  responsive: true,
  modeBarButtonsToRemove: ['select2d', 'lasso2d', 'autoScale2d', 'toggleSpikelines', 'zoomIn2d', 'zoomOut2d'],
  displayModeBar: 'hover',
}

export function line(x, y, { name, color, dash = 'solid', width = 2, fill, fillcolor, hover = '%{y:,.0f}', ...rest } = {}) {
  return {
    type: 'scatter', mode: 'lines', x, y, name,
    line: { color, width, dash, shape: 'spline', smoothing: 0.4 },
    fill, fillcolor, connectgaps: false,
    hovertemplate: `${hover}<extra>${name ?? ''}</extra>`,
    ...rest,
  }
}

export const alpha = (hex, a) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}
