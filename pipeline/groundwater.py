"""Groundwater level and recharge change from eFLaG (UKCEH and BGS, 2022).

Uses the same periods as rivers.py: a 1981-2010 baseline, 2020-2049 for 2035 and 2035-2064 for 2050.
Simulated levels begin in January 1982 from one shared starting value, so the baseline in practice is
December 1982 to November 2010, as for rivers. Recharge uses the same months so the two match.

Levels come from one model (AquiMod) at 54 boreholes, as a change in metres. A percentage would mean
nothing, because levels are heights above sea level. Recharge comes from one model (ZOODRM) for 558
groundwater bodies in Great Britain, as a percentage change. Each has 12 climate-model runs.
"""
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd

from common import BASELINE, WINDOWS, load_config, spread, write_json
from rivers import in_window, pct, ymd

RUNS = 12
# The station list puts this borehole in Suffolk, but its archive number (SE35/4) and its Environment
# Agency area (North East) put it in Yorkshire. It is left out until its position is confirmed.
UNPLACED = {"Castle Farm"}
SEASON_MONTHS = {"autumn": (9, 10, 11), "winter": (12, 1, 2)}


def level_metrics(v, month):
    return {
        "low": np.nanpercentile(v, 10, axis=0),  # L90: the level exceeded 90% of the time
        "average": np.nanmean(v, axis=0),
        "high": np.nanpercentile(v, 90, axis=0),  # L10: used only to describe the usual range
    }


def recharge_metrics(v, month):
    out = {s: np.nanmean(v[np.isin(month, m)], axis=0) for s, m in SEASON_MONTHS.items()}
    out["annual"] = np.nanmean(v, axis=0)
    return out


def read_runs(path, column):
    """Site name, model years, months and one column of values for each climate-model run."""
    d = pd.read_csv(path)
    values = d.filter(regex=r"^RCM_?\d\d$").to_numpy(float)
    if values.shape[1] != RUNS:
        raise ValueError(f"{path}: expected {RUNS} climate runs, found {values.shape[1]}")
    dates = d["Date"].str.slice(0, 10)
    if "/" in dates.iloc[0]:  # AquiMod files write day/month/year
        dates = dates.str.replace(r"(\d+)/(\d+)/(\d+)", r"\3-\2-\1", regex=True)
    year, month = ymd(dates)
    return d[column].iloc[0].strip(), year, month, values


def periods(year, month, values, metrics):
    """The metrics in the baseline and in each future window."""
    span = (BASELINE[0] + 2, BASELINE[1])  # first complete December-to-November year of levels
    out = {}
    for key, window in {"baseline": span, **WINDOWS}.items():
        m = in_window(year, month, window)
        out[key] = metrics(values[m], month[m])
    return out


def borehole(path):
    name, *series = read_runs(path, "Borehole")
    p = periods(*series, level_metrics)
    base = p.pop("baseline")
    level = {w: {k: spread(p[w][k] - base[k], 2) for k in ("low", "average")} for w in p}
    return name, {"swing": round(float(np.median(base["high"] - base["low"])), 1), "level": level}


def body(path):
    name, *series = read_runs(path, "GWB_Name")
    p = periods(*series, recharge_metrics)
    base = p.pop("baseline")
    return name, {
        "mm": round(float(np.median(base["annual"])) * 360),  # the model year has 360 days
        "recharge": {w: {k: spread(pct(p[w][k], base[k])) for k in base} for w in p},
    }


def run_all(fn, folder):
    files = sorted(Path(folder).glob("*.csv"))
    with ProcessPoolExecutor() as ex:
        return dict(ex.map(fn, files, chunksize=2))


def key(name):
    """File contents and the station list differ in spaces and punctuation."""
    return "".join(c for c in str(name).lower() if c.isalnum())


def join(meta, column, results):
    """Pairs each row of the station list with its results. Every row and every file must be used."""
    by_key = {key(n): r for n, r in results.items()}
    # Two pairs of groundwater bodies share a name. The files number the second one "1". Recharge is a
    # mean over 4 km2 model cells, and the fractions show that the numbered file is the smaller body.
    if "MODEL AREA" in meta:
        meta = meta.sort_values("MODEL AREA", ascending=False, kind="stable")
    repeats = meta.groupby(meta[column].map(key)).cumcount()
    wanted = [key(n) + (str(i) if i else "") for n, i in zip(meta[column], repeats)]
    if len(by_key) != len(results) or sorted(wanted) != sorted(by_key):
        raise ValueError(f"{column}: names do not match: {sorted(set(wanted) ^ set(by_key))}")
    pairs = sorted(zip(meta.index, wanted))  # back to the order of the station list
    return [(meta.loc[i], by_key[k]) for i, k in pairs]


def main():
    cfg = load_config()
    from pyproj import Transformer
    to_ll = Transformer.from_crs(27700, 4326, always_xy=True)

    def sheet(name):
        d = pd.read_excel(cfg["eflag_metadata"], sheet_name=name)
        return d.rename(columns=lambda c: str(c).strip())

    def position(row):
        lon, lat = to_ll.transform(float(row["EASTING"]), float(row["NORTHING"]))
        return {"lon": round(lon, 4), "lat": round(lat, 4)}

    boreholes = [
        {"name": str(r["BOREHOLE"]).strip(), "aquifer": str(r["AQUIFER"]).strip(),
         "nse": round(float(r["NSE"]), 2), **position(r), **res}
        for r, res in join(sheet(cfg["eflag_levels_sheet"]), "BOREHOLE", run_all(borehole, cfg["eflag_levels_dir"]))
        if str(r["BOREHOLE"]).strip() not in UNPLACED
    ]
    bodies = [
        {"name": str(r["NAME"]).strip().rstrip("."), "area": round(float(r["SHAPE AREA"]) / 1e6, 1), **position(r), **res}
        for r, res in join(sheet(cfg["eflag_recharge_sheet"]), "NAME", run_all(body, cfg["eflag_recharge_dir"]))
    ]
    write_json("groundwater.json", {"boreholes": boreholes, "bodies": bodies})
    print(len(boreholes), "boreholes,", len(bodies), "groundwater bodies")


if __name__ == "__main__":
    sys.exit(main())
