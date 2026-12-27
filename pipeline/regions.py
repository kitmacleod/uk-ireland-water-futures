"""Turns the hand-checked YAML files into JSON for the site and reads the Study Area M table."""
import json
import re
import subprocess
from pathlib import Path

import yaml

from common import OUT, ROOT, load_config, write_json

ROW = re.compile(r"^\s*(?P<name>.*?)\s+(?P<code>3[34]00SC\d{4})\s+(?P<pop>[\d,]+)\s+(?P<rest>.*)$")


def study_area_m(pdf):
    """Table 2.3 of the Wexford and Wicklow technical report, converted from m3/day to Ml/day."""
    text = subprocess.run(["pdftotext", "-layout", pdf, "-"], capture_output=True, text=True, check=True).stdout
    text = text[text.index("Table 2.3 WRZ SDB"):]
    lines, zones = text[: text.index("2.3     Water Supply Reliability")].splitlines(), []
    for i, line in enumerate(lines):
        m = ROW.match(line)
        if not m and re.search(r"3[34]00SC\d{4}", line):
            m = ROW.match("? " + line.strip())  # name is split over the lines above and below
        if not m:
            continue
        name = m["name"].strip()
        if name in ("", "?"):
            name = f"{lines[i - 1].strip()} {lines[i + 1].strip()}"
        vals = [0.0 if v == "No Deficit" else abs(int(v.replace(",", ""))) / 1000
                for v in re.findall(r"No Deficit|-[\d,]+", m["rest"])]
        assert len(vals) == 6, line
        zones.append({"name": name.replace(" Public Supply", ""), "code": m["code"],
                      "population": int(m["pop"].replace(",", "")), "shortfall": [round(v, 3) for v in vals]})
    assert len(zones) == 26, len(zones)
    return zones


def main():
    d = yaml.safe_load((ROOT / "data" / "regions.yaml").read_text())
    report = Path(load_config()["ireland_study_area_m"])
    if report.exists():
        d["wexford_wicklow"]["zones"] = study_area_m(str(report))
    else:  # A change to the YAML alone does not need the report, so keep the zones already read from it.
        print("no Study Area M report found, so its zones are kept as they are")
        d["wexford_wicklow"]["zones"] = json.loads((OUT / "regions.json").read_text())["wexford_wicklow"]["zones"]
    sources = yaml.safe_load((ROOT / "data" / "sources.yaml").read_text())["sources"]
    write_json("regions.json", d)
    write_json("sources.json", sources)
    for z in d["wexford_wicklow"]["zones"]:
        print(z)


if __name__ == "__main__":
    main()
