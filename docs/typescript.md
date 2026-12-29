# How the TypeScript is organised

The explorer is written in TypeScript in `site/app/`. Browsers cannot run TypeScript, so `npm run build` checks it and writes JavaScript with the same file names to `site/js/`. Quarto runs that by itself at the start of every render and preview. `site/js/` is not kept in Git, so never edit it. [Decision 10](../site/decisions/10-build-with-python-for-data-and-plain-javascript-fo.qmd) gives the reasons.

## Modules

| Module | Job | Touches the page? |
|---|---|---|
| `app.ts` | Starts the explorer, holds the state, answers clicks and redraws | Yes |
| `search.ts` | Search box and suggestions | Yes |
| `map.ts`, `map-controls.ts` | Leaflet map of the zones, its scale bar and north arrow | Yes |
| `dom.ts` | Finding elements and writing markup | Yes |
| `data.ts` | Loads the files in `site/data/` | No |
| `postcodes.ts` | Asks postcodes.io for the centre of a district | No |
| `state.ts` | Default state, and reading and writing the link | No |
| `downloads.ts` | Collects the figures for the spreadsheets and saves them | Only to start a download |
| `model/` | Calculations: balance, how far a plan depends on people using less, matching a place to its figures, place search, CSV | No |
| `views/` | Turn figures into markup, one file for each section of the results | No |
| `charts/` | The four charts | Only `balance-lines.ts` |
| `html.ts`, `format.ts` | Escaped templates, and number wording | No |
| `types.ts` | Describes the data files and the values passed between modules | No |

## What happens on a click

1. `app.ts` changes `state`. Nothing else changes it.
2. `render()` writes the link, then asks `model/supply.ts` which figures cover the place.
3. `views/results.ts` turns them into markup, and `map.ts` updates the map.
4. In the detailed view, the line chart is drawn and the climate file is loaded if it is not there yet.

The simple and detailed views call the same functions in `model/`, so they always show the same headline.

## Rules

- **Build markup only with the `html` template** and put it on the page only with `setHtml()`. Place names can come from a shared link, and the template escapes them. ESLint refuses `innerHTML` elsewhere.
- **Keep calculations in `model/`**, where tests can run them without a browser.
- **Write new code in TypeScript**, tests included. Put types in the code, not in JSDoc comments, and use comments for what a type cannot say. Shared types go in `types.ts`.
- **Avoid `any`.** ESLint refuses it. Use `as` only where TypeScript cannot know the type, such as a value read from the page.
- **Import with the `.ts` ending** and use `import type` for types. The build changes the ending to `.js`.
- **Use only types that can be removed**, so no `enum`, `namespace` or constructor parameter properties. Node then runs the tests without a build.
- **Use 2049 for "2050".** The plans end in 2049–50, so `YEAR_INDEX` maps 2050 to the last year. Read a year from the data's `years` list, not from the button.
- **Keep blank figures blank.** `null` means the company published nothing. Show "not given", not 0.

## Checks

```sh
npm ci
npm run check       # formatting, linting, types and unit tests
npm run format      # fixes formatting
npm run build       # TypeScript to JavaScript. During a preview, run it after an edit, then reload the page
quarto render site && npm run test:site   # tests in a browser
```

GitHub runs all of these on every pull request, and before every publish.

## Common changes

- **A new section in the results:** add a file to `views/` and call it from `views/results.ts`.
- **A new data file:** follow [the pipeline guide](../pipeline/README.md), load it in `data.ts`, describe it in `types.ts` and test one printed total in `tests/unit/data-files.test.ts`.
- **A new button:** give it `data-act`, then add a case to `onClick()` in `app.ts`.
