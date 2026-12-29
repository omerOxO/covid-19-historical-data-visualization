"""30-day ARIMA forecast of the 7-day average of daily cases.

Two runs per location:
  * backtest  - train up to a historical cutoff, forecast 30 days, compare with what actually happened (MAPE)
  * projection - train on the most recent data and project 30 days past the end of the dataset

Fitting is done on log1p(cases) so the forecast and its interval stay positive.
"""
import warnings

import numpy as np
import pandas as pd
from statsmodels.tsa.arima.model import ARIMA

HORIZON = 30
TRAIN_DAYS = 180
ORDER = (2, 1, 2)
BACKTEST_CUTOFF = pd.Timestamp("2021-12-01")  # start of the Omicron wave: a hard, instructive test


def _fit_forecast(y: pd.Series) -> pd.DataFrame | None:
    y = y.dropna()
    if len(y) < 60 or y.sum() <= 0:
        return None
    logy = np.log1p(y.clip(lower=0).to_numpy())
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        try:
            res = ARIMA(logy, order=ORDER).fit()
        except Exception:
            return None
    fc = res.get_forecast(HORIZON)
    ci = fc.conf_int(alpha=0.2)  # 80% interval
    dates = pd.date_range(y.index[-1] + pd.Timedelta(days=1), periods=HORIZON)
    return pd.DataFrame({
        "date": dates,
        "mean": np.expm1(fc.predicted_mean).clip(min=0),
        "lo": np.expm1(ci[:, 0]).clip(min=0),
        "hi": np.expm1(ci[:, 1]).clip(min=0),
    })


def _pack(fc: pd.DataFrame) -> dict:
    return {
        "date": fc["date"].dt.strftime("%Y-%m-%d").tolist(),
        "mean": fc["mean"].round(1).tolist(),
        "lo": fc["lo"].round(1).tolist(),
        "hi": fc["hi"].round(1).tolist(),
    }


def forecast_location(g: pd.DataFrame) -> dict | None:
    """g: rows of one location sorted by date."""
    y = g.set_index("date")["new_cases_smoothed"]
    out = {"model": f"ARIMA{ORDER} on log1p(7-day avg cases)", "train_days": TRAIN_DAYS, "interval": "80%"}

    # The tail of the dataset is often all-zero (reporting stopped); project from the last active point.
    active = y[y > 0]
    if active.empty:
        return None
    end = active.index[-1]
    proj = _fit_forecast(y[:end].iloc[-TRAIN_DAYS:])
    if proj is not None:
        out["projection"] = _pack(proj)

    train = y[y.index < BACKTEST_CUTOFF].iloc[-TRAIN_DAYS:]
    bt = _fit_forecast(train)
    if bt is not None:
        actual = y.reindex(bt["date"])
        mask = actual > 0
        mape = float((abs(bt["mean"].values[mask] - actual.values[mask]) / actual.values[mask]).mean() * 100) if mask.any() else None
        out["backtest"] = {**_pack(bt), "actual": [None if pd.isna(v) else round(float(v), 1) for v in actual], "mape": mape}

    return out if ("projection" in out or "backtest" in out) else None
