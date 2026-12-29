# COVID-19 Historical Data Visualization

Mini-project #41 (Big Data Visualization & BI): analyze historical COVID-19 **case**, **recovery** and
**vaccination** datasets and present them in an interactive dashboard.

```
Dataset (OWID + JHU CSV)  →  Processing (Pandas)  →  Analytics / ML  →  Dashboard (React + Plotly)
   src/download.py             src/clean.py          src/analysis.py      web/
                                                     src/forecast.py
                                                     src/export.py → web/public/data/*.json
```

## Quick start

```bash
pip install -r requirements.txt
python src/download.py      # ~100 MB of CSVs into data/raw/
python src/clean.py         # -> data/processed/covid.parquet
python src/export.py        # -> web/public/data/ (series, KPIs, map frames, forecasts)
cd web && npm install && npm run dev   # http://localhost:5173
```

`npm run build` produces a static site in `web/dist/` that can be hosted anywhere.

## Data sources

| Data | Source | Coverage |
|---|---|---|
| Cases, deaths, vaccinations, population | [Our World in Data](https://github.com/owid/covid-19-data) | 239 countries, Jan 2020 – Aug 2024 |
| Recoveries | [Johns Hopkins CSSE](https://github.com/CSSEGISandData/COVID-19) | Jan 2020 – 4 Aug 2021 |

## Processing (`src/clean.py`)

- Merges duplicate OWID rows for the same country/day, forward-fills and enforces monotonic cumulative columns, clips negative daily corrections.
- Reshapes JHU wide time series to long format, sums provinces, maps JHU country names to OWID names.
- Recovery data quality: drops countries that effectively never reported recoveries (< 5% recovered), and blanks a
  country's recoveries after JHU reset them (e.g. the US in Dec 2020).
- Derived metrics: case fatality rate (CFR), recovery rate, active cases, week-over-week growth.

## Analytics

| Analysis | Method | File |
|---|---|---|
| Global KPIs and top-15 rankings | aggregation | `analysis.py` |
| Wave detection | `scipy.signal.find_peaks` on the 7-day average (prominence ≥ 8% of max, ≥ 60 days apart) | `analysis.py` |
| Vaccination impact | deaths ÷ cases in the 180 days before vs after a country reaches 50% fully vaccinated; Spearman correlation | `analysis.py` |
| Forecasting | ARIMA(2,1,2) on log(cases), 180-day training window, 30-day horizon, 80% interval; backtest from 1 Dec 2021 (MAPE) | `forecast.py` |

Key results (from the exported data):
- 775.9 M cases and 7.06 M deaths reported worldwide; global CFR 0.91%.
- Median CFR fell from **1.12%** to **0.43%** after countries crossed 50% full vaccination; it fell in 79% of the 82 countries analyzed.
- Spearman ρ between vaccination coverage and CFR across countries: **−0.48**.

## Dashboard (`web/`)

Seven pages: Overview · World map (animated monthly choropleth) · Compare (small multiples, absolute / per-million) ·
Recovery · Vaccination · Waves & forecast · Data explorer (sortable table + CSV download).

Design: black / white / red theme with a light-mode toggle. Red marks cases and deaths, white marks vaccination,
grey marks recoveries and context. Up to 4 countries can be compared; each keeps the same colour **and** line dash on
every chart (palette checked for colour-blind separation). One y-axis per chart, shared legends, hover tooltips,
skeleton loaders, keyboard-accessible controls, and a responsive layout down to 375 px phones.

## Limitations

- JHU recoveries end on 4 Aug 2021 and many countries stopped reporting earlier.
- From 2023 most countries reported weekly or stopped reporting, so late data is sparse; the 30-day projection is illustrative.
- China's December 2022 backlog shows up as a single extreme spike in global cases.
- CFR depends on testing levels; cross-country correlations do not imply causation.
