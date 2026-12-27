/** Changes as a middle value and a 10th to 90th percentile range, on one scale. */

import { formatSigned } from "../format.js";
import { html } from "../html.js";

/** @import { Range } from "../types.js" */
/** @typedef {Range & { label: string, isEarlier?: boolean }} RangeRow */

/**
 * How to write the values. The scale ends on a multiple of `step`, and never closer to zero.
 * @typedef {{ unit: string, digits: number, step: number }} RangeFormat
 */

/** @type {RangeFormat} */
const PERCENT = { unit: "%", digits: 0, step: 20 };

/**
 * @param {RangeRow[]} rows
 * @param {RangeFormat} [format]
 */
export function rangeRows(rows, { unit, digits, step } = PERCENT) {
  const furthest = Math.max(...rows.flatMap(({ lo, hi }) => [Math.abs(lo), Math.abs(hi)]));
  const limit = Math.max(1, Math.ceil(furthest / step)) * step;
  /** @param {number} value */
  const xOf = (value) => 50 + (50 * value) / limit;

  return html`<table class="ranges">
    <thead>
      <tr>
        <th scope="col">Measure</th>
        <th scope="col" class="range-head">
          <span>${formatSigned(-limit, 0)}${unit}</span><span>no change</span
          ><span>${formatSigned(limit, 0)}${unit}</span>
        </th>
        <th scope="col" class="num">Middle (range)</th>
      </tr>
    </thead>
    <tbody>
      ${rows.map(
        ({ label, lo, mid, hi, isEarlier }) =>
          html`<tr class="${isEarlier && "earlier"}">
            <th scope="row">${label}</th>
            <td class="range-cell" aria-hidden="true">
              <i class="zero"></i
              ><span class="range" style="left:${xOf(lo)}%;width:${xOf(hi) - xOf(lo)}%"></span
              ><b style="left:${xOf(mid)}%"></b>
            </td>
            <td class="num">
              <strong>${formatSigned(mid, digits)}${unit}</strong>
              <span class="sub">(${formatSigned(lo, digits)} to ${formatSigned(hi, digits)})</span>
            </td>
          </tr>`,
      )}
    </tbody>
  </table>`;
}
