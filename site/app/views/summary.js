/** Supply for a place where only wider summaries are published. */

import { formatWhole } from "../format.js";
import { html } from "../html.js";
import { isUnnamed, sourceLine } from "./shared.js";
import { SUPPLY_TERMS, terms } from "./terms.js";

/**
 * @import {
 *   IrishZone, RegionSummary, SiteData, State, StudyArea, SummarySupply, SummaryTable, Year,
 * } from "../types.js"
 */

/** Irish counties that have figures for single zones, from the Study Area M report. */
export const COUNTIES_WITH_ZONES = new Set(["Wexford", "Wicklow"]);
/** Zones with fewer people than this appear only in the detailed view. */
const SMALL_ZONE_PEOPLE = 1500;

/**
 * Explains where a plan's years do not match the chosen year.
 * @param {string} nation
 * @param {Year} year
 */
function yearNote(nation, year) {
  switch (nation) {
    case "Ireland":
      return year === 2050
        ? "Irish plans run to 2044. There is no 2050 figure, so 2044 is the closest."
        : "Irish plans run to 2044. Regional totals are published for 2019 and 2044, not 2035.";
    case "Northern Ireland":
      return "This plan stops in 2042, so there is no 2050 figure.";
    case "Scotland":
      return year === 2035
        ? "No national figure for 2035 was found, so the figures for now and 2050 are shown."
        : "";
    default:
      return "";
  }
}

/** @param {number} shortfall */
function formatShortfall(shortfall) {
  if (shortfall === 0) return "no shortfall";
  return shortfall < 0.01 ? "under 0.01" : shortfall.toFixed(2);
}

/**
 * @param {IrishZone} zone
 * @param {number} year
 * @param {StudyArea} studyArea
 */
function shortfallIn(zone, year, { years }) {
  return zone.shortfall[years.indexOf(year)];
}

/**
 * The zone that shares its name with the chosen town, if there is one.
 * @param {string} county
 * @param {string} placeName
 * @param {StudyArea} studyArea
 */
function findTownZone(county, placeName, { zones }) {
  if (!COUNTIES_WITH_ZONES.has(county)) return undefined;
  const town = placeName.toLowerCase();
  return zones.find(({ name }) => name.toLowerCase().split(" ")[0] === town);
}

/**
 * A headline for the place's own zone. It comes before the wider figures, so that nobody has to
 * find their area in a table first.
 *
 * @param {SummarySupply} supply
 * @param {string} placeName
 * @returns {string | null} `null` where the zone is not known.
 */
function ownHeadline({ regions: [{ own }], zoneId, boundary }, placeName) {
  const match = own?.find(
    ({ zones, towns }) => zones?.includes(zoneId ?? "") || towns?.includes(placeName),
  );
  if (match) return match.headline;
  return own && boundary
    ? `No forecast was found for the ${boundary.name} supply zone itself.`
    : null;
}

/**
 * @param {SummarySupply} supply
 * @param {State} state
 * @param {SiteData} data
 */
export function summarySection(supply, state, data) {
  const { nation, county, regions } = supply;
  const [main, ...others] = regions;
  const studyArea = data.regions.wexford_wicklow;
  const placeName = state.place?.name ?? "";
  const townZone = findTownZone(county, placeName, studyArea);
  const own = townZone ? townHeadline(townZone, studyArea) : ownHeadline(supply, placeName);
  const article = / (region|zone)$/.test(main.name) ? "the " : "";

  return html`<section>
    <h3 id="supply" tabindex="-1">Will there be enough water for homes and businesses?</h3>
    ${own && html`<p class="headline" data-headline="own">${own}</p>`}
    <p class="${!own && "headline"}" data-headline="summary">${main.headline}</p>
    <p class="how">
      The ${own ? "second statement" : "statement above"} describes ${article}${main.name}, not
      ${isUnnamed(state.place) ? "this point" : placeName} alone. ${yearNote(nation, state.year)}
    </p>
    ${COUNTIES_WITH_ZONES.has(county) && studyAreaTable(studyArea, townZone, state, data)}
    ${
      main.table &&
      html`<h4>${main.name}</h4>
        ${summaryTable(main.table)}`
    }
    ${main.note && html`<p class="how">${main.note}</p>`} ${otherRegions(county, others)}
    ${terms(SUPPLY_TERMS)} ${sourceLine(main.sources, data.sources)}
  </section>`;
}

/**
 * @param {string} county
 * @param {RegionSummary[]} regions Other planning regions that cover part of the county.
 */
function otherRegions(county, regions) {
  if (!regions.length) return null;
  return html`<p class="how">
    Some parts of County ${county} are planned in the
    ${regions.map(({ name }) => name).join(" and the ")}.
  </p>`;
}

/**
 * @param {IrishZone} zone
 * @param {StudyArea} studyArea
 */
function townHeadline(zone, studyArea) {
  const in2035 = shortfallIn(zone, 2035, studyArea);
  const in2044 = shortfallIn(zone, 2044, studyArea);
  const result = in2035
    ? `would be ${formatShortfall(in2035)} million litres a day short in 2035 and ${formatShortfall(in2044)} in 2044`
    : "has no shortfall forecast in 2035 or 2044";
  return `The ${zone.name} supply zone ${result}, in a peak period of a dry year, if nothing more is done.`;
}

/** @param {SummaryTable} table */
function summaryTable({ columns, rows }) {
  /** @param {string | number | null} value */
  const cell = (value) => {
    if (value === null) return "not given";
    return typeof value === "number" ? formatWhole(value) : value;
  };
  return html`<div class="scroll">
    <table class="wf-grid">
      <thead>
        <tr>
          ${columns.map(
            (column, index) => html`<th scope="col" class="${index > 0 && "num"}">${column}</th>`,
          )}
        </tr>
      </thead>
      <tbody>
        ${rows.map(
          ([label, ...values]) =>
            html`<tr>
              <th scope="row">${label}</th>
              ${values.map((value) => html`<td class="num">${cell(value)}</td>`)}
            </tr>`,
        )}
      </tbody>
    </table>
  </div>`;
}

/**
 * Zones in Wexford and south Wicklow, largest first.
 * @param {StudyArea} studyArea
 * @param {IrishZone | undefined} townZone
 * @param {State} state
 * @param {SiteData} data
 */
function studyAreaTable(studyArea, townZone, { view }, data) {
  const zones = studyArea.zones
    .filter(
      (zone) => view === "detailed" || zone.population > SMALL_ZONE_PEOPLE || zone === townZone,
    )
    .sort((a, b) => b.population - a.population);
  return html`<h4>Zones in Wexford and south Wicklow, peak period in a dry year</h4>
    <div class="scroll">
      <table class="wf-grid">
        <thead>
          <tr>
            <th scope="col">Zone</th>
            <th scope="col" class="num">People</th>
            <th scope="col" class="num">Short in 2035 (million litres a day)</th>
            <th scope="col" class="num">Short in 2044 (million litres a day)</th>
          </tr>
        </thead>
        <tbody>
          ${zones.map(
            (zone) =>
              html`<tr class="${zone === townZone && "strong"}">
                <th scope="row">${zone.name}</th>
                <td class="num">${formatWhole(zone.population)}</td>
                <td class="num">${formatShortfall(shortfallIn(zone, 2035, studyArea))}</td>
                <td class="num">${formatShortfall(shortfallIn(zone, 2044, studyArea))}</td>
              </tr>`,
          )}
        </tbody>
      </table>
    </div>
    ${sourceLine([studyArea.source], data.sources)}`;
}
