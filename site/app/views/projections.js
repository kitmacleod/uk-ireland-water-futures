/** The two sets of river projections: which one is shown, and how they compare. */

import { rangeRows } from "../charts/range-rows.js";
import { formatGaugeName } from "../format.js";
import { html } from "../html.js";
import { link } from "./shared.js";

/**
 * @import { FlowMeasure, Gauge, Projection, ProjectionId, Range, YearKey } from "../types.js"
 */

/** @type {Record<ProjectionId, { pathway: string, climateRuns: number }>} */
export const PROJECTIONS = {
  canari: { pathway: "SSP3-7.0", climateRuns: 40 },
  eflag: { pathway: "RCP8.5", climateRuns: 12 },
};

/** Middle projections closer to zero than this, in percent, are called "little change". */
const LITTLE_CHANGE = 2;

/** @type {{ measure: FlowMeasure, label: string, when: string }[]} */
const COMPARED = [
  { measure: "q95", label: "Dry spells", when: "dry spells" },
  { measure: "summer", label: "Summer", when: "summer" },
  { measure: "winter", label: "Winter", when: "winter" },
];

const WHEN_LIST = new Intl.ListFormat("en-GB");

const STOCHASTICS_REVIEW = {
  text: "Environment Agency review in 2025",
  url: "https://www.gov.uk/government/publications/review-of-stochastic-and-other-approaches-in-water-resources-planning",
};
const ANGLIAN_FORECAST = {
  text: "Anglian Water’s 2024 plan",
  url: "https://anglianwater.co.uk/siteassets/household/corporate/wrmp24/wrmp24-supply-forecast.pdf",
};

/**
 * The newest set of projections that covers a gauge.
 * @param {Pick<Gauge, "projections">} gauge
 * @returns {ProjectionId}
 */
export function newest({ projections }) {
  return projections.canari ? "canari" : "eflag";
}

/** @param {ProjectionId} projectionId */
export function preliminaryNote(projectionId) {
  return projectionId === "canari"
    ? html`<p class="preliminary">
        <strong>New and preliminary.</strong> These projections were released in October 2026 and
        are still being reviewed by other scientists, so the figures may change.
      </p>`
    : html`<p class="how">
        The newest projections do not cover this gauge, so these are the earlier ones, from 2022.
      </p>`;
}

/** @param {Pick<Range, "mid">} range */
function direction({ mid }) {
  if (Math.abs(mid) < LITTLE_CHANGE) return "little change";
  return mid < 0 ? "lower flows" : "higher flows";
}

/**
 * Says in words where the middle projections of the two sets point the same way.
 * @param {Record<FlowMeasure, Range>} newer
 * @param {Record<FlowMeasure, Range>} earlier
 * @returns {string}
 */
export function describeAgreement(newer, earlier) {
  /** @type {Map<string, string[]>} */
  const agreed = new Map();
  const differences = [];
  for (const { measure, when } of COMPARED) {
    const [now, before] = [direction(newer[measure]), direction(earlier[measure])];
    if (now === before) agreed.set(now, [...(agreed.get(now) ?? []), when]);
    else
      differences.push(`In ${when}, the newer set points to ${now} and the earlier to ${before}.`);
  }
  const agreements = [...agreed].map(
    ([change, whens]) => `${change} in ${WHEN_LIST.format(whens)}`,
  );
  const opening = agreements.length
    ? `The newer and earlier projections both point to ${agreements.join(", and ")}.`
    : "The newer and earlier projections differ.";
  return [opening, ...differences].join(" ");
}

/**
 * @param {Gauge} gauge
 * @param {Gauge[]} offered The gauges someone can pick instead, nearest first.
 * @param {YearKey} yearKey
 * @param {boolean} isOpen
 */
export function comparison({ projections: { canari, eflag } }, offered, yearKey, isOpen) {
  if (!canari || !eflag) return html`${canari && whereToCompare(offered)} ${whoUsesWhat()}`;
  const [newer, earlier] = [canari.flow[yearKey], eflag.flow[yearKey]];
  const body = html`<summary>Compare with the earlier projections (eFLaG, 2022)</summary>
    ${rangeRows(
      COMPARED.flatMap(({ measure, label }) => [
        { label: `${label}: newer`, ...newer[measure] },
        { label: `${label}: earlier`, ...earlier[measure], isEarlier: true },
      ]),
    )}
    <p class="how">
      The newer set has ${countRuns(canari, "canari")} model runs here: up to seven river models,
      each with 40 runs of one global climate model. The earlier set has
      ${countRuns(eflag, "eflag")}: up to four river models, each with 12 runs of a finer regional
      climate model. They also use different emissions pathways, so some difference is expected.
    </p>`;
  return html`<h4>Do different projections agree?</h4>
    <p data-headline="agreement">${describeAgreement(newer, earlier)}</p>
    ${
      isOpen
        ? html`<details id="compare-projections" open>${body}</details>`
        : html`<details id="compare-projections">${body}</details>`
    }
    ${whoUsesWhat()}`;
}

/**
 * Most gauges are only in the newer set, so point to one that is in both.
 * @param {Gauge[]} offered
 */
function whereToCompare(offered) {
  const both = offered.find(({ projections }) => projections.canari && projections.eflag);
  return html`<h4>Do different projections agree?</h4>
    <p data-headline="agreement">
      The earlier projections (eFLaG, 2022) do not cover this gauge.
      ${
        both
          ? `To compare the two, choose ${formatGaugeName(both)} in the list above.`
          : "They do not cover the other gauges in the list above either."
      }
    </p>`;
}

/**
 * @param {Projection} projection
 * @param {ProjectionId} projectionId
 */
function countRuns({ models }, projectionId) {
  return Object.keys(models).length * PROJECTIONS[projectionId].climateRuns;
}

function whoUsesWhat() {
  return html`<details id="projection-uses" class="terms">
    <summary>Which projections do water companies use?</summary>
    <dl>
      <dt>Stochastic weather, the established method</dt>
      <dd>
        A computer makes thousands of years of possible weather, based on the statistics of past
        records, to test supplies against rare droughts. For example, ${link(ANGLIAN_FORECAST)} used
        19,200 years, then adjusted for climate change. An ${link(STOCHASTICS_REVIEW)} said the
        method needs to take better account of a changing climate.
      </dd>
      <dt>eFLaG, 2022</dt>
      <dd>
        River and groundwater projections made to show how droughts may change. This site still uses
        it for groundwater, which the newer set does not cover.
      </dd>
      <dt>CANARI large ensemble, 2026</dt>
      <dd>
        The newest set, shown first here. Its 40 climate runs differ only by natural chance, so they
        show how far luck with the weather can widen the range. It rests on one climate model, which
        is hotter and drier than most.
      </dd>
    </dl>
    <p class="how">
      The supply figures on this page come from company plans, not from either set of river
      projections.
    </p>
  </details>`;
}
