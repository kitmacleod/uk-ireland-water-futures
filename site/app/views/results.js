/** Puts together the results for a place. */

import { html } from "../html.js";
import { groundwaterSection } from "./groundwater.js";
import { riverSection } from "./rivers.js";
import { summaryMeaning, zoneInShort } from "./meaning.js";
import { isUnnamed, link } from "./shared.js";
import { COUNTIES_WITH_ZONES, summarySection } from "./summary.js";
import { zoneSection } from "./zone.js";

/** @import { chooseGauges } from "./rivers.js" */
/** @import { Nation, Place, RegionData, SiteData, State, SummarySupply, Supply } from "../types.js" */

const REPOSITORY = "https://github.com/kitmacleod/uk-ireland-water-futures";
const GUIDELINE = {
  text: "February 2028",
  url: "https://www.gov.uk/government/publications/water-resources-planning-guideline/water-resources-planning-guideline",
};

/** Sections to jump to. Each id is on a heading. */
const SECTIONS = [
  ["supply", "Enough water?"],
  ["meaning", "What it means for you"],
  ["drivers", "What is driving it"],
  ["rivers", "Rivers and climate"],
  ["groundwater", "Groundwater"],
  ["limits", "What is missing"],
];

/**
 * @param {Supply} supply
 * @param {ReturnType<typeof chooseGauges>} gauges
 * @param {State & { place: Place }} state
 * @param {SiteData} data
 */
export function resultsView(supply, gauges, state, data) {
  const placeName = isUnnamed(state.place) ? "The point you chose" : state.place.name;
  const isZone = supply.kind === "zone";
  return html`<header class="place-head">
      <h2 id="place-name" tabindex="-1">${placeName}${isZone && ` in about ${state.year}`}</h2>
      <p>${describeArea(supply)}</p>
      ${detailTag(supply)} ${isZone ? zoneInShort(supply.zone, state) : figureYears(supply, state)}
      <p class="how">${planEdition(supply, data)}</p>
      ${jumpLinks(isZone)}
    </header>
    ${
      supply.kind === "zone"
        ? zoneSection(supply, state, data)
        : html`${summarySection(supply, state, data)} ${summaryMeaning(supply, data)}`
    }
    ${riverSection(gauges, supply.nation, state, data)}
    ${groundwaterSection(supply.nation, state, data)} ${limitsSection(supply.nation, data.regions)}
    ${reportLink(placeName, state)}`;
}

/**
 * Says which years the figures are for, because few match the year that was chosen.
 * @param {SummarySupply} supply
 * @param {Pick<State, "year">} state
 */
function figureYears({ nation, county, regions: [{ figure_years: published }] }, { year }) {
  if (!published) return null;
  const years = COUNTIES_WITH_ZONES.has(county)
    ? `2035 and 2044 for zones, and ${published} for the region`
    : published;
  return html`<p class="in-short">
    Water supply figures here are for <strong>${years}</strong>.
    ${nation !== "Ireland" && `Rivers and climate are for about ${year}.`}
  </p>`;
}

/**
 * Which plan the supply figures come from, and when it will be replaced.
 * @param {Supply} supply
 * @param {SiteData} data
 */
function planEdition(supply, { sources }) {
  if (supply.kind === "zone") {
    return html`From the 2024 water resources plans. The next draft plans are due in
    ${link(GUIDELINE)}.`;
  }
  const { name, publisher, edition } = sources[supply.regions[0].sources[0]];
  return `From ${publisher}: ${name} (${edition}).`;
}

/** @param {boolean} hasDrivers */
function jumpLinks(hasDrivers) {
  // Buttons and not links, because the part of the address after "#" holds the place.
  return html`<nav class="jump" aria-label="Sections of this result">
    ${SECTIONS.filter(([id]) => hasDrivers || id !== "drivers").map(
      ([id, label]) =>
        html`<button type="button" data-act="jump" data-value="${id}">${label}</button>`,
    )}<button type="button" data-act="jump" data-value="map" class="narrow-only">
      See the map
    </button>
  </nav>`;
}

/**
 * Opens a new GitHub issue with the place and settings filled in. Nothing is sent until it is
 * pressed. The position is to about 1 km, because issues are public.
 * @param {string} placeName
 * @param {State & { place: Place }} state
 */
function reportLink(placeName, state) {
  const { year, view, place } = state;
  const body = [
    "What looks wrong, or what would you like to ask?",
    "",
    "",
    `Place: ${placeName} (${place.lat.toFixed(2)}, ${place.lon.toFixed(2)})`,
    `Year: ${year}. View: ${view}.`,
  ].join("\n");
  const query = new URLSearchParams({ title: `${placeName}, ${year}: `, body });
  return html`<p class="report">
    ${link({ text: "Report a problem with this result", url: `${REPOSITORY}/issues/new?${query}` })}.
    This opens GitHub with the place and year filled in. You need a GitHub account, and what you
    post is public.
  </p>`;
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
    <h3 id="limits" tabindex="-1">What this cannot tell you</h3>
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
