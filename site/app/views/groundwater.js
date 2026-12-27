/** Groundwater levels and recharge near a place. */

import { rangeRows } from "../charts/range-rows.js";
import { formatSigned, formatWhole } from "../format.js";
import { html } from "../html.js";
import { nearest } from "../model/geography.js";
import { RIVER_WINDOW, describeDirection } from "./rivers.js";
import { sourceLine } from "./shared.js";

/**
 * @import {
 *   Borehole, GroundwaterBody, GroundwaterData, Nation, Place, SiteData, State, YearKey,
 * } from "../types.js"
 */
/** @typedef {{ borehole: Borehole, km: number }} NearbyBorehole */

const BOREHOLES_OFFERED = 5;
/** Beyond this distance a borehole is only a regional guide. */
const FAR_BOREHOLE_KM = 40;
/** Beyond this distance a borehole is not shown at all. */
const FURTHEST_BOREHOLE_KM = 100;

const METRES = { unit: " m", digits: 2, step: 1 };

/**
 * The boreholes to offer for a place, the one to show, and the nearest groundwater body.
 *
 * @param {Place} place
 * @param {Nation} nation
 * @param {string | null} boreholeName The borehole someone picked, if any.
 * @param {GroundwaterData} groundwater
 * @returns {{ nearby: NearbyBorehole[], shown: NearbyBorehole | null, body: GroundwaterBody } | null}
 *   `null` where the data does not reach.
 */
export function chooseGroundwater(place, nation, boreholeName, { boreholes, bodies }) {
  // The nearest site to a place in Northern Ireland or Ireland would be across the sea.
  if (nation === "Ireland" || nation === "Northern Ireland") return null;
  const nearby = nearest(place, boreholes, BOREHOLES_OFFERED)
    .filter(({ km }) => km <= FURTHEST_BOREHOLE_KM)
    .map(({ item, km }) => ({ borehole: item, km }));
  const picked = nearby.find(({ borehole }) => borehole.name === boreholeName);
  return { nearby, shown: picked ?? nearby[0] ?? null, body: nearest(place, bodies)[0].item };
}

/**
 * @param {Nation} nation
 * @param {State & { place: Place }} state
 * @param {SiteData} data
 */
export function groundwaterSection(nation, state, data) {
  const choice = chooseGroundwater(state.place, nation, state.boreholeName, data.groundwater);
  const intro = html`<h3 id="groundwater" tabindex="-1">What is happening to groundwater?</h3>
    <p>Water held in rock below the ground feeds springs, rivers and some public supplies.</p>`;
  if (!choice) {
    return html`<section>
      ${intro}
      <p>No groundwater projections for ${nation} have been added yet.</p>
    </section>`;
  }

  const { nearby, shown, body } = choice;
  const yearKey = /** @type {YearKey} */ (String(state.year));
  const isDetailed = state.view === "detailed";
  const rechargeTitle = `Rain reaching groundwater (recharge), change from 1981–2010 to ${RIVER_WINDOW[state.year]}`;
  return html`<section>
    ${intro} ${shown ? levels(nearby, shown, yearKey) : noBorehole()}
    ${
      isDetailed
        ? html`<h4>${rechargeTitle}</h4>
            ${rechargeRows(body, yearKey)}`
        : html`<details id="recharge">
            <summary>${rechargeTitle}</summary>
            ${rechargeRows(body, yearKey)}
          </details>`
    }
    <p class="how">
      Bars cover the middle 80% of 12 model runs: possible outcomes, not odds. All use a
      high-emissions pathway and leave out pumping.
    </p>
    ${isDetailed && modelDetails(shown, body)} ${sourceLine(["eflag_groundwater"], data.sources)}
  </section>`;
}

/**
 * @param {GroundwaterBody} body
 * @param {YearKey} yearKey
 */
function rechargeRows({ name, recharge }, yearKey) {
  const { autumn, winter, annual } = recharge[yearKey];
  return html`${rangeRows([
      { label: "Autumn", ...autumn },
      { label: "Winter", ...winter },
      { label: "Whole year", ...annual },
    ])}
    <p class="how">For the nearest mapped area, ${name}. This place may sit on different rock.</p>`;
}

/**
 * @param {NearbyBorehole[]} nearby
 * @param {NearbyBorehole} shown
 * @param {YearKey} yearKey
 */
function levels(nearby, shown, yearKey) {
  const { borehole, km } = shown;
  const { low, average } = borehole.level[yearKey];
  return html`<p class="headline small" data-headline="groundwater">
      Low groundwater levels at the ${borehole.name} borehole are ${describeDirection(low)}. The
      middle projection is ${formatSigned(low.mid, METRES.digits)} m.
    </p>
    <p>
      <label for="borehole-pick">Nearest modelled boreholes</label>
      <select id="borehole-pick">
        ${nearby.map((option) => boreholeOption(option, option === shown))}
      </select>
    </p>
    <h4>Level, change from 1981–2010 to ${RIVER_WINDOW[yearKey]}</h4>
    ${rangeRows(
      [
        { label: "Low level", ...low },
        { label: "Average level", ...average },
      ],
      METRES,
    )}
    <p class="how">
      Levels here usually vary by about ${borehole.swing} m. Other rock nearby can respond
      differently.
      ${km > FAR_BOREHOLE_KM && `It is ${Math.round(km)} km away, so treat it as a regional guide.`}
    </p>`;
}

function noBorehole() {
  return html`<p>
    No borehole with projections is within ${FURTHEST_BOREHOLE_KM} km, so levels are not shown.
  </p>`;
}

/**
 * @param {NearbyBorehole} option
 * @param {boolean} isShown
 */
function boreholeOption({ borehole: { name, aquifer }, km }, isShown) {
  const text = `${name}, ${aquifer.toLowerCase()} (${Math.round(km)} km)`;
  return isShown
    ? html`<option value="${name}" selected>${text}</option>`
    : html`<option value="${name}">${text}</option>`;
}

/**
 * @param {NearbyBorehole | null} shown
 * @param {GroundwaterBody} body
 */
function modelDetails(shown, body) {
  return html`<p class="how">
    ${
      shown &&
      html`Low level is L90, the level exceeded 90% of the time. Levels come from the AquiMod model,
      which matches past observations at this borehole with a Nash–Sutcliffe efficiency of
      ${shown.borehole.nse.toFixed(2)} (1 is a perfect match).`
    }
    Recharge comes from the ZOODRM model, as a mean over ${formatWhole(body.area)} km². It averages
    about ${formatWhole(body.mm)} mm a year in the baseline. Autumn is September to November and
    winter is December to February. The eFLaG portal measures change from 1989–2018, so its figures
    differ: see the <a href="methodology.html#groundwater">methodology</a>.
  </p>`;
}
