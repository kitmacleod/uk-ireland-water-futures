"""River-flow and catchment-climate change from eFLaG (UKCEH, 2022).

For each gauging station: percentage change from the 1981-2010 baseline to the 2035 window
(2020-2049) and the 2050 window (2035-2064), for every hydrological model and climate-model run.
Simulated flows begin in December 1982, so the baseline in practice is December 1982 to November 2010.
"""
import re
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd

from common import WINDOWS, BASELINE, SEASONS, write_json, spread, load_config

MODELS = ["GR4J", "GR6J", "PDM", "G2G"]


def ymd(dates):
    """Model calendar has 360 days (including 30 February), so split text rather than parse dates."""
    p = dates.str.split("-", expand=True).astype(int)
    return p[0].to_numpy(), p[1].to_numpy()


def in_window(year, month, window):
    """Water-model years run December to November; December counts towards the next year."""
    y = np.where(month == 12, year + 1, year)
    return (y >= window[0]) & (y <= window[1])


def flow_metrics(v, month):
    return {
        "q95": np.nanpercentile(v, 5, axis=0),  # flow exceeded 95% of the time
        "summer": np.nanmean(v[np.isin(month, SEASONS["summer"])], axis=0),
        "winter": np.nanmean(v[np.isin(month, SEASONS["winter"])], axis=0),
        "annual": np.nanmean(v, axis=0),
    }


def climate_metrics(v, month):
    return {
        "summer": np.nanmean(v[np.isin(month, SEASONS["summer"])], axis=0),
        "winter": np.nanmean(v[np.isin(month, SEASONS["winter"])], axis=0),
        "annual": np.nanmean(v, axis=0),
    }


def pct(future, base):
    with np.errstate(divide="ignore", invalid="ignore"):
        return np.where(base > 0, 100 * (future / base - 1), np.nan)


def changes(values, year, month, fn):
    base_mask = in_window(year, month, BASELINE)
    base = fn(values[base_mask], month[base_mask])
    out = {}
    for w, span in WINDOWS.items():
        m = in_window(year, month, span)
        fut = fn(values[m], month[m])
        out[w] = {k: pct(fut[k], base[k]) for k in base}
    return out


def station(args):
    sid, folder = args
    folder = Path(folder)
    flows, models = {w: {} for w in WINDOWS}, {}
    for model in MODELS:
        f = folder / f"{model}_simrcm_{sid}.csv"
        if not f.exists():
            continue
        d = pd.read_csv(f)
        y, m = ymd(d["Date"])
        c = changes(d.filter(like="RCM_").to_numpy(float), y, m, flow_metrics)
        models[model] = {w: {k: round(float(np.nanmedian(v)), 1) for k, v in c[w].items()} for w in c}
        for w in c:
            for k, v in c[w].items():
                flows[w].setdefault(k, []).append(v)
    out = {"flow": {w: {k: spread(np.concatenate(v)) for k, v in flows[w].items()} for w in flows},
           "models": models}
    f = folder / f"ukcp18_simrcm_{sid}.csv"
    if f.exists():
        d = pd.read_csv(f)
        y, m = d["year"].to_numpy(), d["month"].to_numpy()
        for name, prefix in (("rain", "precip"), ("pet", "PET_")):
            c = changes(d.filter(regex=f"^{prefix}").to_numpy(float), y, m, climate_metrics)
            out[name] = {w: {k: spread(v) for k, v in c[w].items()} for w in c}
    return sid, out


def main():
    cfg = load_config()
    meta = pd.read_excel(cfg["eflag_metadata"], sheet_name=cfg["eflag_sheet"])
    meta.columns = [str(c).strip() for c in meta.columns]
    from pyproj import Transformer
    to_ll = Transformer.from_crs(27700, 4326, always_xy=True)
    to_ll_ni = Transformer.from_crs(29903, 4326, always_xy=True)  # Irish grid, stations 201 000 and above
    ids = [int(s) for s in meta["STATION"]]
    with ProcessPoolExecutor() as ex:
        res = dict(ex.map(station, [(i, cfg["eflag_dir"]) for i in ids], chunksize=4))
    rows = []
    for _, r in meta.iterrows():
        sid = int(r["STATION"])
        tr = to_ll_ni if sid >= 200000 else to_ll
        lon, lat = tr.transform(float(r["EASTING"]), float(r["NORTHING"]))
        rows.append({"id": sid, "river": str(r["RIVER"]).strip(), "name": str(r["NAME"]).strip(),
                     "country": str(r["COUNTRY"]).strip(), "lon": round(lon, 4), "lat": round(lat, 4),
                     "area": round(float(r["AREA"]), 1), **res[sid]})
    write_json("rivers.json", {"stations": rows})
    print(len(rows), "stations")


if __name__ == "__main__":
    sys.exit(main())
