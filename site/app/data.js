/** Loading the site's data files. */

/** @import { ClimateData, IndexedPlace, SiteData, Source } from "./types.js" */

/**
 * The files are checked by `tests/unit/data-files.test.mjs`, not here, so the result is untyped.
 * @param {string} file
 * @returns {Promise<any>}
 */
async function loadJson(file) {
  const response = await fetch(`data/${file}`);
  if (!response.ok) throw new Error(`Could not load ${file}: HTTP ${response.status}`);
  return response.json();
}

/**
 * `places.json` lists each place as a row of values to keep the file small. Its `fields` give the
 * order.
 *
 * @param {{ fields: string[], places: unknown[][] }} file
 * @returns {IndexedPlace[]}
 */
export function unpackPlaces({ fields, places }) {
  return places.map(
    (row) =>
      /** @type {IndexedPlace} */ (
        Object.fromEntries(fields.map((field, index) => [field, row[index]]))
      ),
  );
}

/**
 * Everything the page needs before it can show a result.
 * @returns {Promise<SiteData>}
 */
export async function loadSiteData() {
  const [england, rivers, groundwater, zones, land, regions, advice, places, sources] =
    await Promise.all(
      [
        "england.json",
        "rivers.json",
        "groundwater.json",
        "zones.geojson",
        "land.geojson",
        "regions.json",
        "advice.json",
        "places.json",
        "sources.json",
      ].map(loadJson),
    );
  return {
    england,
    zones,
    land,
    regions,
    advice,
    gauges: rivers.stations,
    groundwater,
    places: unpackPlaces(places),
    sources: Object.fromEntries(sources.map((/** @type {Source} */ source) => [source.id, source])),
  };
}

/** @type {Promise<ClimateData> | undefined} */
let climate;

/** Climate squares, which only the detailed view needs. A failed load can be tried again. */
export function loadClimate() {
  climate ??= loadJson("climate.json").catch((error) => {
    climate = undefined;
    throw error;
  });
  return climate;
}
