# How the JavaScript is organised

The explorer is plain JavaScript in `site/app/`. Browsers load the modules as they are, so there is no build step and what you read is what runs. [Decision 10](../site/decisions/10-build-with-python-for-data-and-plain-javascript-fo.qmd) gives the reasons.

## Modules

| Module | Job | Touches the page? |
|---|---|---|
| `app.js` | Starts the explorer, holds the state, answers clicks and redraws | Yes |
| `search.js` | Search box and suggestions | Yes |
| `map.js`, `map-controls.js` | Leaflet map of the zones, its scale bar and north arrow | Yes |
| `dom.js` | Finding elements and writing markup | Yes |
| `data.js` | Loads the files in `site/data/` | No |
| `postcodes.js` | Asks postcodes.io for the centre of a district | No |
| `state.js` | Default state, and reading and writing the link | No |
| `downloads.js` | Collects the figures for the spreadsheets and saves them | Only to start a download |
| `model/` | Calculations: balance, how far a plan depends on people using less, matching a place to its figures, place search, CSV | No |
| `views/` | Turn figures into markup, one file for each section of the results | No |
| `charts/` | The four charts | Only `balance-lines.js` |
| `html.js`, `format.js` | Escaped templates, and number wording | No |
| `types.d.ts` | Describes the data files and the values passed between modules | No |

## What happens on a click

1. `app.js` changes `state`. Nothing else changes it.
2. `render()` writes the link, then asks `model/supply.js` which figures cover the place.
3. `views/results.js` turns them into markup, and `map.js` updates the map.
4. In the detailed view, the line chart is drawn and the climate file is loaded if it is not there yet.

The simple and detailed views call the same functions in `model/`, so they always show the same headline.

## Rules

- **Build markup only with the `html` template** and put it on the page only with `setHtml()`. Place names can come from a shared link, and the template escapes them. ESLint refuses `innerHTML` elsewhere.
- **Keep calculations in `model/`**, where tests can run them without a browser.
- **Describe types in JSDoc comments.** TypeScript checks them but produces no code.
- **Use 2049 for "2050".** The plans end in 2049–50, so `YEAR_INDEX` maps 2050 to the last year. Read a year from the data's `years` list, not from the button.
- **Keep blank figures blank.** `null` means the company published nothing. Show "not given", not 0.

## Checks

```sh
npm ci
npm run check       # formatting, linting, types and unit tests
npm run format      # fixes formatting
quarto render site && npm run test:site   # tests in a browser
```

GitHub runs all of these on every pull request, and before every publish.

## Common changes

- **A new section in the results:** add a file to `views/` and call it from `views/results.js`.
- **A new data file:** follow [the pipeline guide](../pipeline/README.md), load it in `data.js`, describe it in `types.d.ts` and test one printed total in `tests/unit/data-files.test.mjs`.
- **A new button:** give it `data-act`, then add a case to `onClick()` in `app.js`.
