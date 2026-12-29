"""Clean and merge the raw datasets into data/processed/covid.parquet.

Output: one row per (iso_code, date) with cases, deaths, vaccinations,
recoveries and derived metrics. OWID aggregate rows (World, continents)
are kept and flagged with is_aggregate=True.
"""
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
PROCESSED = ROOT / "data" / "processed"

# JHU stopped publishing recoveries on this date.
RECOVERY_CUTOFF = pd.Timestamp("2021-08-04")

OWID_COLS = [
    "iso_code", "continent", "location", "date",
    "total_cases", "new_cases", "new_cases_smoothed",
    "total_deaths", "new_deaths", "new_deaths_smoothed",
    "total_cases_per_million", "new_cases_smoothed_per_million",
    "total_deaths_per_million", "new_deaths_smoothed_per_million",
    "people_vaccinated", "people_fully_vaccinated", "total_boosters",
    "total_vaccinations", "new_vaccinations_smoothed",
    "people_vaccinated_per_hundred", "people_fully_vaccinated_per_hundred",
    "total_boosters_per_hundred",
    "population", "gdp_per_capita", "median_age", "aged_65_older",
]

# JHU "Country/Region" -> OWID "location" where the names differ.
JHU_TO_OWID = {
    "US": "United States",
    "Korea, South": "South Korea",
    "Korea, North": "North Korea",
    "Taiwan*": "Taiwan",
    "Burma": "Myanmar",
    "Congo (Kinshasa)": "Democratic Republic of Congo",
    "Congo (Brazzaville)": "Congo",
    "Cabo Verde": "Cape Verde",
    "Timor-Leste": "East Timor",
    "Holy See": "Vatican",
    "West Bank and Gaza": "Palestine",
    "Micronesia": "Micronesia (country)",
}

# Cumulative columns that should never decrease or have gaps once started.
CUMULATIVE = [
    "total_cases", "total_deaths", "people_vaccinated",
    "people_fully_vaccinated", "total_boosters", "total_vaccinations",
    "people_vaccinated_per_hundred", "people_fully_vaccinated_per_hundred",
    "total_boosters_per_hundred", "total_cases_per_million", "total_deaths_per_million",
]


def load_owid() -> pd.DataFrame:
    df = pd.read_csv(RAW / "owid-covid-data.csv", usecols=OWID_COLS, parse_dates=["date"])
    df = df.dropna(subset=["iso_code"])
    # A few locations have the same (iso_code, date) split over two rows; keep the first non-null value per column.
    df = df.groupby(["iso_code", "date"], as_index=False, sort=False).first()
    # OWID_ codes are regions/income groups, except Kosovo and Northern Cyprus.
    df["is_aggregate"] = df["iso_code"].str.startswith("OWID_") & ~df["iso_code"].isin(["OWID_KOS", "OWID_CYN"])
    return df.sort_values(["iso_code", "date"]).reset_index(drop=True)


def load_jhu(filename: str, value_name: str) -> pd.DataFrame:
    """Wide JHU time series -> long (location, date, value), provinces summed."""
    wide = pd.read_csv(RAW / filename)
    wide = wide.drop(columns=["Province/State", "Lat", "Long"])
    wide["Country/Region"] = wide["Country/Region"].replace(JHU_TO_OWID)
    wide = wide.groupby("Country/Region").sum(numeric_only=True)
    long = wide.reset_index().melt(id_vars="Country/Region", var_name="date", value_name=value_name)
    long["date"] = pd.to_datetime(long["date"], format="%m/%d/%y")
    return long.rename(columns={"Country/Region": "location"})


