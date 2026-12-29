# Change log

This project uses [semantic versioning](https://semver.org). Versions that start with 0 are drafts, so results, wording and links can still change.

- **Patch** (0.1.1): corrections that do not change the method.
- **Minor** (0.2.0): new data, features or changes to the method.
- **1.0.0**: the first version after an independent review of the method.

To make a release, change the version in `package.json` and `site/_variables.yml`, then add a section here. A test checks that they agree.

## [Unreleased]

### Added

- Dark mode. It follows the device setting, and "Light or dark" in the menu changes it.
- Preliminary river flow, rainfall and evaporation changes at 645 UK gauges, from the CANARI-LE hydro-SMILE (version 0), shown first and compared with eFLaG.
- More recent hydroclimate data listed on the "What this adds" page.
- An explanation of the projections that water companies use, including stochastic weather data.
- Groundwater level change at 53 boreholes, and recharge change for 558 groundwater areas in Great Britain, from eFLaG.
- "What this means for you": where each plan finds its water, how far it depends on people using less at home, what would be left if they did not, who has to act and what you can do.
- One or two sentences at the top of each English result that give the answer.
- 13,000 more cities, towns and villages in Great Britain, with council areas and Welsh and Gaelic names, from OS Open Names.
- Search suggestions for misspelt names, and a message for Irish Eircodes.
- A figure for 2025 next to each result, when the next plans are due, and links to each company's plan.
- Buttons that jump to each section, and a link to report a problem with a result.
- Downloads for all 99 zones and for river, groundwater and climate figures, with the source and licence on every row, and a data dictionary.
- Compared zones are kept in the link, and the browser's Back button returns to the last place.
- A list of [parked suggestions](docs/parked-suggestions.md), with the reason for each.

### Changed

- The explorer and its tests are written in TypeScript instead of JavaScript. The site works as before.
- On phones, the map comes straight after the options and above the results.
- Shorter text on every page. In the simple view, groundwater recharge is closed until you open it.
- Wide tables scroll inside their own box, so pages no longer scroll sideways on phones.
- Places that share a name now show where each one is, and the site asks which you meant.
- Results in Cardiff, Hereford and other places with their own published figures start with those figures.
- "Climate change" among the drivers is now "Climate change effect on supplies", with a note that it is the extra effect after 2025.
- Headings give the years that the figures cover, and what the changes are measured from.
- Long tables are closed until you open them, and units are written in full.

### Fixed

- The "people" comparison could give more people than live in the zone.
- Results outside England had 2035 or 2050 in the heading when their figures were for other years.
- St Ives in Cambridgeshire, and other towns missing from GeoNames, could not be found.

## [0.1.0] - 2026-12-27

First numbered draft.

### Added

- Search by place, postcode district or map for the UK and Ireland, with results for about 2035 and 2050.
- Supply and demand for 99 supply zones in England, and published summaries for Wales, Scotland, Northern Ireland and Ireland.
- River flow at 200 gauges, and climate under four emissions pathways for Great Britain.
- Simple and detailed views. The detailed view was first called "Expert view", and old links still work.
- A sentence on how to start, and a heading above each choice.
- A scale bar and north arrow on the map.
- A script that downloads the source data, with checksums, so that others can repeat the work.
- A methodology with a worked example, links to the code and steps to repeat it.
- Descriptions, a preview image and structured data for search engines and shared links.
- The MIT licence for the code and text.

### Changed

- The labels "Detailed" and "Summary" on results are now "Full forecast" and "Limited figures", so they are not confused with the views.
- The note that results are not predictions of supply cuts moved from the footer to the methodology.

### Fixed

- Places in the South Humber Bank zone, and map clicks on the Barepot zone, showed no result.
- Drivers that a company never published showed as 0.0. They now say "not given".
