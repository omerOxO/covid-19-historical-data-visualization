"""Analytics on the processed dataset: KPIs, rankings, wave detection, vaccination impact."""
import numpy as np
import pandas as pd
from scipy.signal import find_peaks

VAX_THRESHOLD = 50.0      # % fully vaccinated
IMPACT_WINDOW_DAYS = 180  # window on each side of the threshold crossing


def latest(df: pd.DataFrame) -> pd.DataFrame:
    """Last row per location (cumulative columns are forward-filled, so this is the final state)."""
    return df.sort_values("date").groupby("iso_code").tail(1).set_index("iso_code")


def global_kpis(df: pd.DataFrame) -> dict:
    world = df[df["iso_code"] == "OWID_WRL"].sort_values("date")
    last = world.iloc[-1]
    countries = df[~df["is_aggregate"]]
    peak = world.loc[world["new_cases_smoothed"].idxmax()]
    rec = countries.dropna(subset=["jhu_recovered"])
    rec_last = rec.sort_values("date").groupby("iso_code").tail(1)
    return {
        "as_of": f"{last['date']:%Y-%m-%d}",
        "total_cases": float(last["total_cases"]),
        "total_deaths": float(last["total_deaths"]),
        "cfr": float(last["total_deaths"] / last["total_cases"] * 100),
        "total_recovered": float(rec_last["jhu_recovered"].sum()),
        "recovered_as_of": f"{rec['date'].max():%Y-%m-%d}",
        "people_vaccinated_pct": float(last["people_vaccinated_per_hundred"]),
        "fully_vaccinated_pct": float(last["people_fully_vaccinated_per_hundred"]),
        "boosters_pct": float(last["total_boosters_per_hundred"]),
        "total_vaccinations": float(last["total_vaccinations"]),
        "countries": int(countries["iso_code"].nunique()),
        "peak_daily_cases": float(peak["new_cases_smoothed"]),
        "peak_date": f"{peak['date']:%Y-%m-%d}",
    }


def rankings(df: pd.DataFrame, n: int = 15) -> dict:
    last = latest(df[~df["is_aggregate"]])
    last = last[last["population"] > 1_000_000]  # avoid tiny-state outliers in per-capita ranks

    def top(col: str) -> list:
        rows = last.dropna(subset=[col]).nlargest(n, col)
        return [{"iso": iso, "name": r["location"], "value": float(r[col])} for iso, r in rows.iterrows()]

    return {
        "total_cases": top("total_cases"),
        "total_deaths": top("total_deaths"),
        "cases_per_million": top("total_cases_per_million"),
        "deaths_per_million": top("total_deaths_per_million"),
        "fully_vaccinated_pct": top("people_fully_vaccinated_per_hundred"),
    }


def detect_waves(series: pd.Series, dates: pd.Series) -> list:
    """Peaks of the 7-day average that stand out from their surroundings."""
    values = series.fillna(0).to_numpy()
    if values.max() <= 0:
        return []
    peaks, props = find_peaks(values, prominence=values.max() * 0.08, distance=60)
    return [
        {"date": f"{dates.iloc[i]:%Y-%m-%d}", "value": float(values[i]), "prominence": float(p)}
        for i, p in zip(peaks, props["prominences"])
    ]


def vaccination_impact(df: pd.DataFrame) -> dict:
    """Compare deaths per case before vs after each country crosses VAX_THRESHOLD % fully vaccinated."""
    countries = df[~df["is_aggregate"] & (df["population"] > 1_000_000)]
    rows = []
    for iso, g in countries.groupby("iso_code"):
        g = g.sort_values("date")
        crossed = g[g["people_fully_vaccinated_per_hundred"] >= VAX_THRESHOLD]
        if crossed.empty:
            continue
        t = crossed["date"].iloc[0]
        window = pd.Timedelta(days=IMPACT_WINDOW_DAYS)
        before = g[(g["date"] < t) & (g["date"] >= t - window)]
        after = g[(g["date"] >= t) & (g["date"] < t + window)]
        cb, db = before["new_cases"].sum(), before["new_deaths"].sum()
        ca, da = after["new_cases"].sum(), after["new_deaths"].sum()
        if cb < 1000 or ca < 1000:
            continue
        rows.append({
            "iso": iso, "name": g["location"].iloc[0], "continent": g["continent"].iloc[0],
            "crossed": f"{t:%Y-%m-%d}",
            "cfr_before": db / cb * 100, "cfr_after": da / ca * 100,
        })
    impact = pd.DataFrame(rows)

    last = latest(countries)
    scatter = last.dropna(subset=["people_fully_vaccinated_per_hundred", "total_deaths_per_million", "cfr"])
    corr_dpm = scatter["people_fully_vaccinated_per_hundred"].corr(scatter["total_deaths_per_million"], method="spearman")
    corr_cfr = scatter["people_fully_vaccinated_per_hundred"].corr(scatter["cfr"], method="spearman")

    return {
        "threshold": VAX_THRESHOLD,
        "window_days": IMPACT_WINDOW_DAYS,
        "countries": impact.round(4).to_dict("records"),
        "median_cfr_before": float(impact["cfr_before"].median()),
        "median_cfr_after": float(impact["cfr_after"].median()),
        "share_improved": float((impact["cfr_after"] < impact["cfr_before"]).mean()),
        "scatter": [
            {
                "iso": iso, "name": r["location"], "continent": r["continent"],
                "vax": float(r["people_fully_vaccinated_per_hundred"]),
                "cfr": float(r["cfr"]),
                "deaths_per_million": float(r["total_deaths_per_million"]),
                "population": float(r["population"]),
                "gdp": None if pd.isna(r["gdp_per_capita"]) else float(r["gdp_per_capita"]),
            }
            for iso, r in scatter.iterrows()
        ],
        "spearman_vax_vs_deaths_per_million": float(corr_dpm),
        "spearman_vax_vs_cfr": float(corr_cfr),
    }


def monthly_map_frames(df: pd.DataFrame) -> dict:
    """Month-end snapshot of key per-capita metrics for every country (for the animated map)."""
    countries = df[~df["is_aggregate"]].copy()
    countries["month"] = countries["date"].dt.to_period("M")
    snap = countries.sort_values("date").groupby(["iso_code", "month"]).tail(1)
    months = sorted(snap["month"].unique())
    metrics = {
        "cases_pm": "total_cases_per_million",
        "deaths_pm": "total_deaths_per_million",
        "new_cases_pm": "new_cases_smoothed_per_million",
        "vax": "people_fully_vaccinated_per_hundred",
    }
    isos = sorted(snap["iso_code"].unique())
    names = snap.groupby("iso_code")["location"].first()
    frames = {}
    for m in months:
        s = snap[snap["month"] == m].set_index("iso_code").reindex(isos)
        frames[str(m)] = {
            k: [None if pd.isna(v) else round(float(v), 2) for v in s[col]] for k, col in metrics.items()
        }
    return {"isos": isos, "names": [names[i] for i in isos], "months": [str(m) for m in months], "frames": frames}
