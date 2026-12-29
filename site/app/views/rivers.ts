/** River flows and climate near a place. */

import { rangeRows } from "../charts/range-rows.ts";
import { formatGaugeName, formatSigned, formatWhole } from "../format.ts";
import { html } from "../html.ts";
import { nearest } from "../model/geography.ts";
import { PROJECTIONS, comparison, newest, preliminaryNote } from "./projections.ts";
import { sourceLine } from "./shared.ts";
import { RIVER_TERMS, terms } from "./terms.ts";
import type {
  ClimateData,
  ClimateMeasure,
  FlowMeasure,
  Gauge,
  Nation,
  NearbyGauge,
  Place,
  Projection,
  ProjectionId,
  Range,
  SiteData,
  Spread,
  State,
  YearKey,
} from "../types.ts";

const GAUGES_OFFERED = 5;
/** Beyond this distance a gauge says little about the place itself. */
const FAR_GAUGE_KM = 40;
/** With this many river models or fewer, the page warns that the range is less certain. */
const FEW_MODELS = 3;

/** The 30-year window that stands for each year, in the river and the climate data. */
export const RIVER_WINDOW = { 2035: "2020–2049", 2050: "2035–2064" };
const CLIMATE_WINDOW = { 2035: "2020–2050", 2050: "2040–2060" };

const FLOW_COLUMNS: FlowMeasure[] = ["q95", "summer", "winter", "annual"];
const CLIMATE_COLUMNS: { measure: ClimateMeasure; unit: string; digits: number }[] = [
  { measure: "rain_summer", unit: "%", digits: 0 },
  { measure: "rain_winter", unit: "%", digits: 0 },
  { measure: "temp_summer", unit: " °C", digits: 1 },
  { measure: "temp_winter", unit: " °C", digits: 1 },
];

const percent = (value: number) => `${formatSigned(value, 0)}%`;

/**
 * The gauges to offer for a place, and the one to show.
 * @param gaugeId The gauge someone picked, if any.
 */
export function chooseGauges(
  place: Place,
  nation: Nation,
  gaugeId: number | null,
  gauges: Gauge[],
): { nearby: NearbyGauge[]; shown: NearbyGauge | null } {
  // The river data does not cover Ireland, and a gauge across the border could mislead.
  if (nation === "Ireland") return { nearby: [], shown: null };
  const nearby = nearest(place, gauges, GAUGES_OFFERED).map(({ item, km }) => ({
    gauge: item,
    km,
  }));
  return { nearby, shown: nearby.find(({ gauge }) => gauge.id === gaugeId) ?? nearby[0] };
}

/** Whether the model runs agree on a direction. */
export function describeDirection({ lo, hi }: Range) {
  if (hi < 0) return "lower in at least nine in ten model runs";
  if (lo > 0) return "higher in at least nine in ten model runs";
  return "uncertain: model runs disagree on whether they rise or fall";
}

export function riverSection(
  { nearby, shown }: ReturnType<typeof chooseGauges>,
  nation: Nation,
  state: State,
  data: SiteData,
) {
  if (!shown) return irelandSection(data);

  const { gauge, km } = shown;
  const yearKey = String(state.year) as YearKey;
  const projectionId = newest(gauge);
  const projection = gauge.projections[projectionId] as Projection;
  const modelCount = Object.keys(projection.models).length;
  const flow = projection.flow[yearKey];
  const rain = projection.rain[yearKey];
  const isDetailed = state.view === "detailed";
  const hasClimateSquares = nation !== "Northern Ireland";
  const sources = [
    ...Object.keys(gauge.projections),
    ...(isDetailed && hasClimateSquares ? ["chess_scape"] : []),
  ];

  return html`<section>
    <h3 id="rivers" tabindex="-1">What is happening to rivers and the climate?</h3>
    <p class="headline small" data-headline="river">
      Dry-spell flows in the ${formatGaugeName(gauge)} are ${describeDirection(flow.q95)}. The
      middle projection is ${percent(flow.q95.mid)}.
    </p>
    ${preliminaryNote(projectionId)}
    <p>
      <label for="gauge-pick">Nearest modelled river gauges</label>
      <select id="gauge-pick">
        ${nearby.map((option) => gaugeOption(option, option === shown))}
      </select>
    </p>
    <p class="how">Nearest in a straight line, so they may not be on your closest river.</p>
    <h4>Change from 1981–2010 to ${RIVER_WINDOW[state.year]} (about ${state.year})</h4>
    ${rangeRows([
      { label: "River flow in dry spells", ...flow.q95 },
      { label: "River flow in summer", ...flow.summer },
      { label: "River flow in winter", ...flow.winter },
      { label: "Summer rainfall", ...rain.summer },
      { label: "Winter rainfall", ...rain.winter },
    ])}
    <p class="how">
      Bars cover the middle 80% of model runs: possible outcomes, not odds. All use a high-emissions
      pathway (${PROJECTIONS[projectionId].pathway}) and natural flow, without abstraction or
      reservoirs.
      ${
        modelCount <= FEW_MODELS &&
        `Only ${modelCount} river ${modelCount === 1 ? "model covers" : "models cover"} this gauge, so the range is less certain.`
      }
      ${km > FAR_GAUGE_KM && `It is ${Math.round(km)} km away, so treat it as a regional guide.`}
    </p>
    ${comparison(
      gauge,
      nearby.map((option) => option.gauge),
      yearKey,
      isDetailed,
    )}
    ${terms(RIVER_TERMS)} ${isDetailed && riverModels(gauge, projectionId, projection, yearKey)}
    ${isDetailed && (hasClimateSquares ? climatePlaceholder() : noClimateSquares())}
    ${
      isDetailed &&
      html`<p class="actions">
        <button type="button" data-act="csv" data-value="environment">
          Download rivers, groundwater and climate here (CSV)
        </button>
      </p>`
    }
    ${sourceLine(sources, data.sources)}
  </section>`;
}

