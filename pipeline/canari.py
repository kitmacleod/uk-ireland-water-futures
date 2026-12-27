"""River-flow and catchment-climate change from the CANARI-LE hydro-SMILE (Chan and others, 2026).

For each gauging station: percentage change from the 1981-2010 baseline to the 2035 window
(2020-2049) and the 2050 window (2035-2064), for up to seven river models with 40 climate runs each.
The windows and measures are the ones used for eFLaG, in rivers.py.

    python pipeline/canari.py read    read the source archives (about 85 GB, two to three hours)
    python pipeline/canari.py         write site/data/canari.json from what has been read

The archives are too large to keep, so "read" takes one file at a time out of the published archives
and keeps only the changes, in the folder named in paths.yaml. If it stops, run it again and it
carries on. This is version 0 of the dataset, which its authors say is liable to change.
"""
import io
import json
import re
import struct
import sys
import time
import urllib.request
import zipfile
import zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd

from common import WINDOWS, load_config, spread, write_json
from rivers import changes, climate_metrics, flow_metrics

RECORD = "https://zenodo.org/api/records/22958664/files"
NRFA = "https://nrfaapps.ceh.ac.uk/nrfa/ws/station-info?format=json-object&fields=id,river,location,lat-long,catchment-area&station="
FLOW_FILE = re.compile(r"canari-le/(\w+)/\w+_(\d+)\.csv$")
CLIMATE_FILE = re.compile(r"bias-adjusted/(PRECIP|PET)/\w+_(\d+)\.csv$")
RUNS = 40
# A yearly flow that grows this much, in percent, means that the simulated river had all but dried up in
# the baseline, so a percentage change says nothing.
DRIED_UP = 1000
READERS = 6  # At once, to be considerate to the publisher.
ATTEMPTS = 5


class RemoteFile(io.RawIOBase):
    """Part of a file on a web server, read by asking for ranges of bytes."""

    def __init__(self, url, start=0, size=None):
        self.url, self.start, self.position = url, start, 0
        self.size = size if size is not None else self.total_size()

    def request(self, first, last):
        request = urllib.request.Request(self.url, headers={"Range": f"bytes={first}-{last}"})
        for attempt in range(ATTEMPTS):
            try:
                with urllib.request.urlopen(request, timeout=120) as response:
                    data = response.read()
                    if response.status != 206:
                        raise OSError("the server ignored the requested range")
                    return data, response.headers
            except OSError:
                if attempt == ATTEMPTS - 1:
                    raise
                time.sleep(5 * 2**attempt)

    def total_size(self):
        return int(self.request(0, 0)[1]["Content-Range"].split("/")[1])

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.position

    def seek(self, offset, whence=io.SEEK_SET):
        self.position = offset + {io.SEEK_SET: 0, io.SEEK_CUR: self.position, io.SEEK_END: self.size}[whence]
        return self.position

    def readinto(self, buffer):
        count = min(len(buffer), self.size - self.position)
        if count <= 0:
            return 0
        first = self.start + self.position
        data = self.request(first, first + count - 1)[0]
        buffer[: len(data)] = data
        self.position += len(data)
        return len(data)


def open_archive(remote):
    return zipfile.ZipFile(io.BufferedReader(remote, 1 << 20))


def flow_archive():
    return RemoteFile(f"{RECORD}/River_flows.zip/content")


def climate_archive():
    """The adjusted climate is a zip file stored, uncompressed, inside another."""
    url = f"{RECORD}/Meteorology.zip/content"
    outer = RemoteFile(url)
    entry = open_archive(outer).getinfo("bias_adjusted.zip")
    if entry.compress_type != zipfile.ZIP_STORED:
        raise ValueError("bias_adjusted.zip is no longer stored uncompressed")
    header = outer.request(entry.header_offset, entry.header_offset + 29)[0]
    name_length, extra_length = struct.unpack("<HH", header[26:30])
    return RemoteFile(url, entry.header_offset + 30 + name_length + extra_length, entry.file_size)


def read_member(remote, entry):
    """One file from an archive, fetched with a single request and checked against its CRC."""
    header = remote.request(remote.start + entry.header_offset, remote.start + entry.header_offset + 29)[0]
    first = remote.start + entry.header_offset + 30 + sum(struct.unpack("<HH", header[26:30]))
    packed = remote.request(first, first + entry.compress_size - 1)[0]
    data = zlib.decompress(packed, -zlib.MAX_WBITS) if entry.compress_type == zipfile.ZIP_DEFLATED else packed
    if len(data) != entry.file_size or zlib.crc32(data) != entry.CRC:
        raise ValueError(f"{entry.filename} arrived damaged")
    return data


