/** Balance year by year in both cases, with a readout that follows the pointer or arrow keys. */

import { requireElement, setHtml } from "../dom.js";
import { formatPlanYear, formatSigned } from "../format.js";
import { html } from "../html.js";

/** @import { Case, Zone } from "../types.js" */

const WIDTH = 640;
const HEIGHT = 250;
const MARGIN = { top: 14, right: 118, bottom: 28, left: 52 };
const PLOT_RIGHT = WIDTH - MARGIN.right;
const PLOT_WIDTH = PLOT_RIGHT - MARGIN.left;
const PLOT_BOTTOM = HEIGHT - MARGIN.bottom;
const PLOT_HEIGHT = PLOT_BOTTOM - MARGIN.top;
const YEAR_TICKS = [2025, 2030, 2035, 2040, 2045, 2049];
const MOST_GRID_STEPS = 5;
/** Closest that the two line labels may be, in chart units. */
const LABEL_SPACING = 16;

/** @type {{ key: Case, label: string, readout: string }[]} */
const LINES = [
  { key: "baseline", label: "Nothing more done", readout: "nothing more is done" },
  { key: "plan", label: "Plan delivered", readout: "plan is delivered" },
];

/**
 * A round-numbered vertical scale (steps of 1, 2 or 5 times a power of ten) that covers the values.
 * @param {number[]} values
 */
function niceScale(values) {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const spread = high - low || 1;
  const magnitude = 10 ** Math.floor(Math.log10(spread / 4));
  const step =
    [1, 2, 5]
      .map((multiple) => multiple * magnitude)
      .find((size) => spread / size <= MOST_GRID_STEPS) ?? 10 * magnitude;
  return {
    step,
    min: Math.floor(low / step) * step,
    max: Math.ceil(high / step) * step,
  };
}

/**
 * Move two labels apart if they would overlap.
 * @param {number[]} positions
 */
function separateLabels([first, second]) {
  if (Math.abs(first - second) >= LABEL_SPACING) return [first, second];
  const shift = first < second ? -LABEL_SPACING / 2 : LABEL_SPACING / 2;
  return [first + shift, second - shift];
}

/**
 * Draw the chart and respond to the pointer and keyboard.
 *
 * @param {Element} container
 * @param {Zone} zone
 * @param {number[]} years
 * @param {number} pickedIndex Position in `years` to show when nobody is pointing at the chart.
 */
export function drawBalanceLines(container, zone, years, pickedIndex) {
  const lastIndex = years.length - 1;
  const lines = LINES.map((line) => ({ ...line, values: zone[line.key].balance }));
  const scale = niceScale([0, ...lines.flatMap(({ values }) => values)]);

  /** @param {number} index */
  const xOf = (index) => MARGIN.left + (PLOT_WIDTH * index) / lastIndex;
  /** @param {number} value */
  const yOf = (value) => MARGIN.top + (PLOT_HEIGHT * (scale.max - value)) / (scale.max - scale.min);

  const gridValues = [];
  for (let value = scale.min; value <= scale.max + scale.step / 2; value += scale.step) {
    gridValues.push(Number(value.toFixed(3))); // Removes rounding errors such as 0.30000000000000004.
  }
  const labelPositions = separateLabels(lines.map(({ values }) => yOf(values[lastIndex])));

  setHtml(
    container,
    html`<svg
        viewBox="0 0 ${WIDTH} ${HEIGHT}"
        tabindex="0"
        role="img"
        aria-label="Spare water each year from ${years[0]} to ${years[lastIndex]} in both cases. Use the left and right arrow keys to read values."
      >
        ${gridValues.map(
          (value) =>
            html`<line
                class="${value === 0 ? "axis0" : "grid"}"
                x1="${MARGIN.left}"
                x2="${PLOT_RIGHT}"
                y1="${yOf(value)}"
                y2="${yOf(value)}"
              /><text class="tick" x="${MARGIN.left - 8}" y="${yOf(value) + 4}" text-anchor="end">
                ${value.toLocaleString("en-GB")}
              </text>`,
        )}
        ${YEAR_TICKS.map(
          (year) =>
            html`<text
              class="tick"
              x="${xOf(years.indexOf(year))}"
              y="${HEIGHT - 8}"
              text-anchor="middle"
            >
              ${year}
            </text>`,
        )}
        ${lines.map(({ key, label, values }, line) => {
          const points = values.map((value, i) => `${xOf(i).toFixed(1)},${yOf(value).toFixed(1)}`);
          return html`<path class="line ${key}" d="M${points.join("L")}" /><text
              class="end"
              x="${PLOT_RIGHT + 8}"
              y="${labelPositions[line] + 4}"
            >
              ${label}
            </text>`;
        })}
        <g class="cursor">
          <line y1="${MARGIN.top}" y2="${PLOT_BOTTOM}" />
          ${lines.map(({ key }) => html`<circle r="5" class="${key}" />`)}
        </g>
      </svg>
      <p class="readout" aria-live="polite"></p>`,
  );

  /** @type {SVGSVGElement} */
  const svg = requireElement("svg", container);
  const cursorLine = requireElement(".cursor line", container);
  const cursorDots = container.querySelectorAll(".cursor circle");
  const readout = requireElement(".readout", container);
  let shownIndex = pickedIndex;

  /** @param {number} index */
  function showYear(index) {
    shownIndex = Math.max(0, Math.min(lastIndex, index));
    const x = String(xOf(shownIndex));
    cursorLine.setAttribute("x1", x);
    cursorLine.setAttribute("x2", x);
    cursorDots.forEach((dot, line) => {
      dot.setAttribute("cx", x);
      dot.setAttribute("cy", String(yOf(lines[line].values[shownIndex])));
    });
    const parts = lines.map((line) => `${line.readout}, ${formatSigned(line.values[shownIndex])}`);
    const year = formatPlanYear(years[shownIndex]);
    readout.textContent = `${year}: ${parts.join("; ")} million litres a day`;
  }

  svg.addEventListener("pointermove", (event) => {
    const box = svg.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * WIDTH;
    showYear(Math.round(((x - MARGIN.left) / PLOT_WIDTH) * lastIndex));
  });
  svg.addEventListener("pointerleave", () => showYear(pickedIndex));
  svg.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    showYear(shownIndex + (event.key === "ArrowLeft" ? -1 : 1));
  });
  showYear(pickedIndex);
}
