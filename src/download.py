"""Download the raw public COVID-19 datasets into data/raw/."""
from pathlib import Path

import requests

RAW = Path(__file__).resolve().parents[1] / "data" / "raw"

SOURCES = {
    # Our World in Data: cases, deaths, vaccinations, tests, population (daily, per country)
    "owid-covid-data.csv": "https://covid.ourworldindata.org/data/owid-covid-data.csv",
    # Johns Hopkins CSSE: recovered cases (reporting ended Aug 2021)
    "jhu_recovered_global.csv": (
        "https://raw.githubusercontent.com/CSSEGISandData/COVID-19/master/"
        "csse_covid_19_data/csse_covid_19_time_series/time_series_covid19_recovered_global.csv"
    ),
    "jhu_confirmed_global.csv": (
        "https://raw.githubusercontent.com/CSSEGISandData/COVID-19/master/"
        "csse_covid_19_data/csse_covid_19_time_series/time_series_covid19_confirmed_global.csv"
    ),
}

# OWID moved the file; fall back to the GitHub copy if the primary URL fails.
FALLBACKS = {
    "owid-covid-data.csv": "https://raw.githubusercontent.com/owid/covid-19-data/master/public/data/owid-covid-data.csv",
}


def fetch(name: str, url: str) -> None:
    dest = RAW / name
    if dest.exists() and dest.stat().st_size > 0:
        print(f"[skip] {name} already downloaded")
        return
    print(f"[get ] {name} <- {url}")
    with requests.get(url, stream=True, timeout=120) as r:
        r.raise_for_status()
        tmp = dest.with_suffix(".part")
        with open(tmp, "wb") as f:
            for chunk in r.iter_content(1 << 20):
                f.write(chunk)
        tmp.replace(dest)
    print(f"[done] {name} ({dest.stat().st_size / 1e6:.1f} MB)")


def main() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    for name, url in SOURCES.items():
        try:
            fetch(name, url)
        except requests.RequestException as exc:
            if name not in FALLBACKS:
                raise
            print(f"[warn] {exc}; trying fallback")
            fetch(name, FALLBACKS[name])


if __name__ == "__main__":
    main()
