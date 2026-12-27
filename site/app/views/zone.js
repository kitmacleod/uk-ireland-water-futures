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
import { sourceLine } from "./shared.js";

/** @import { Case, CaseFigures, SiteData, State, Zone, ZoneSupply } from "../types.js" */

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
export function zoneSection({ zone, zoneId }, state, data) {
  const { year, view } = state;
  const index = YEAR_INDEX[year];
  const { population, pcc, environment } = zone.baseline;
  // The figures for 2050 come from the last year of the plans, 2049–50.
  const planYear = formatPlanYear(data.england.years[index]);
  const changes = drivers(zone, year);
  const peopleNow = Math.round(population[0] * 10) * 100; // Thousands, to the nearest hundred people.
  const leavesMoreInRivers = (environment?.[index] ?? 0) < -NOTABLE_REDUCTION;

  return html`<section>
      <h3>Will there be enough water for homes and businesses?</h3>
      <div class="cases">${caseCard(zone, state, "baseline")}${caseCard(zone, state, "plan")}</div>
      <p class="how">
        Planned balance for an average day in a dry year, ${planYear}. “Water needed” is demand plus
        the company’s safety margin. A shortfall here is what a plan has to fix. It is not a
        forecast that taps will run dry.
      </p>
    </section>
    <section>
      <h3>What is driving the change?</h3>
      <ul class="facts">
        <li>
          <strong>${formatSigned(percentChange(population, index), 0)}%</strong> people living in
          this zone, from ${formatPeople(peopleNow)} in 2025
        </li>
        <li>
          <strong>${Math.round(pcc[0])} to ${Math.round(zone.plan.pcc[index])}</strong> litres each
          person uses a day, if the plan is delivered
        </li>
        <li>
          <strong>${formatSigned(percentChange(zone.plan.leakage, index), 0)}%</strong> leakage, if
          the plan is delivered
        </li>
      </ul>
      <h4>Effect on spare water from 2025 to ${year}, if nothing more is done</h4>
      ${driverBars(changes.items, changes.total)}
      ${
        leavesMoreInRivers &&
        html`<p class="how">
          Leaving more water in rivers means taking less from sensitive places. It counts as a loss
          to public supply and a gain for nature.
        </p>`
      }
      ${view === "detailed" && zoneDetail(zoneId, zone, state, data)}
      ${sourceLine(["ea_wrmp24"], data.sources)}
    </section>`;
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
  const comparison =
    outcome === "short" ? "people here would use at home." : "more people here could use at home.";
  return html`<div class="case ${outcome}">
    ${gaugeBoard(result, CASE_LABELS[whichCase])}
    <div>
      <h4>${CASE_LABELS[whichCase]}</h4>
      <p class="headline" data-headline="${whichCase}">${text}</p>
      <p>
        ${
          outcome !== "even" && people && `That is about what ${formatPeople(people)} ${comparison}`
        }
      </p>
    </div>
  </div>`;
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
      <button type="button" data-act="csv">Download all years as CSV</button>${
        !isCompared &&
        html`<button type="button" data-act="compare">Add this zone to the comparison</button>`
      }
    </p>
    ${comparisonTable(state, data)}`;
}

/**
 * @param {Zone} zone
 * @param {Case} whichCase
 * @param {number[]} years
 */
function componentTable(zone, whichCase, years) {
  const figures = zone[whichCase];
  return html`<div class="scroll">
    <table class="wf-grid">
      <caption>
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
  </div>`;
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
