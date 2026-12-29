# Water futures for the UK and Ireland

A Quarto website with an interactive explorer. `README.md` gives the overview.

## Write code in TypeScript

- All code for the explorer (`site/app/`) and its tests (`tests/`) is TypeScript. Do not add `.js` or `.mjs` files. The only exceptions are `eslint.config.js` and the copy of Leaflet in `site/vendor/`.
- `site/js/` is compiled from `site/app/` and is not in Git. Never edit it.
- Import with the `.ts` ending, and use `import type` for types.
- Put types in the code, not in JSDoc comments. Do not use `any`, `enum`, `namespace` or constructor parameter properties.
- Read `docs/typescript.md` before you change the explorer. It lists the modules and the other rules.
- The data pipeline (`pipeline/`) stays in Python.

## Check before you push

```sh
npm ci
npm run check                             # formatting, linting, types and unit tests
quarto render site && npm run test:site   # compiles the TypeScript, then tests in a browser
```

Merging to `main` publishes the site, so work on a branch and open a pull request.
