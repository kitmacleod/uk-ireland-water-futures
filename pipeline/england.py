"""Zone-level supply and demand for England from the Environment Agency's collated WRMP24 workbook."""
import json

import pandas as pd
from pyxlsb import open_workbook

from common import load_config, num, write_json

# Workbook component number -> name used on the site.
COMPONENTS = {
    "50": "balance", "11": "supply", "45": "demand", "48": "headroom", "29": "leakage",
    "20": "pcc", "41": "population", "7.1": "climate", "7.2": "abstraction", "7.3": "environment",
    "7.5": "drought", "21": "unbilled", "22": "operational",
}
# Water delivered to homes and businesses, less the leakage from customers' own pipes that is
# already counted in total leakage. Homes + businesses + leakage + unbilled + operational = demand.
SPLITS = {"nonhousehold": (("12", "13"), ("23", "24")), "household": (("14", "15"), ("25", "26"))}
YEARS = [f"{y}-{(y + 1) % 100:02d}" for y in range(2025, 2050)]
CASES = {"baseline": ("tbl3a_WRZ", "BL"), "plan": ("tbl3c_WRZ", "FP")}
NAMES = {"SVTSGD": "Severn Trent Strategic Grid", "SVTNTT": "Nottinghamshire", "UUXSTG": "United Utilities Strategic",
         "TWSSWX": "Swindon and Oxfordshire (SWOX)", "VWPTDW": "Tidworth (Veolia Water Projects)",
         "SWSKTH": "Kent Thanet",
         "YWSGRD": "Yorkshire Grid", "YWSEST": "Yorkshire East"}


def sheet(wb, name):
    with wb.get_sheet(name) as sh:
        rows = [[c.v for c in r] for r in sh.rows()]
    h = next(i for i, r in enumerate(rows) if "2035-36" in r)
    d = pd.DataFrame(rows[h + 1:], columns=[str(x) for x in rows[h]])
    d = d[d["WRZID"].notna()]
    d["WRZID"] = d["WRZID"].astype(str).str.strip()
    # Two Affinity zones appear twice, with identical rows.
    return d.drop_duplicates(["WRZID", "WRMP24 reference"])


def case_table(d, suffix):
    d = d.assign(ref=d["WRMP24 reference"].astype(str).str.removesuffix(suffix))
    out = {}
    for zid, g in d.groupby("WRZID"):
        g = g.set_index("ref")[YEARS].apply(pd.to_numeric, errors="coerce")
        row = {name: [num(v) for v in g.loc[ref]] for ref, name in COMPONENTS.items() if ref in g.index}
        for name, (plus, minus) in SPLITS.items():
            row[name] = [num(v) for v in g.loc[list(plus)].sum(min_count=1) - g.loc[list(minus)].sum()]
        out[zid] = row
    return out


def main():
    cfg = load_config()
    wb = open_workbook(cfg["england_workbook"])
    tables, info = {}, {}
    for case, (name, suffix) in CASES.items():
        d = sheet(wb, name)
        tables[case] = case_table(d, suffix)
        for _, r in d.drop_duplicates("WRZID").iterrows():
            info[r["WRZID"]] = (str(r["WRZ Name"]).strip(), str(r["Water Company"]).strip())
    zones = {}
    for zid, (name, company) in sorted(info.items()):
        if tables["baseline"][zid]["balance"][10] is None:
            continue  # non-potable zones (South Humber Bank, Barepot) have no balance
        zones[zid] = {"name": NAMES.get(zid, name), "company": company,
                      "baseline": tables["baseline"][zid], "plan": tables["plan"][zid]}
    write_json("england.json", {"years": [int(y[:4]) for y in YEARS], "zones": zones})
    print(len(zones), "zones")


if __name__ == "__main__":
    main()