def read_changes(raw, metrics):
    """Changes for every run, as {window: {measure: [40 values]}}."""
    table = pd.read_csv(io.BytesIO(raw))
    runs = table.filter(regex=r"^ENS_\d+$").to_numpy(float)
    if runs.shape[1] != RUNS:
        raise ValueError(f"expected {RUNS} runs, found {runs.shape[1]}")
    result = changes(runs, table["YYYY"].to_numpy(), table["MM"].to_numpy(), metrics)
    return {w: {k: [None if np.isnan(x) else round(float(x), 2) for x in v] for k, v in result[w].items()}
            for w in result}


def read_archive(remote, pattern, metrics, folder, first=()):
    """Read every matching file that has not been read yet. Stations in "first" are read first."""
    jobs = []
    for entry in open_archive(remote).infolist():
        match = pattern.search(entry.filename)
        if match:
            target = folder / f"{match[1]}_{match[2]}.json"
            if not target.exists():
                jobs.append((int(match[2]) not in first, int(match[2]), target.name, entry, target))

    def read(job):
        *_, entry, target = job
        result = read_changes(read_member(remote, entry), metrics)
        part = target.with_suffix(".part")
        part.write_text(json.dumps(result))
        part.rename(target)

    print(len(jobs), "files to read", flush=True)
    with ThreadPoolExecutor(READERS) as pool:
        for done, _ in enumerate(pool.map(read, sorted(jobs)), 1):
            if done % 50 == 0:
                print(done, "of", len(jobs), flush=True)


def stations(ids, path):
    """Names and positions from the National River Flow Archive."""
    rows = json.loads(path.read_text()) if path.exists() else []
    if not set(ids) <= {row["id"] for row in rows}:
        rows = []
        for start in range(0, len(ids), 100):
            batch = ",".join(map(str, ids[start : start + 100]))
            with urllib.request.urlopen(NRFA + batch, timeout=120) as response:
                rows += json.load(response)["data"]
        path.write_text(json.dumps(rows))
    return {row["id"]: row for row in rows}


def read(folder, first):
    folder.mkdir(parents=True, exist_ok=True)
    read_archive(flow_archive(), FLOW_FILE, flow_metrics, folder, first)
    read_archive(climate_archive(), CLIMATE_FILE, climate_metrics, folder, first)


def pooled(results):
    """Middle value and range across every run of every model."""
    return {w: {k: spread([np.nan if x is None else x for r in results for x in r[w][k]]) for k in results[0][w]}
            for w in WINDOWS}


def middle(result):
    return {w: {k: spread([np.nan if x is None else x for x in v])["mid"] for k, v in result[w].items()} for w in WINDOWS}


def dried_up(result):
    return any(x is None or x > DRIED_UP for w in result.values() for x in w["annual"])


def write(folder):
    flows, climate = {}, {}
    for path in sorted(folder.glob("*_*.json")):
        kind, station = path.stem.rsplit("_", 1)
        group = climate if kind in ("PRECIP", "PET") else flows
        result = json.loads(path.read_text())
        if group is flows and dried_up(result):
            print("left out:", kind, "at", station, "because its simulated river dries up in the baseline")
            continue
        group.setdefault(int(station), {})[kind] = result
    ids = sorted(i for i in flows if {"PRECIP", "PET"} <= set(climate.get(i, {})))
    about = stations(ids, folder / "stations.json")
    rows = []
    for i in ids:
        s = about[i]
        rows.append({"id": i, "river": s["river"], "name": s["location"],
                     "lon": round(s["lat-long"]["longitude"], 4), "lat": round(s["lat-long"]["latitude"], 4),
                     "area": round(s["catchment-area"], 1), "flow": pooled(list(flows[i].values())),
                     "models": {m: middle(r) for m, r in flows[i].items()},
                     "rain": pooled([climate[i]["PRECIP"]]), "pet": pooled([climate[i]["PET"]])})
    write_json("canari.json", {"stations": rows})
    print(len(rows), "stations")


def main():
    folder = Path(load_config()["canari_dir"])
    if sys.argv[1:2] == ["read"]:
        read(folder, {int(i) for i in sys.argv[2:]})
    else:
        write(folder)


if __name__ == "__main__":
    main()
