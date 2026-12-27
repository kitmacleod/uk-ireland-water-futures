/** Puts together the results for a place. */

import { html } from "../html.js";
import { groundwaterSection } from "./groundwater.js";
import { riverSection } from "./rivers.js";
import { isUnnamed } from "./shared.js";
import { summarySection } from "./summary.js";
import { zoneSection } from "./zone.js";

/** @import { chooseGauges } from "./rivers.js" */
/** @import { Nation, Place, RegionData, SiteData, State, Supply } from "../types.js" */

/**
 * @param {Supply} supply
 * @param {ReturnType<typeof chooseGauges>} gauges
 * @param {State & { place: Place }} state
 * @param {SiteData} data
 */
export function resultsView(supply, gauges, state, data) {
  const placeName = isUnnamed(state.place) ? "The point you chose" : state.place.name;
  return html`<header class="place-head">
      <h2 id="place-name" tabindex="-1">${placeName} in about ${state.year}</h2>
      <p>${describeArea(supply)}</p>
      ${detailTag(supply)}
    </header>
    ${
      supply.kind === "zone"
        ? zoneSection(supply, state, data)
        : summarySection(supply, state, data)
    }
    ${riverSection(gauges, supply.nation, state, data)}
    ${groundwaterSection(supply.nation, state, data)} ${limitsSection(supply.nation, data.regions)}`;
}

/** @param {string} text */
export function notice(text) {
  return html`<p class="notice">${text}</p>`;
}

/** @param {Supply} supply */
function describeArea(supply) {
  const zone = supply.kind === "zone" ? supply.zone : supply.boundary;
  if (zone) return `${zone.name} supply zone, run by ${zone.company}`;
  return supply.county ? `County ${supply.county}, ${supply.nation}` : supply.nation;
}

/** @param {Supply} supply */
function detailTag({ kind }) {
  return kind === "zone"
    ? html`<span class="tag detailed">Full forecast for this supply zone</span>`
    : html`<span class="tag summary">Limited figures: no full forecast for this place</span>`;
}

/**
 * @param {Nation} nation
 * @param {RegionData} regions
 */
function limitsSection(nation, { nations }) {
  return html`<section class="gaps">
    <h3>What this cannot tell you</h3>
    <ul>
      ${nations[nation].limits.map((limit) => html`<li>${limit}</li>`)}
      <li>Homes on a private well, spring or borehole are not part of these supply figures.</li>
      <li>
        Water used by farming, industry and power stations with their own supply is not included.
      </li>
    </ul>
    <p><a href="countries.html">Compare what each country publishes</a></p>
  </section>`;
}