def load_recoveries() -> pd.DataFrame:
    rec = load_jhu("jhu_recovered_global.csv", "jhu_recovered")
    conf = load_jhu("jhu_confirmed_global.csv", "jhu_confirmed")
    jhu = rec.merge(conf, on=["location", "date"], how="inner")
    jhu = jhu[jhu["date"] <= RECOVERY_CUTOFF]
    # Countries that never (meaningfully) reported recoveries carry no information,
    # e.g. the UK reported recovered counts below 1% of its cases.
    jhu = jhu.sort_values(["location", "date"])
    g = jhu.groupby("location")
    # Judge reporting once the epidemic is non-trivial (tiny early counts give misleading ratios).
    # Small countries that never reach that size are judged on their final ratio instead.
    rate = jhu["jhu_recovered"] / jhu["jhu_confirmed"].where(jhu["jhu_confirmed"] > 0)
    big = jhu["jhu_confirmed"] >= 10_000
    best = rate.where(big).groupby(jhu["location"]).transform("max")
    best = best.fillna(rate.groupby(jhu["location"]).transform("last"))
    reporting = (g["jhu_recovered"].transform("max") > 0) & (best >= 0.05)
    jhu = jhu[reporting].copy()
    # Some countries stopped reporting and JHU reset their recovered count to 0 (the US in Dec 2020);
    # blank everything after the series collapses below half of its running maximum.
    peak = jhu.groupby("location")["jhu_recovered"].cummax()
    stopped = (jhu["jhu_recovered"] < 0.5 * peak).groupby(jhu["location"]).cummax()
    jhu.loc[stopped, "jhu_recovered"] = np.nan
    return jhu


def clean(df: pd.DataFrame) -> pd.DataFrame:
    g = df.groupby("iso_code", group_keys=False)

    # Cumulative series: forward-fill gaps, then enforce monotonic non-decreasing.
    for col in CUMULATIVE:
        df[col] = g[col].ffill()
        df[col] = df.groupby("iso_code")[col].cummax()

    # Daily corrections occasionally produce negative values.
    for col in ["new_cases", "new_deaths", "new_cases_smoothed", "new_deaths_smoothed",
                "new_cases_smoothed_per_million", "new_deaths_smoothed_per_million",
                "new_vaccinations_smoothed"]:
        df[col] = df[col].clip(lower=0)
    return df


def derive(df: pd.DataFrame) -> pd.DataFrame:
    with np.errstate(divide="ignore", invalid="ignore"):
        df["cfr"] = np.where(df["total_cases"] > 0, df["total_deaths"] / df["total_cases"] * 100, np.nan)
        df["recovery_rate"] = np.where(
            df["jhu_confirmed"] > 0, df["jhu_recovered"] / df["jhu_confirmed"] * 100, np.nan
        )
    df["active_cases"] = (df["jhu_confirmed"] - df["jhu_recovered"] - df["total_deaths"]).clip(lower=0)
    df.loc[df["jhu_recovered"].isna(), "active_cases"] = np.nan

    # Week-over-week growth of the 7-day average.
    prev = df.groupby("iso_code")["new_cases_smoothed"].shift(7)
    df["growth_rate_7d"] = np.where(prev > 10, (df["new_cases_smoothed"] / prev - 1) * 100, np.nan)
    return df


def main() -> None:
    PROCESSED.mkdir(parents=True, exist_ok=True)
    owid = clean(load_owid())
    jhu = load_recoveries()

    unmatched = sorted(set(jhu["location"]) - set(owid["location"]))
    if unmatched:
        print(f"[warn] JHU countries without OWID match (dropped): {unmatched}")

    df = owid.merge(jhu, on=["location", "date"], how="left")
    df = derive(df)
    df.to_parquet(PROCESSED / "covid.parquet", index=False)

    countries = df.loc[~df["is_aggregate"], "iso_code"].nunique()
    print(f"[done] {len(df):,} rows, {countries} countries, "
          f"{df['date'].min():%Y-%m-%d} -> {df['date'].max():%Y-%m-%d}")
    print(f"       countries with recovery data: {df.dropna(subset=['jhu_recovered'])['iso_code'].nunique()}")


if __name__ == "__main__":
    main()
