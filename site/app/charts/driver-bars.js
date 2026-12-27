/** Bars that show what adds to and takes from spare water. */

import { formatSigned } from "../format.js";
import { html } from "../html.js";

/** @import { Driver } from "../types.js" */
/** @typedef {{ label: string, value: number }} Figure */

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
 * A row with a figure and no bar.
 * @param {string} label
 * @param {number} value
 */
function figureRow(label, value) {
  return html`<tr>
    <th scope="row">${label}</th>
    <td></td>
    <td class="num">${formatSigned(value)}</td>
  </tr>`;
}

/**
 * @param {Driver[]} items They add up to `end.value - start.value`.
 * @param {{ caption: string, start: Figure, end: Figure }} options The figures that the bars run
 *   between, shown above and below them.
 */
export function driverBars(items, { caption, start, end }) {
  // The floor stops tiny changes from filling the chart, and avoids dividing by zero.
  const largest = Math.max(...items.map(({ value }) => Math.abs(value ?? 0)), 0.1);
  return html`<table class="drivers">
    <caption class="sr-only">
      ${caption}, in million litres a day
    </caption>
    <thead>
      <tr>
        <th scope="col">What changes</th>
        <td class="bar-head" aria-hidden="true"><span>less spare</span><span>more spare</span></td>
        <th scope="col" class="num">Million litres a day</th>
      </tr>
    </thead>
    <tbody>
      ${figureRow(start.label, start.value)} ${items.map((item) => driverRow(item, largest))}
    </tbody>
    <tfoot>
      ${figureRow(end.label, end.value)}
    </tfoot>
  </table>`;
}
