# Data pipeline

Run `download.py` first. It saves the source files in `raw/`, which is not committed. `paths.yaml` says what each file is called.

One file has to be downloaded by hand: the Environment Agency workbook, from [its catalogue page](https://www.data.gov.uk/dataset/water-resource-management-plan-supply-demand-balance-forecast-collated-data). Save it as `raw/ea.xlsb`. The climate files come from CEDA. If it asks you to sign in, create a free account and set `CEDA_TOKEN` to an access token.

| Script | Reads | Writes |
|---|---|---|
| `download.py` | The publishers' websites | `raw/` |
| `england.py` | Environment Agency workbook | `england.json` |
| `rivers.py` | eFLaG station files (`{model}_simrcm_{station}.csv`, `ukcp18_simrcm_{station}.csv`) | `rivers.json` |
| `canari.py read` | CANARI-LE hydro-SMILE archives on Zenodo, one file at a time (85 GB, about three hours) | `raw/canari/` |
| `canari.py` | `raw/canari/`, and gauge names from the National River Flow Archive | `canari.json` |
| `groundwater.py` | eFLaG borehole and groundwater body files (`AquiMod_simrcm_{borehole}.csv`, `zoodrm_simrcm_{body}.csv`) | `groundwater.json` |
| `climate.py` | CHESS-SCAPE bias-corrected 20-year `pr` and `tas` files | `climate.json` |
| `geography.py` | Zone boundaries, Natural Earth, GeoNames, OS Open Names | `zones.geojson`, `land.geojson`, `places.json` |
| `regions.py` | `data/regions.yaml`, `data/sources.yaml`, Study Area M report | `regions.json`, `sources.json` |
| `advice.py` | `data/advice.yaml` (company plans, advice on saving water, notes for single zones) | `advice.json` |
| `pages.py` | `data/*.yaml` | `site/_generated/` |

```sh
pip install -r pipeline/requirements.txt    # also needs pdftotext (poppler) and "npm install"
cd <repository>
python pipeline/download.py
python pipeline/canari.py read
for s in england rivers canari groundwater climate geography regions advice pages; do python pipeline/$s.py; done
npm test
```

`python pipeline/download.py check` compares key files with the ones used for the published version. If the sources have not changed, the rebuilt files in `site/data/` are identical to the committed ones.

Run `england.py` before `geography.py`, which uses its zone names.

## Adding a dataset

1. Add it to `data/sources.yaml` with `status: planned`.
2. For a published table or a country summary, add a block to `data/regions.yaml`. No code is needed.
3. For a new type of data, add a download step to `download.py` and a script here that writes one file to `site/data/`, then load it in `site/app/data.js` and describe it in `site/app/types.d.ts`.
4. Add a test that checks one total or value printed in the source.
5. Set `status: used`, then run `regions.py` and `pages.py`.
