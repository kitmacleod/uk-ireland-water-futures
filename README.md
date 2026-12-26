# Water futures for the UK and Ireland

A website that shows how water supply and demand are projected to change for a chosen place, in about 2035 and 2050. It has a simple view for residents and an expert view for water professionals, both built from the same published figures.

- **Pages:** Quarto and plain JavaScript in `site/`. [How the JavaScript is organised](docs/javascript.md)
- **Data:** Python pipeline in `pipeline/`, results in `site/data/`
- **Sources:** every dataset is listed in `data/sources.yaml`
- **Decisions:** `site/decisions/`

## Preview and test

```sh
quarto preview site          # live preview
npm ci                       # installs the development tools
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

Each source has its own licence and credit line in `data/sources.yaml`. Leaflet (BSD 2-Clause) and Atkinson Hyperlegible Next (SIL Open Font Licence) are included with their licence files. No licence has been chosen for the code yet.
