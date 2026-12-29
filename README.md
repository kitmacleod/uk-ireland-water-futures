# Water futures for the UK and Ireland

A website that shows how water supply and demand are projected to change for a chosen place, in about 2035 and 2050. It has a simple view for residents and a detailed view for water professionals, both built from the same published figures.

- **Pages:** Quarto and TypeScript in `site/`. [How the TypeScript is organised](docs/typescript.md)
- **Data:** Python pipeline in `pipeline/`, results in `site/data/`
- **Sources:** every dataset is listed in `data/sources.yaml`
- **Decisions:** `site/decisions/`
- **Ideas not done yet:** [parked suggestions](docs/parked-suggestions.md), with the reason for each

## Preview and test

```sh
npm ci                       # installs the development tools, needs Node.js 22.18 or later
quarto preview site          # live preview, which first turns the TypeScript into JavaScript
npm run check                # formatting, linting, types, data and calculation checks
quarto render site && npm run test:site   # browser checks, needs "npx playwright install chromium"
```

## Publish

`.github/workflows/site.yml` tests and builds the site on every push. It publishes the main branch once GitHub Pages is on:

1. Make the repository public, or use a GitHub plan that allows Pages on private repositories.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. In **Settings → Secrets and variables → Actions → Variables**, add `PUBLISH` with the value `true`.
4. Run the workflow again from the **Actions** tab.

If the repository is renamed, update the addresses in `site/_quarto.yml` and in the two pages that link to the code.

## Update or add data

The site builds from the committed files in `site/data/`, so the pipeline is needed only when a source changes. See [`pipeline/README.md`](pipeline/README.md).

## Licences

The code, tests and text written for this project are open source under the [MIT licence](LICENSE).

That licence does not cover material from other people, which keeps its own terms:

- **Data:** everything in `site/data/` comes from published sources, and so do the figures in `data/regions.yaml`. [`data/sources.yaml`](data/sources.yaml) gives the licence and credit line for each source. Check it before you reuse the data. The catalogue states no licence for the supply zone boundaries (`site/data/zones.geojson`).
- **Leaflet:** BSD 2-Clause, in `site/vendor/`.
- **Atkinson Hyperlegible Next:** SIL Open Font Licence, in `site/fonts/`.
