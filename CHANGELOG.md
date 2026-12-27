# Change log

This project uses [semantic versioning](https://semver.org). Versions that start with 0 are drafts, so results, wording and links can still change.

- **Patch** (0.1.1): corrections that do not change the method.
- **Minor** (0.2.0): new data, features or changes to the method.
- **1.0.0**: the first version after an independent review of the method.

To make a release, change the version in `package.json` and `site/_variables.yml`, then add a section here. A test checks that they agree.

## [Unreleased]

### Added

- Groundwater level change at 53 boreholes, and recharge change for 558 groundwater areas in Great Britain, from eFLaG.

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