function irelandSection({ regions, sources }: SiteData) {
  const { text, sources: ids } = regions.ireland_climate;
  return html`<section>
    <h3 id="rivers" tabindex="-1">What is happening to rivers and the climate?</h3>
    <p>${text}</p>
    ${sourceLine(ids, sources)}
  </section>`;
}

function gaugeOption({ gauge, km }: NearbyGauge, isShown: boolean) {
  const text = `${formatGaugeName(gauge)} (${Math.round(km)} km)`;
  return isShown
    ? html`<option value="${gauge.id}" selected>${text}</option>`
    : html`<option value="${gauge.id}">${text}</option>`;
}

function riverModels(
  { id, area }: Gauge,
  projectionId: ProjectionId,
  { models, pet }: Projection,
  yearKey: YearKey,
) {
  const evaporation = pet[yearKey].summer;
  return html`<details id="table-rivers">
    <summary>Middle projection from each river model</summary>
    <div class="scroll" tabindex="0" role="group" aria-label="Table">
      <table class="wf-grid">
        <thead>
          <tr>
            <th scope="col">Model</th>
            <th scope="col" class="num">Q95 low flow</th>
            <th scope="col" class="num">Summer mean</th>
            <th scope="col" class="num">Winter mean</th>
            <th scope="col" class="num">Annual mean</th>
          </tr>
        </thead>
        <tbody>
          ${Object.entries(models).map(
            ([model, results]) =>
              html`<tr>
                <th scope="row">${model}</th>
                ${FLOW_COLUMNS.map(
                  (measure) => html`<td class="num">${percent(results[yearKey][measure])}</td>`,
                )}
              </tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p class="how">
      Each model has ${PROJECTIONS[projectionId].climateRuns} climate runs. Catchment area
      ${formatWhole(area)} km², NRFA station ${id}. Potential evaporation in summer changes by
      ${percent(evaporation.mid)} (${percent(evaporation.lo)} to ${percent(evaporation.hi)}).
    </p>
  </details>`;
}

/** The climate file is large, so its table is filled in after the rest of the page. */
function climatePlaceholder() {
  return html`<details id="table-climate">
    <summary>Climate under four emissions pathways, 20 km square around this place</summary>
    <div id="climate-table" class="scroll" tabindex="0" role="group" aria-label="Table">
      <p class="how">Loading…</p>
    </div>
  </details>`;
}

function noClimateSquares() {
  return html`<p class="how">The four-pathway climate data covers Great Britain only.</p>`;
}

/** Changes in the climate square nearest to a place. */
export function climateTable(
  { pathways, cells }: ClimateData,
  { place, year }: Pick<State, "year"> & { place: Place },
) {
  const yearKey = String(year) as YearKey;
  const cell = nearest(place, cells)[0].item[yearKey];
  const spreadText = ([low, mean, high]: Spread, unit: string, digits: number) =>
    html`${formatSigned(mean, digits)}${unit}
      <span class="sub">(${formatSigned(low, digits)} to ${formatSigned(high, digits)})</span>`;

  return html`<table class="wf-grid">
      <thead>
        <tr>
          <th scope="col">Pathway</th>
          <th scope="col" class="num">Summer rainfall</th>
          <th scope="col" class="num">Winter rainfall</th>
          <th scope="col" class="num">Summer temperature</th>
          <th scope="col" class="num">Winter temperature</th>
        </tr>
      </thead>
      <tbody>
        ${pathways.map(
          (pathway, index) =>
            html`<tr>
              <th scope="row">${pathway}</th>
              ${CLIMATE_COLUMNS.map(
                ({ measure, unit, digits }) =>
                  html`<td class="num">${spreadText(cell[measure][index], unit, digits)}</td>`,
              )}
            </tr>`,
        )}
      </tbody>
    </table>
    <p class="how">
      Mean of four model runs, with the lowest and highest. Change from 1980–2010 to
      ${CLIMATE_WINDOW[year]}. The years differ from those for rivers: see the
      <a href="methodology.html#climate">methodology</a>.
    </p>`;
}
