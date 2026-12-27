/** "What this means for you": how the plan depends on water use at home, and what people can do. */

import { driverBars } from "../charts/driver-bars.js";
import { formatAmount } from "../format.js";
import { html } from "../html.js";
import { balance, headline, wholePercent } from "../model/balance.js";
import { planReliance } from "../model/reliance.js";
import { WRMP24_SOURCE, link, sourceLine } from "./shared.js";

/**
 * @import {
 *   Advice, Nation, Reliance, SiteData, State, SummarySupply, Zone, ZoneSupply,
 * } from "../types.js"
 */

/** Savings at home below this, in million litres a day, are too small to discuss. */
const NOTABLE_SAVING = 0.05;

const PERFORMANCE_REVIEW = {
  text: "Environment Agency review",
  url: "https://www.gov.uk/government/publications/water-resources-2024-2025-analysis-of-the-water-industrys-annual-water-resources-performance/water-resources-2024-to-2025-analysis-of-the-water-industrys-annual-water-resources-performance",
};
const DELIVERY_PLAN = {
  text: "government’s delivery plan",
  url: "https://www.gov.uk/government/publications/water-demand-environment-act-target-delivery-plan/water-demand-environment-act-target-delivery-plan",
};

/**
 * The answer in two sentences, for the top of the page.
 * @param {Zone} zone
 * @param {Pick<State, "year">} state
 */
export function zoneInShort(zone, { year }) {
  const baseline = balance(zone, year, "baseline");
  const plan = balance(zone, year, "plan");
  const { dependsOnHome } = planReliance(zone, year);
  const isShort = headline(baseline).state === "short";
  const staysShort = headline(plan).state === "short";

  const without = isShort
    ? `If nothing more is done, this supply zone would have about ${wholePercent(baseline)}% of the water it needs in a dry year around ${year}.`
    : `Even if nothing more is done, this supply zone would have enough water in a dry year around ${year}.`;
  return html`<p class="in-short">
    ${without} ${planSentence(isShort, staysShort, dependsOnHome)}
  </p>`;
}

/**
 * @param {boolean} isShort
 * @param {boolean} staysShort
 * @param {boolean} dependsOnHome
 */
function planSentence(isShort, staysShort, dependsOnHome) {
  if (staysShort) return "The company’s plan would not fully close the gap.";
  if (dependsOnHome) {
    return isShort
      ? "The company’s plan would close the gap, but it counts on people using less water at home."
      : "The company’s plan keeps it that way, but it counts on people using less water at home.";
  }
  return isShort ? "The company’s plan would close the gap." : "";
}

/**
 * @param {ZoneSupply} supply
 * @param {State} state
 * @param {SiteData} data
 */
export function zoneMeaning({ zone, nation }, { year }, { advice, sources }) {
  const reliance = planReliance(zone, year);
  const start = balance(zone, year, "baseline").value;
  return html`<section>
    <h3 id="meaning" tabindex="-1">What this means for you</h3>
    ${usingLess(reliance, year)}
    <h4>Where the plan finds the water, about ${year}</h4>
    ${driverBars(reliance.items, {
      caption: "What the plan adds to spare water",
      start: { label: "Balance if nothing more is done", value: start },
      end: { label: "Balance if the plan is delivered", value: reliance.planned },
    })}
    ${sourceLine([WRMP24_SOURCE], sources)}
    <h4>Who has to act</h4>
    <p>
      Not only households. Companies are expected to fit smart meters and fix leaks, and government
      to bring in water labels for products such as showers and toilets. These are in the
      ${link(DELIVERY_PLAN)}. Progress is slow: the ${link(PERFORMANCE_REVIEW)} for 2024–25 found
      home use “far above the starting points” in company plans.
    </p>
    ${whatYouCanDo(zone.company, nation, advice)}
  </section>`;
}

/**
 * @param {Reliance} reliance
 * @param {number} year
 */
function usingLess({ home, planned, withoutHome, dependsOnHome, litresNow, litresThen }, year) {
  if (home < NOTABLE_SAVING) {
    return html`<p>This plan adds almost no extra savings at home by about ${year}.</p>`;
  }
  const [now, then] = [litresNow, litresThen].map(Math.round);
  const change =
    then < now
      ? html`It assumes that average use at home falls from <strong>${now}</strong> litres a person
          a day in 2025 to <strong>${then}</strong> by about ${year}.`
      : "It assumes that people use less at home than they would without it.";
  return html`<p class="headline small" data-headline="reliance">
      ${
        dependsOnHome
          ? "On its own figures, this plan works only if people use less water."
          : "This plan counts on people using less water."
      }
    </p>
    <p>
      ${change} If those extra savings did not happen and everything else in the plan did, this zone
      would ${outcome(withoutHome, planned)}.
    </p>
    <p class="how">
      This is a simple subtraction from the plan’s own figures. In practice a company would adjust
      its plan, for example by finding other supplies or restricting use in a drought.
    </p>`;
}

/**
 * @param {number} withoutHome
 * @param {number} planned
 */
function outcome(withoutHome, planned) {
  const without = headline({ value: withoutHome });
  const amount = `${formatAmount(withoutHome)} million litres a day`;
  const instead = headline({ value: planned });
  if (instead.state === "short") {
    return `be ${amount} short, instead of ${formatAmount(planned)}`;
  }
  const plannedText =
    instead.state === "even" ? "just enough" : `${formatAmount(planned)} to spare`;
  if (without.state === "even") return `have just enough, instead of ${plannedText}`;
  return without.state === "short"
    ? html`<strong>be ${amount} short</strong>, instead of having ${plannedText}`
    : `still have ${amount} to spare, instead of ${formatAmount(planned)}`;
}

/**
 * @param {SummarySupply} supply
 * @param {SiteData} data
 */
export function summaryMeaning({ nation, boundary, regions }, { advice }) {
  return html`<section>
    <h3 id="meaning" tabindex="-1">What this means for you</h3>
    <p>
      The figures found for this area do not show how much its plan depends on people using less
      water. In England, where they are published, savings at home are a large part of most plans.
    </p>
    ${whatYouCanDo(boundary?.company ?? regions[0].provider, nation, advice)}
  </section>`;
}

/**
 * @param {string} company
 * @param {Nation} nation
 * @param {Advice} advice
 */
function whatYouCanDo(company, nation, { companies, nations }) {
  const plan = companies[company]?.plan;
  const hasStatutoryPlan = nation === "England" || nation === "Wales";
  return html`<h4>What you can do</h4>
    <ul>
      <li>
        <strong>Use less water at home.</strong> A standard shower head uses 10 to 15 litres a
        minute, and a leaking toilet can waste up to 400 litres a day, says Waterwise. Advice:
        ${nations[nation].save.map((item, index) => html`${index > 0 && "; "}${link(item)}`)}.
      </li>
      <li>
        <strong>See what is planned.</strong> Your water here comes from ${company}.
        ${plan ? html`Read its plan: ${link(plan)}.` : "Look for the water resources plan on its website."}
      </li>
      ${
        hasStatutoryPlan &&
        html`<li>
          <strong>Have your say.</strong> Companies must consult the public on their next draft
          plans, which are due to go to government in February 2028.
        </li>`
      }
    </ul>`;
}
