/** Short explanations of the words used in the results, closed until someone opens them. */

import { html } from "../html.js";

/** @typedef {{ id: string, terms: [string, string][] }} TermList */

/** @type {TermList} */
export const SUPPLY_TERMS = {
  id: "supply-terms",
  terms: [
    [
      "Supply zone",
      "An area where the water company can move water around, so everyone in it faces much the same risk of shortage.",
    ],
    [
      "Dry year",
      "A year with low rainfall, when people use more and less is available. Plans are tested against it.",
    ],
    ["Million litres a day", "An Olympic swimming pool holds about 2.5 million litres."],
    ["Water needed", "What homes and businesses use, plus leaks and a safety margin."],
    ["Spare water", "What is left when the water available is more than the water needed."],
  ],
};

/** @type {TermList} */
export const RIVER_TERMS = {
  id: "river-terms",
  terms: [
    [
      "Dry spell flow",
      "How much water a river carries when it is very low. It is higher on 95% of days.",
    ],
    [
      "Model run",
      "One possible future worked out by a computer model. Many runs are compared because no single one is certain.",
    ],
    ["Middle projection", "Half of the model runs give a higher figure and half give a lower one."],
    [
      "High-emissions pathway",
      "A future in which the world keeps adding a lot of greenhouse gas. Lower emissions would mean smaller changes.",
    ],
  ],
};

/** @param {TermList} list */
export function terms({ id, terms: list }) {
  return html`<details id="${id}" class="terms">
    <summary>What do these words mean?</summary>
    <dl>
      ${list.map(
        ([term, meaning]) =>
          html`<dt>${term}</dt>
            <dd>${meaning}</dd>`,
      )}
    </dl>
  </details>`;
}
