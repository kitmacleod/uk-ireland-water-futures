/** Supply and demand for a place with a full zone forecast. */

import { driverBars } from "../charts/driver-bars.js";
import { gaugeBoard } from "../charts/gauge-board.js";
import { formatCell, formatPeople, formatPlanYear, formatSigned } from "../format.js";
import { html } from "../html.js";
import {
  CASE_LABELS,
  YEAR_INDEX,
  balance,
  drivers,
  equivalentPeople,
  headline,
} from "../model/balance.js";
import { zoneMeaning } from "./meaning.js";
import { WRMP24_SOURCE, link, sourceLine } from "./shared.js";
import { SUPPLY_TERMS, terms } from "./terms.js";

/**
 * @import {
 *   Advice, Case, CaseFigures, Driver, SiteData, State, Year, Zone, ZoneSupply,
 * } from "../types.js"
 */
/** @typedef {Advice["zone_notes"][string]} ZoneNote */

/** Reductions smaller than this, in million litres a day, are not worth explaining. */
const NOTABLE_REDUCTION = 0.05;

/** Columns of the detailed table, as positions in the published series: every five years. */
const TABLE_YEARS = [0, 5, 10, 15, 20, 24];

/**
 * Rows of the detailed table.
 * @type {[keyof CaseFigures, string][]}
 */
const TABLE_ROWS = [
  ["supply", "Water available for use"],
  ["demand", "Demand (distribution input)"],
  ["household", "Homes"],
  ["nonhousehold", "Businesses and services"],
  ["leakage", "Leakage"],
  ["headroom", "Target headroom (safety margin)"],
  ["balance", "Supply demand balance"],
  ["climate", "Climate change effect on deployable output"],
  ["abstraction", "Confirmed abstraction reductions"],
  ["environment", "Environmental destination reductions"],
  ["pcc", "Average use per person (litres a day)"],
  ["population", "Population (thousands)"],
];

/**
 * Percentage change over a series, or zero where it starts from nothing.
 * @param {number[]} series
 * @param {number} index
 */
function percentChange(series, index) {
  return series[0] ? 100 * (series[index] / series[0] - 1) : 0;
}

/**
 * @param {ZoneSupply} supply
 * @param {State} state
 * @param {SiteData} data
 */
export function zoneSection(supply, state, data) {
  const { zone, zoneId } = supply;
  const { year, view } = state;
  const index = YEAR_INDEX[year];
  const { population, environment } = zone.baseline;
  // The figures for 2050 come from the last year of the plans, 2049–50.
  const planYear = formatPlanYear(data.england.years[index]);
  const changes = drivers(zone, year);
  const peopleNow = Math.round(population[0] * 10) * 100; // Thousands, to the nearest hundred people.
  const leavesMoreInRivers = (environment?.[index] ?? 0) < -NOTABLE_REDUCTION;

  return html`<section>
      <h3 id="supply" tabindex="-1">Will there be enough water for homes and businesses?</h3>
      <div class="cases">${caseCard(zone, state, "baseline")}${caseCard(zone, state, "plan")}</div>
      <p class="how">
        Planned balance for an average day in a dry year, ${planYear}. “Water needed” is demand plus
        the company’s safety margin. A shortfall here is what a plan has to fix. It is not a
        forecast that taps will run dry. The 2025 figures are also for a dry year in the plans, so
        they do not mean that the area is short of water today.
      </p>
      ${terms(SUPPLY_TERMS)}
    </section>
    ${zoneMeaning(supply, state, data)}
    <section>
      <h3 id="drivers" tabindex="-1">What is driving the change?</h3>
      <ul class="facts">
        <li>
          <strong>${formatSigned(percentChange(population, index), 0)}%</strong> people living in
          this zone, from ${formatPeople(peopleNow)} in 2025
        </li>
        <li>
          <strong>${Math.round(zone.plan.pcc[0])} to ${Math.round(zone.plan.pcc[index])}</strong>
          litres each person uses a day, if the plan is delivered
        </li>
        <li>
          <strong>${formatSigned(percentChange(zone.plan.leakage, index), 0)}%</strong> leakage, if
          the plan is delivered
        </li>
      </ul>
      <h4>Effect on spare water from 2025 to ${year}, if nothing more is done</h4>
      ${driverBars(changes.items, {
        caption: "Effect of each change on spare water",
        start: { label: "Balance in 2025", value: zone.baseline.balance[0] },
        end: { label: `Balance in ${year}`, value: zone.baseline.balance[index] },
      })}
      ${
        leavesMoreInRivers &&
        html`<p class="how">
          Leaving more water in rivers means taking less from sensitive places. It counts as a loss
          to public supply and a gain for nature.
        </p>`
      }
      ${otherSuppliesNote(changes.items, data.advice.zone_notes[zoneId])} ${climateNote(zone, year)}
      ${view === "detailed" && zoneDetail(zoneId, zone, state, data)}
      ${sourceLine([WRMP24_SOURCE], data.sources)}
    </section>`;
}

/**
 * What "Other changes to supplies" can contain.
 * @param {Driver[]} items
 * @param {ZoneNote | undefined} note
 */
function otherSuppliesNote(items, note) {
  const other = items.find(({ id }) => id === "supply")?.value ?? 0;
  if (Math.abs(other) < NOTABLE_REDUCTION) return null;
  return html`<p class="how">
    “Other changes to supplies” is everything else that alters the water available, such as sources
    opening or closing, and transfers to and from other areas.
    ${note && html`${note.text} Source: ${link(note.link)}.`}
  </p>`;
}

/**
 * Some companies publish a climate effect that shrinks or turns positive, which looks wrong
 * without a word of explanation.
 * @param {Zone} zone
 * @param {Year} year
 */
