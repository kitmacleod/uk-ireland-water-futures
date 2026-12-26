"""Rainfall and temperature change from CHESS-SCAPE (UKCEH), averaged to 20 km squares.

CHESS-SCAPE publishes 20-year monthly means, not the 30-year windows used for rivers, so:
2035 is the mean of 2020-2040 and 2030-2050, 2050 is 2040-2060, and the baseline is the mean of
1980-2000 and 1990-2010. Every emissions pathway has the same four climate-model runs.
"""
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import xarray as xr
from pyproj import Transformer

from common import SEASONS, load_config, write_json

SLICES = {"baseline": ("19801201-20001130", "19901201-20101130"),
          "2035": ("20201201-20401130", "20301201-20501130"), "2050": ("20401201-20601130",)}
RCPS, RUNS, CELL = ("26", "45", "60", "85"), ("01", "04", "06", "15"), 20


def coarse(a):
    """Mean of each 20 x 20 km block, ignoring sea; blocks with under 40 land squares are dropped."""
    ny, nx = (a.shape[1] // CELL + 1) * CELL, (a.shape[2] // CELL + 1) * CELL
    p = np.full((a.shape[0], ny, nx), np.nan)
    p[:, : a.shape[1], : a.shape[2]] = a
    b = p.reshape(a.shape[0], ny // CELL, CELL, nx // CELL, CELL)
    n = np.isfinite(b[0]).sum(axis=(1, 3))
    with np.errstate(invalid="ignore"):
        s = np.nansum(b, axis=(2, 4)) / np.where(n >= 40, n, np.nan)
    return s


def run(args):
    folder, rcp, member = args
    out = {}
    for var in ("pr", "tas"):
        clim = {}
        for name, spans in SLICES.items():
            parts = []
            for span in spans:
                f = Path(folder) / f"chess-scape_rcp{rcp}_bias-corrected_{member}_{var}_uk_1km_timeslice_{span}.nc"
                with xr.open_dataset(f, decode_times=False) as ds:
                    a = ds[var].to_numpy().astype(float)
                a[(a < -1e6) | (a > 1e6)] = np.nan
                parts.append(coarse(a))
            clim[name] = np.mean(parts, axis=0)
        for w in ("2035", "2050"):
            for season, months in {**SEASONS, "annual": range(1, 13)}.items():
                i = [m - 1 for m in months]
                b, f = clim["baseline"][i].mean(axis=0), clim[w][i].mean(axis=0)
                out[(w, var, season)] = 100 * (f / b - 1) if var == "pr" else f - b
    return rcp, member, out


def main():
    cfg = load_config()
    jobs = [(cfg["chess_dir"], r, m) for r in RCPS for m in RUNS]
    with ProcessPoolExecutor() as ex:
        res = {(r, m): o for r, m, o in ex.map(run, jobs)}
    keys = [(v, s) for v in ("pr", "tas") for s in ("summer", "winter", "annual")]
    ref = res[("85", "01")][("2035", "pr", "annual")]
    tr = Transformer.from_crs(27700, 4326, always_xy=True)
    cells = []
    for j, i in zip(*np.where(np.isfinite(ref))):
        lon, lat = tr.transform((i + 0.5) * CELL * 1000, (j + 0.5) * CELL * 1000)
        d = {}
        for w in ("2035", "2050"):
            d[w] = {}
            for v, s in keys:
                rows = []
                for r in RCPS:
                    x = [float(res[(r, m)][(w, v, s)][j, i]) for m in RUNS]
                    rows.append([round(min(x), 1), round(float(np.mean(x)), 1), round(max(x), 1)])
                d[w][f"{'rain' if v == 'pr' else 'temp'}_{s}"] = rows
        cells.append({"lon": round(lon, 3), "lat": round(lat, 3), **d})
    write_json("climate.json", {"pathways": ["RCP2.6", "RCP4.5", "RCP6.0", "RCP8.5"],
                                "values": "[lowest, mean, highest] of four climate-model runs", "cells": cells})
    print(len(cells), "squares")


if __name__ == "__main__":
    main()
