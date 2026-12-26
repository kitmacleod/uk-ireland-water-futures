# Data pipeline

Downloads go in `raw/`, which is not committed. `paths.yaml` says what each file should be called.

| Script | Reads | Writes |
|---|---|---|
| `england.py` | Environment Agency workbook | `england.json` |
| `rivers.py` | eFLaG station files (`{model}_simrcm_{station}.csv`, `ukcp18_simrcm_{station}.csv`) | `rivers.json` |
| `climate.py` | CHESS-SCAPE bias-corrected 20-year `pr` and `tas` files | `climate.json` |
| `geography.py` | Zone boundaries, Natural Earth, GeoNames | `zones.geojson`, `land.geojson`, `places.json` |
| `regions.py` | `data/regions.yaml`, `data/sources.yaml`, Study Area M report | `regions.json`, `sources.json` |
| `pages.py` | `data/*.yaml` | `site/_generated/` |

```sh
pip install -r pipeline/requirements.txt    # also needs pdftotext (poppler) and "npm install"
cd <repository>
for s in england rivers climate geography regions pages; do python pipeline/$s.py; done
npm test
```

Run `england.py` before `geography.py`, which uses its zone names.

## Adding a dataset

1. Add it to `data/sources.yaml` with `status: planned`.
2. For a published table or a country summary, add a block to `data/regions.yaml`. No code is needed.
3. For a new type of data, add a script here that writes one file to `site/data/`, then load it in `site/app/data.js` and describe it in `site/app/types.d.ts`.
4. Add a test that checks one total or value printed in the source.
5. Set `status: used`, then run `regions.py` and `pages.py`.
