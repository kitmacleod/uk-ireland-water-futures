"""Shared settings and helpers for the data pipeline."""
import json
import math
from pathlib import Path

import numpy as np
import yaml

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "site" / "data"
WINDOWS = {"2035": (2020, 2049), "2050": (2035, 2064)}
BASELINE = (1981, 2010)
SEASONS = {"summer": (6, 7, 8), "winter": (12, 1, 2)}


def load_config():
    """Paths to the downloaded source files: see pipeline/README.md."""
    cfg = yaml.safe_load((ROOT / "pipeline" / "paths.yaml").read_text())
    raw = Path(cfg.pop("raw")).expanduser()
    raw = raw if raw.is_absolute() else ROOT / raw
    return {k: (str(raw / v) if not k.endswith("_sheet") else v) for k, v in cfg.items()}


def num(x, digits=2):
    """A rounded JSON number, or None for blanks and non-numbers."""
    try:
        x = float(x)
    except (TypeError, ValueError):
        return None
    return round(x, digits) + 0.0 if math.isfinite(x) else None


def spread(values, digits=1):
    """Middle value with the 10th to 90th percentile range across model runs."""
    v = np.asarray(values, float)
    v = v[np.isfinite(v)]
    if not len(v):
        return None
    lo, mid, hi = np.percentile(v, [10, 50, 90])
    return {"lo": round(float(lo), digits), "mid": round(float(mid), digits),
            "hi": round(float(hi), digits), "n": int(len(v))}


def write_json(name, obj):
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / name).write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False))
