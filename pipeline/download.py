"""Downloads the source files that the pipeline reads, into the folder named in paths.yaml.

    python pipeline/download.py              everything that can be fetched automatically
    python pipeline/download.py zones places  only the parts named

Files that already exist are kept. The Environment Agency workbook has to be downloaded by hand from
its catalogue page, which is linked in data/sources.yaml. When it is in place, "python
pipeline/download.py check" compares the small files with the checksums of the ones used here.
"""
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from climate import RCPS, RUNS, SLICES
from common import ROOT, load_config
from rivers import MODELS

EFLAG_ID = "1bb90673-ad37-4679-90b9-0126109639a9"
EFLAG = f"https://catalogue.ceh.ac.uk/datastore/eidchub/{EFLAG_ID}"
EFLAG_DOCUMENTS = f"https://data-package.ceh.ac.uk/sd/{EFLAG_ID}.zip"
CHESS = "https://dap.ceda.ac.uk/badc/deposited2021/chess-scape/data"
ZONES = ("https://environment.data.gov.uk/spatialdata/water-resource-zones/ogc/features/v1"
         "/collections/Water_Resource_Zones/items?f=application/geo%2Bjson&limit=1000")
STUDY_AREA_M = ("https://www.water.ie/sites/default/files/docs/projects/strategic-plans/national-water-resources"
                "/rwrp/2023/fRWRP-SE-Appendix-3-Study-Area-M-Technical-Report.pdf")
# Copies of Natural Earth 1:10m and GeoNames (places over 1,000 people) with fixed version numbers.
NATURAL_EARTH = "https://registry.npmjs.org/@fuzzysaj/nat-earth-geojson-cache/-/nat-earth-geojson-cache-1.0.5.tgz"
GEONAMES = "all-the-cities@3.1.0"
# Always the current edition, which Ordnance Survey replaces every three months.
OS_OPEN_NAMES = "https://api.os.uk/downloads/v1/products/OpenNames/downloads?area=GB&format=CSV&redirect"
CHECKSUMS = ROOT / "pipeline" / "checksums.json"


def fetch(url):
    request = urllib.request.Request(url)
    if "ceda.ac.uk" in url and "CEDA_TOKEN" in os.environ:
        request.add_header("Authorization", f"Bearer {os.environ['CEDA_TOKEN']}")
    with urllib.request.urlopen(request, timeout=600) as response:
        return response.read()


def save(url, path):
    path = Path(path)
    if path.exists():
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(path.name + ".part")
    part.write_bytes(fetch(url))
    part.rename(path)
    print("saved", path.name)


def save_all(files):
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(lambda pair: save(*pair), files))


def zones(cfg):
    save(ZONES, cfg["zone_boundaries"])


def ireland(cfg):
    save(STUDY_AREA_M, cfg["ireland_study_area_m"])


def eflag_documents(cfg):
    metadata = Path(cfg["eflag_metadata"])
    if not metadata.exists():
        zipfile.ZipFile(io.BytesIO(fetch(EFLAG_DOCUMENTS))).extractall(metadata.parent.parent)


def eflag_files(folder, target):
    """Address and local path of every CSV file in one eFLaG folder."""
    listing = fetch(f"{EFLAG}/{folder}/").decode()
    names = sorted(set(re.findall(r'"([^"/]+\.csv)"', listing)))
    return [(f"{EFLAG}/{folder}/{name}", Path(target) / name) for name in names]


def eflag(cfg):
    eflag_documents(cfg)
    folders = [f"River_Flow/{m}/simrcm" for m in MODELS] + ["Meteorology/River_Flow_Sites/simrcm"]
    save_all([pair for folder in folders for pair in eflag_files(folder, cfg["eflag_dir"])])


def groundwater(cfg):
    """About 3.5 GB in 612 files."""
    eflag_documents(cfg)
    save_all(eflag_files("Groundwater/AquiMod/simrcm", cfg["eflag_levels_dir"])
             + eflag_files("Groundwater/ZOODRM/simrcm", cfg["eflag_recharge_dir"]))


def chess(cfg):
    """About 160 files. If CEDA asks you to sign in, set CEDA_TOKEN to an access token from your account."""
    files = []
    for rcp in RCPS:
        for run in RUNS:
            for var in ("pr", "tas"):
                for span in sorted({s for spans in SLICES.values() for s in spans}):
                    name = f"chess-scape_rcp{rcp}_bias-corrected_{run}_{var}_uk_1km_timeslice_{span}.nc"
                    files.append((f"{CHESS}/rcp{rcp}_bias-corrected/{run}/timeslice/{var}/{name}",
                                  Path(cfg["chess_dir"]) / name))
    save_all(files)


def outlines(cfg):
    path = Path(cfg["admin1"])
    if path.exists():
        return
    import gzip
    with tarfile.open(fileobj=io.BytesIO(fetch(NATURAL_EARTH))) as archive:
        packed = archive.extractfile("package/data/ne_10m_admin_1_states_provinces.json.gz").read()
    world = json.loads(gzip.decompress(packed))
    wanted = [f for f in world["features"] if f["properties"]["iso_a2"] in ("GB", "IE")]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"type": "FeatureCollection", "features": wanted}))
    print("saved", path.name, len(wanted), "areas")


def places(cfg):
    save(OS_OPEN_NAMES, cfg["os_open_names"])
    path = Path(cfg["places"])
    if path.exists():
        return
    script = """
      const nations = { ENG: "England", SCT: "Scotland", WLS: "Wales", NIR: "Northern Ireland" };
      const rows = require("all-the-cities")
        .filter((c) => c.country === "GB" || c.country === "IE")
        .map((c) => ({ name: c.name, nation: c.country === "IE" ? "Ireland" : nations[c.adminCode],
          muni: c.muni, pop: c.population, code: c.featureCode,
          lon: c.loc.coordinates[0], lat: c.loc.coordinates[1] }));
      process.stdout.write(JSON.stringify(rows));
    """
    with tempfile.TemporaryDirectory() as folder:
        npm = shutil.which("npm")
        subprocess.run([npm, "install", "--no-audit", "--no-fund", "--silent", "--prefix", folder, GEONAMES], check=True)
        out = subprocess.run(["node", "-e", script], cwd=folder, check=True, capture_output=True, text=True).stdout
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(out)
    print("saved", path.name, len(json.loads(out)), "places")


def check(cfg):
    """Compare files with the ones used for the published version. A difference can be a newer edition."""
    expected = json.loads(CHECKSUMS.read_text())
    for key, checksum in expected.items():
        path = Path(cfg[key])
        if not path.exists():
            print("missing  ", key, path)
            continue
        same = hashlib.sha256(path.read_bytes()).hexdigest() == checksum
        print("same     " if same else "different", key, path)


PARTS = {f.__name__: f for f in (zones, ireland, outlines, places, eflag, groundwater, chess, check)}


def main():
    cfg = load_config()
    for name in sys.argv[1:] or PARTS:
        PARTS[name](cfg)


if __name__ == "__main__":
    main()
