"""Export processed data + analytics to compact JSON files for the web dashboard.

web/public/data/
  meta.json          locations list, date range, sources
  kpis.json          global KPIs + rankings
  vaccination.json   vaccination impact analysis
  map.json           monthly per-country snapshots for the animated choropleth
  series/<ISO>.json  daily time series + waves + forecasts for one location
"""
import json
import math
from pathlib import Path

import pandas as pd

import analysis
import forecast

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "web" / "public" / "data"

# Short keys keep the per-location files small.
SERIES_COLS = {
    "cases": "new_cases_smoothed",
    "deaths": "new_deaths_smoothed",
    "cases_pm": "new_cases_smoothed_per_million",
    "deaths_pm": "new_deaths_smoothed_per_million",
    "total_cases": "total_cases",
    "total_deaths": "total_deaths",
    "total_cases_pm": "total_cases_per_million",
    "total_deaths_pm": "total_deaths_per_million",
    "vax": "people_vaccinated_per_hundred",
    "full_vax": "people_fully_vaccinated_per_hundred",
    "boost": "total_boosters_per_hundred",
    "cfr": "cfr",
    "recovered": "jhu_recovered",
    "confirmed_jhu": "jhu_confirmed",
    "active": "active_cases",
    "recovery_rate": "recovery_rate",
    "growth": "growth_rate_7d",
}

COUNT_KEYS = {"cases", "deaths", "total_cases", "total_deaths", "recovered", "confirmed_jhu", "active"}


def _clean(v):
    if v is None or (isinstance(v, float) and (math.isnan(v) or math.isinf(v))):
        return None
    return v


def _col(values: pd.Series, digits: int) -> list:
    if digits == 0:
        return [None if pd.isna(v) else int(round(v)) for v in values]
    return [_clean(round(float(v), digits)) if pd.notna(v) else None for v in values]


def dump(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, separators=(",", ":"), allow_nan=False, default=_clean), encoding="utf-8")


def export_series(df: pd.DataFrame) -> list:
    locations = []
    for iso, g in df.groupby("iso_code"):
        g = g.sort_values("date")
        g = g[g["date"] >= g.loc[g["total_cases"] > 0, "date"].min()] if (g["total_cases"] > 0).any() else g
        if g.empty:
            continue
        # Guarantee one row per day (a few locations have gaps) so "start" + index gives the date.
        g = g.set_index("date").asfreq("D").reset_index()
        static = ["iso_code", "location", "continent", "is_aggregate", "population"]
        g[static] = g[static].ffill().infer_objects()
        first = g.iloc[0]
        payload = {
            "iso": iso,
            "name": first["location"],
            # Rows are consecutive days, so a start date replaces a full date column.
            "start": f"{g['date'].iloc[0]:%Y-%m-%d}",
            **{k: _col(g[c], 0 if k in COUNT_KEYS else 2) for k, c in SERIES_COLS.items()},
            "waves": analysis.detect_waves(g["new_cases_smoothed"], g["date"]),
            "forecast": forecast.forecast_location(g),
        }
        dump(OUT / "series" / f"{iso}.json", payload)
        last = g.iloc[-1]
        locations.append({
            "iso": iso,
            "name": first["location"],
            "continent": None if pd.isna(first["continent"]) else first["continent"],
            "aggregate": bool(first["is_aggregate"]),
            "population": _clean(float(first["population"])) if pd.notna(first["population"]) else None,
            "total_cases": _clean(float(last["total_cases"])) if pd.notna(last["total_cases"]) else None,
            "total_deaths": _clean(float(last["total_deaths"])) if pd.notna(last["total_deaths"]) else None,
            "full_vax": _clean(float(last["people_fully_vaccinated_per_hundred"])) if pd.notna(last["people_fully_vaccinated_per_hundred"]) else None,
            "has_recovery": bool(g["jhu_recovered"].notna().any()),
        })
    return locations


def main() -> None:
    df = pd.read_parquet(ROOT / "data" / "processed" / "covid.parquet")
    print("[1/4] series + waves + forecasts (takes a minute)...")
    locations = export_series(df)
    dump(OUT / "meta.json", {
        "locations": locations,
        "date_min": f"{df['date'].min():%Y-%m-%d}",
        "date_max": f"{df['date'].max():%Y-%m-%d}",
        "recovery_cutoff": "2021-08-04",
        "sources": [
            {"name": "Our World in Data – COVID-19 dataset", "url": "https://github.com/owid/covid-19-data"},
            {"name": "Johns Hopkins CSSE – COVID-19 time series", "url": "https://github.com/CSSEGISandData/COVID-19"},
        ],
    })
    print("[2/4] KPIs + rankings")
    dump(OUT / "kpis.json", {"kpis": analysis.global_kpis(df), "rankings": analysis.rankings(df)})
    print("[3/4] vaccination impact")
    dump(OUT / "vaccination.json", analysis.vaccination_impact(df))
    print("[4/4] map frames")
    dump(OUT / "map.json", analysis.monthly_map_frames(df))
    size = sum(p.stat().st_size for p in OUT.rglob("*.json")) / 1e6
    print(f"[done] {len(locations)} locations exported to {OUT} ({size:.1f} MB)")


if __name__ == "__main__":
    main()
