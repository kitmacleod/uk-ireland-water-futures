/** A river gauge board: the line is what the zone needs, the water level is what it has. */

import { html } from "../html.js";
import { wholePercent } from "../model/balance.js";

/** @import { Balance } from "../types.js" */

const BOARD = { left: 8, top: 6, width: 38, height: 150 };
/** The board runs from 0 to this percentage of need. */
const FULL_SCALE = 130;
const TICK_STEP = 10;
const LAST_TICK = 120;
const LABEL_X = 66;

/**
 * Vertical position of a percentage, kept inside the board.
 * @param {number} percent
 */
function yOf(percent) {
  const onBoard = Math.max(0, Math.min(FULL_SCALE, percent));
  return BOARD.top + BOARD.height - onBoard * (BOARD.height / FULL_SCALE);
}

function ticks() {
  const marks = [];
  for (let percent = 0; percent <= LAST_TICK; percent += TICK_STEP) {
    const isLong = percent % (2 * TICK_STEP) === 0;
    marks.push(
      html`<rect
        class="g-tick"
        x="${isLong ? 24 : 34}"
        y="${yOf(percent) - 1}"
        width="${isLong ? 22 : 12}"
        height="2"
      />`,
    );
  }
  return marks;
}

/**
 * @param {Pick<Balance, "value" | "percentMet">} balance
 * @param {string} label Which case the board shows, for screen readers.
 */
export function gaugeBoard({ value, percentMet }, label) {
  const isShort = value < 0;
  const percent = wholePercent({ value, percentMet });
  const need = yOf(100);
  const level = yOf(percentMet);
  const gapTop = Math.min(need, level);
  const gapHeight = Math.abs(need - level);

  // The two labels sit on opposite sides of the line so that they never overlap.
  const needLabelY = need + (isShort ? -4 : 14);
  const levelLabelY = isShort ? Math.max(level + 8, need + 18) : Math.min(level + 2, need - 6);

  return html`<svg
    class="gauge"
    viewBox="0 0 170 164"
    role="img"
    aria-label="${label}: water available is ${percent}% of what is needed"
  >
    <rect
      class="g-board"
      x="${BOARD.left}"
      y="${BOARD.top}"
      width="${BOARD.width}"
      height="${BOARD.height}"
    />
    <rect
      class="g-water"
      x="${BOARD.left}"
      y="${level}"
      width="${BOARD.width}"
      height="${BOARD.top + BOARD.height - level}"
    />
    <rect
      class="${isShort ? "g-short" : "g-spare"}"
      x="${BOARD.left}"
      y="${gapTop}"
      width="${BOARD.width}"
      height="${gapHeight}"
    />
    ${ticks()}
    <line class="g-need" x1="2" x2="60" y1="${need}" y2="${need}" />
    <text class="g-label" x="${LABEL_X}" y="${needLabelY}">Water needed</text>
    <text class="g-level" x="${LABEL_X}" y="${levelLabelY}">Has ${percent}%</text>
  </svg>`;
}
