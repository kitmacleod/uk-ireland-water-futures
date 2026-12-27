/** The spreadsheet downloads. `site/data-dictionary.qmd` explains their columns. */

import { formatPlanYear } from "../format.js";
import { PROJECTIONS } from "../views/projections.js";

/**
 * @import {
 *   Borehole, ClimateCell, Gauge, GroundwaterBody, ProjectionId, Range, Source, Spread, YearKey, Zone,
 * } from "../types.js"
 */
/** @typedef {string | number | null} Cell */
/** @typedef {Record<string, Source>} Sources */

/** @type {{ key: "baseline" | "plan", label: string }[]} */
const CASES = [
  { key: "baseline", label: "nothing more is done" },
  { key: "plan", label: "plan delivered" },
];
const DEFAULT_UNIT = "million litres per day";
const OTHER_UNITS = new Map([
  ["pcc", "litres per person per day"],
  ["population", "thousand people"],
]);

/** @type {YearKey[]} */
const YEAR_KEYS = ["2035", "2050"];
const RIVER_WINDOWS = { baseline: "1981-2010", 2035: "2020-2049", 2050: "2035-2064" };
const CLIMATE_WINDOWS = { baseline: "1980-2010", 2035: "2020-2050", 2050: "2040-2060" };
const RUNS_RANGE = "10th to 90th percentile of model runs";
const CLIMATE_RANGE = "lowest to highest of 4 model runs, with the mean in the middle";
const CLIMATE_MEASURES = /** @type {const} */ ([
  ["rain_summer", "summer rainfall", "%"],
  ["rain_winter", "winter rainfall", "%"],
  ["temp_summer", "summer temperature", "degrees C"],
  ["temp_winter", "winter temperature", "degrees C"],
]);
const ENVIRONMENT_HEADER = [
  "dataset",
  "site",
  "pathway",
  "measure",
  "about_year",
  "baseline_period",
  "future_period",
  "unit_of_change",
  "low",
  "middle",
  "high",
  "range_meaning",
  "source",
  "licence",
];

/** @param {Cell} value */
function toCell(value) {
  return typeof value === "number" ? value : `"${String(value ?? "").replaceAll('"', '""')}"`;
}

/** @param {Cell[][]} rows */
function toCsv(rows) {
  return rows.map((row) => `${row.map(toCell).join(",")}\n`).join("");
}

/**
 * Who published a dataset, which edition, where, and its licence.
 * @param {Source} source
 */
function provenance({ publisher, name, edition, url, licence }) {
  return [`${publisher}: ${name} (${edition}). ${url}`, licence];
}

/**
 * One row for each zone, case and component, with one column for each year.
 * @param {Record<string, Zone>} zones By id.
 * @param {number[]} years
 * @param {Sources} sources
 */
export function zonesCsv(zones, years, sources) {
  const header = ["zone_id", "zone", "company", "case", "component", "unit", "source", "licence"];
  const credit = provenance(sources.ea_wrmp24);
  /** @type {Cell[][]} */
  const rows = [[...header, ...years.map((year) => formatPlanYear(year, "-"))]];
  for (const [zoneId, zone] of Object.entries(zones)) {
    for (const { key, label } of CASES) {
      for (const [component, series] of Object.entries(zone[key])) {
        const unit = OTHER_UNITS.get(component) ?? DEFAULT_UNIT;
        rows.push([zoneId, zone.name, zone.company, label, component, unit, ...credit, ...series]);
      }
    }
  }
  return toCsv(rows);
}

/**
 * Rows for one gauge, borehole or groundwater area, which has a group of ranges for each year.
 * @param {{ dataset: string, site: string, unit: string, pathway: string, source: Source }} about
 * @param {Record<YearKey, Record<string, Range>>} ranges
 * @param {Record<string, string>} labels Name to print for each measure.
 * @returns {Cell[][]}
 */
function rangeRows({ dataset, site, unit, pathway, source }, ranges, labels) {
  return YEAR_KEYS.flatMap((year) =>
    Object.entries(labels).map(([measure, label]) => {
      const { lo, mid, hi } = ranges[year][measure];
      const periods = [RIVER_WINDOWS.baseline, RIVER_WINDOWS[year]];
      const values = [lo, mid, hi];
      const start = [dataset, site, pathway, label, year];
      return [...start, ...periods, unit, ...values, RUNS_RANGE, ...provenance(source)];
    }),
  );
}

/**
 * @param {{ pathways: string[], cell: ClimateCell }} climate
 * @param {Source} source
 * @returns {Cell[][]}
 */
function climateRows({ pathways, cell }, source) {
  const site = `20 km square centred near ${cell.lat}, ${cell.lon}`;
  return YEAR_KEYS.flatMap((year) =>
    pathways.flatMap((pathway, index) =>
      CLIMATE_MEASURES.map(([measure, label, unit]) => {
        /** @type {Spread} */
        const values = cell[year][measure][index];
        const periods = [CLIMATE_WINDOWS.baseline, CLIMATE_WINDOWS[year]];
        const start = ["climate", site, pathway, label, year];
        return [...start, ...periods, unit, ...values, CLIMATE_RANGE, ...provenance(source)];
      }),
    ),
  );
}

/**
 * The river, groundwater and climate figures for a place, one row for each figure.
 * @param {{
 *   gauge: Gauge | null,
 *   borehole: Borehole | null,
 *   body: GroundwaterBody | null,
 *   climate: { pathways: string[], cell: ClimateCell } | null,
 * }} shown What the page shows, with `null` where the data does not reach.
 * @param {Sources} sources
 */
export function environmentCsv({ gauge, borehole, body, climate }, sources) {
  const seasons = { summer: "summer", winter: "winter" };
  /** @type {Cell[][]} */
  const rows = [ENVIRONMENT_HEADER];
  if (gauge) {
    const site = `${gauge.river} at ${gauge.name} (NRFA ${gauge.id})`;
    const flows = { q95: "Q95 low flow", ...seasons, annual: "annual" };
    for (const [id, { flow, rain }] of Object.entries(gauge.projections)) {
      const { pathway } = PROJECTIONS[/** @type {ProjectionId} */ (id)];
      const about = { site, unit: "%", pathway, source: sources[id] };
      rows.push(
        ...rangeRows({ ...about, dataset: "river flow" }, flow, flows),
        ...rangeRows({ ...about, dataset: "catchment rainfall" }, rain, seasons),
      );
    }
  }
  const eflag = { pathway: PROJECTIONS.eflag.pathway, source: sources.eflag_groundwater };
  if (borehole) {
    const about = { dataset: "groundwater level", site: borehole.name, unit: "m", ...eflag };
    rows.push(...rangeRows(about, borehole.level, { low: "L90 low level", average: "average" }));
  }
  if (body) {
    const about = { dataset: "groundwater recharge", site: body.name, unit: "%", ...eflag };
    const measures = { autumn: "autumn", winter: "winter", annual: "annual" };
    rows.push(...rangeRows(about, body.recharge, measures));
  }
  if (climate) rows.push(...climateRows(climate, sources.chess_scape));
  return toCsv(rows);
}