function climateNote({ baseline }, year) {
  const first = baseline.climate?.[0] ?? 0;
  const last = baseline.climate?.[YEAR_INDEX[year]] ?? 0;
  if (last - first < NOTABLE_REDUCTION) return null;
  return html`<p class="how">
    The climate change effect counts as a gain here because the company’s published figure goes from
    ${formatSigned(first)} in 2025 to ${formatSigned(last)} in ${year}. Its plan may count the
    effect elsewhere, so check it before relying on this figure.
  </p>`;
}

/**
 * The gauge board and headline for one case.
 * @param {Zone} zone
 * @param {State} state
 * @param {Case} whichCase
 */
function caseCard(zone, { year }, whichCase) {
  const result = balance(zone, year, whichCase);
  const { state: outcome, text } = headline(result);
  const people = equivalentPeople(zone, year, whichCase, result.value);
  const residents = zone[whichCase].population[YEAR_INDEX[year]] * 1000;
  const start = headline({ value: zone[whichCase].balance[0] }).text;
  return html`<div class="case ${outcome}">
    ${gaugeBoard(result, CASE_LABELS[whichCase])}
    <div>
      <h4>${CASE_LABELS[whichCase]}</h4>
      <p class="headline" data-headline="${whichCase}">${text}</p>
      <p>${people && comparePeople(outcome, people, residents)}</p>
      <p class="sub">In 2025: ${start.charAt(0).toLowerCase()}${start.slice(1)}</p>
    </div>
  </div>`;
}

/**
 * Put a volume in terms of people. A shortfall can be larger than all the use at home, because
 * businesses, leaks and the safety margin also need water.
 * @param {"even" | "short" | "spare"} outcome
 * @param {number} people
 * @param {number} residents
 */
function comparePeople(outcome, people, residents) {
  if (outcome === "even") return "";
  if (outcome === "spare") {
    return `That is about what ${formatPeople(people)} more people could use at home.`;
  }
  return people > residents
    ? "That is more than everyone in this zone would use at home."
    : `That is about what ${formatPeople(people)} people would use at home.`;
}

/**
 * @param {string} zoneId
 * @param {Zone} zone
 * @param {State} state
 * @param {SiteData} data
 */
function zoneDetail(zoneId, zone, state, data) {
  const { years } = data.england;
  const isCompared = state.compare.includes(zoneId);
  return html`<h4>Balance year by year, million litres a day</h4>
    <div id="balance-lines" class="lines"></div>
    <h4>Every component</h4>
    ${componentTable(zone, "baseline", years)}${componentTable(zone, "plan", years)}
    <p class="actions">
      <button type="button" data-act="csv" data-value="zone">Download this zone (CSV)</button
      ><button type="button" data-act="csv" data-value="all">Download all 99 zones (CSV)</button>${
        !isCompared &&
        html`<button type="button" data-act="compare">Add this zone to the comparison</button>`
      }
    </p>
    <p class="how">The <a href="data-dictionary.html">data dictionary</a> explains every column.</p>
    ${comparisonTable(state, data)}`;
}

/**
 * @param {Zone} zone
 * @param {Case} whichCase
 * @param {number[]} years
 */
function componentTable(zone, whichCase, years) {
  const figures = zone[whichCase];
  return html`<details id="table-${whichCase}">
    <summary>${CASE_LABELS[whichCase]}</summary>
    <div class="scroll">
      <table class="wf-grid">
        <caption class="sr-only">
          ${CASE_LABELS[whichCase]}
        </caption>
        <thead>
          <tr>
            <th scope="col">Million litres a day unless stated</th>
            ${TABLE_YEARS.map(
              (index) => html`<th scope="col" class="num">${formatPlanYear(years[index])}</th>`,
            )}
          </tr>
        </thead>
        <tbody>
          ${TABLE_ROWS.filter(([component]) => figures[component]).map(
            ([component, label]) =>
              html`<tr class="${component === "balance" && "strong"}">
                <th scope="row">${label}</th>
                ${TABLE_YEARS.map(
                  (index) => html`<td class="num">${formatCell(figures[component]?.[index])}</td>`,
                )}
              </tr>`,
          )}
        </tbody>
      </table>
    </div>
  </details>`;
}

/**
 * Zones that someone has chosen to compare.
 * @param {State} state
 * @param {SiteData} data
 */
function comparisonTable({ compare, year }, { england }) {
  if (!compare.length) return null;
  const rows = compare.map((id) => {
    const zone = england.zones[id];
    const baseline = balance(zone, year, "baseline");
    const plan = balance(zone, year, "plan");
    return html`<tr>
      <th scope="row">${zone.name}<br /><span class="sub">${zone.company}</span></th>
      <td class="num">${formatSigned(baseline.value)}</td>
      <td class="num">${formatSigned(baseline.percentOfNeed, 0)}%</td>
      <td class="num">${formatSigned(plan.value)}</td>
      <td class="num">${Math.round(zone.plan.pcc[YEAR_INDEX[year]])}</td>
      <td>
        <button
          type="button"
          data-act="uncompare"
          data-value="${id}"
          aria-label="Remove ${zone.name}"
        >
          Remove
        </button>
      </td>
    </tr>`;
  });
  return html`<h4 id="comparison" tabindex="-1">Your comparison, ${year}</h4>
    <div class="scroll">
      <table class="wf-grid">
        <thead>
          <tr>
            <th scope="col">Zone</th>
            <th scope="col" class="num">Balance, nothing more done</th>
            <th scope="col" class="num">As share of need</th>
            <th scope="col" class="num">Balance, plan delivered</th>
            <th scope="col" class="num">Litres per person, plan delivered</th>
            <td></td>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
    </div>
    <p class="how">Holds up to four zones. Find another place, then add it.</p>`;
}
