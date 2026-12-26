/** Percentage changes as a middle value and a 10th to 90th percentile range, on one scale. */

import { formatSigned } from "../format.js";
import { html } from "../html.js";

/** @import { Range } from "../types.js" */
/** @typedef {Range & { label: string }} RangeRow */

/** The scale ends on a multiple of this, and never closer to zero. */
const SCALE_STEP = 20;

/** @param {RangeRow[]} rows */
export function rangeRows(rows) {
  const furthest = Math.max(...rows.flatMap(({ lo, hi }) => [Math.abs(lo), Math.abs(hi)]));
  const limit = Math.max(1, Math.ceil(furthest / SCALE_STEP)) * SCALE_STEP;
  /** @param {number} value */
  const xOf = (value) => 50 + (50 * value) / limit;

  return html`<table class="ranges">
    <thead>
      <tr>
        <th scope="col">Measure</th>
        <th scope="col" class="range-head">
          <span>${formatSigned(-limit, 0)}%</span><span>no change</span
          ><span>${formatSigned(limit, 0)}%</span>
        </th>
        <th scope="col" class="num">Middle (range)</th>
      </tr>
    </thead>
    <tbody>
      ${rows.map(
        ({ label, lo, mid, hi }) =>
          html`<tr>
            <th scope="row">${label}</th>
            <td class="range-cell" aria-hidden="true">
              <i class="zero"></i
              ><span class="range" style="left:${xOf(lo)}%;width:${xOf(hi) - xOf(lo)}%"></span
              ><b style="left:${xOf(mid)}%"></b>
            </td>
            <td class="num">
              <strong>${formatSigned(mid, 0)}%</strong>
              <span class="sub">(${formatSigned(lo, 0)} to ${formatSigned(hi, 0)})</span>
            </td>
          </tr>`,
      )}
    </tbody>
  </table>`;
}
