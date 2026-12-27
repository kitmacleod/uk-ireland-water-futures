# Parked suggestions

Ideas that are not on the site yet, with the reason for each. Most come from the user experience review of 27 December 2026, and the numbers are those in the review. A row marked "New" was added later. The other suggestions are in the [change log](../CHANGELOG.md).

When one is picked up, move it to an issue or a pull request and delete it here.

## Needs data or permission

| No. | Suggestion | What it needs |
|---|---|---|
| 18 | Show the critical period (a hot, dry week) next to the dry-year average | The critical-period sheets for the zones that have them, and a decision on how to show zones that do not. The site reads only the dry-year average now. |
| 22 | Choose the gauge by river catchment, not by straight-line distance | Catchment outlines that may be published on a website. The UKCEH hydrometric areas licence does not allow it, so UKCEH would have to give permission. Until then the page says that the nearest gauge may be on another river. |
| 10 | Explain "Other changes to supplies" for every zone | The reason, read from each company's plan. The page now explains the term everywhere, and gives the reason for the Yorkshire Grid zone only. Add others under `zone_notes` in `data/advice.yaml`. |
| 8 | Link to South West Water's plan | The address of its final 2024 plan, which could not be found. Its zones say to look on the company's website. |
| 8 | Show how far plans depend on lower use at home outside England | Zone tables for Wales, Scotland, Northern Ireland and Ireland. Welsh Water's planning tables would cover most of Wales. |
| 14 | Look up Irish Eircodes | Eircode data is sold under licence. The page asks for a town instead. |
| New | Storylines of drought, and newer river projections, by Wilson Chan and colleagues at UKCEH | Noted for future work. The sources still have to be confirmed. Likely ones are [storylines of the 2010–2012 drought](https://hess.copernicus.org/articles/26/1755/2022/hess-26-1755-2022.html) and the [CANARI-LE river flow dataset](https://egusphere.copernicus.org/preprints/2026/egusphere-2026-6090/egusphere-2026-6090.pdf), a preprint under review with [preliminary data](https://zenodo.org/records/22958664). |
| New | The [UKCP18 comparison](https://hydroprojections.ceh.ac.uk/comparisons/about/) of 14 hydrological models at up to 887 gauges, which is newer than eFLaG | Two data files, and confirmation that they may be published. |

## Large pieces of work

| No. | Suggestion | Why it waits |
|---|---|---|
| 13 | Town names on the map, and "Use my location" | The map has no background layer, so names need their own data, placement rules and testing at each zoom. Location needs a permission prompt and a privacy note. |
| 15 | Copy link, "cite this" and a report to print | The report needs its own layout. Browsers leave out background colours when printing, so the charts and the map key would lose their meaning. The address bar already holds a link to the exact view. |
