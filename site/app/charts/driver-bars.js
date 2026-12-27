/** Bars that show what adds to and takes from spare water. */

import { formatSigned } from "../format.js";
import { html } from "../html.js";

/** @import { Driver } from "../types.js" */

/** Longest bar, as a percentage of the cell. Bars start in the middle, so 50 would touch the edge. */
const LONGEST_BAR = 46;

/**
 * @param {Driver} driver
 * @param {number} largest
 */
function driverRow({ label, value }, largest) {
  const width = ((LONGEST_BAR * Math.abs(value ?? 0)) / largest).toFixed(1);
  const isLoss = value !== null && value < 0;
  const style = `width:${width}%;${isLoss ? "right" : "left"}:50%`;
  return html`<tr>
    <th scope="row">${label}</th>
    <td class="bar-cell" aria-hidden="true">
      <span class="bar ${isLoss ? "neg" : "pos"}" style="${style}"></span>
    </td>
    <td class="num">${value === null ? "not given" : formatSigned(value)}</td>
  </tr>`;
}

/**
 * @param {Driver[]} items
 * @param {number} total
 */
export function driverBars(items, total) {
  // The floor stops tiny changes from filling the chart, and avoids dividing by zero.
  const largest = Math.max(...items.map(({ value }) => Math.abs(value ?? 0)), 0.1);
  return html`<table class="drivers">
    <caption class="sr-only">
      Effect of each change on spare water, in million litres a day
    </caption>
    <thead>
      <tr>
        <th scope="col">What changes</th>
        <th scope="col" class="bar-head"><span>less spare</span><span>more spare</span></th>
        <th scope="col" class="num">Ml/d</th>
      </tr>
    </thead>
    <tbody>
      ${items.map((item) => driverRow(item, largest))}
    </tbody>
    <tfoot>
      <tr>
        <th scope="row">All together</th>
        <td></td>
        <td class="num">${formatSigned(total)}</td>
      </tr>
    </tfoot>
  </table>`;
}
