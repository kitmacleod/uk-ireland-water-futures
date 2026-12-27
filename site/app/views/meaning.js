/** "What this means for you": how the plan depends on water use at home, and what people can do. */

import { driverBars } from "../charts/driver-bars.js";
import { formatAmount } from "../format.js";
import { html } from "../html.js";
import { balance, headline, wholePercent } from "../model/balance.js";
import { planReliance } from "../model/reliance.js";
import { link } from "./shared.js";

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
    ? `If nothing more is done, this zone would have about ${wholePercent(baseline)}% of the water it needs in a dry year around ${year}.`
    : `Even if nothing more is done, this zone would have enough water in a dry year around ${year}.`;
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
      ? "The company’s plan would close the gap, but counts on people using less at home."
      : "The company’s plan keeps it that way, but counts on people using less at home.";
  }
  return isShort ? "The company’s plan would close the gap." : "";
}

/**
 * @param {ZoneSupply} supply
 * @param {State} state
 * @param {SiteData} data
 */
export function zoneMeaning({ zone, nation }, { year }, { advice }) {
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
    <h4>Who has to act</h4>
    <p>
      Not only households. The ${link(DELIVERY_PLAN)} expects companies to fit smart meters and fix
      leaks, and government to bring in water labels for products. In 2024–25, home use was “far
      above the starting points” in company plans (${link(PERFORMANCE_REVIEW)}).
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
    return html`<p>This plan adds almost no extra savings at home by ${year}.</p>`;
  }
  const [now, then] = [litresNow, litresThen].map(Math.round);
  const change =
    then < now
      ? html`Home use would fall from <strong>${now}</strong> litres a person a day in 2025 to
          <strong>${then}</strong> in about ${year}.`
      : "Home use would be lower than without the plan.";
  return html`<p class="headline small" data-headline="reliance">
      ${
        dependsOnHome
          ? "On its own figures, this plan works only if people use less water."
          : "This plan counts on people using less water."
      }
    </p>
    <p>
      ${change} Without the plan’s extra savings at home, but with everything else in it, this zone
      would ${outcome(withoutHome, planned)}.
    </p>
    <p class="how">
      This is a subtraction from the plan’s figures, not a forecast. A company would adjust its
      plan.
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
      No figures were found for how much the plan here depends on people using less water. In
      England, three in four zones depend on it by 2050.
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
        <strong>Use less.</strong> A standard shower uses 10 to 15 litres a minute, and a leaking
        toilet can waste up to 400 a day, says Waterwise. Advice:
        ${nations[nation].save.map((item, index) => html`${index > 0 && "; "}${link(item)}`)}.
      </li>
      <li>
        <strong>See the plan</strong> from
        ${company}${plan ? html`: ${link(plan)}` : ", on its website"}.
      </li>
      ${
        hasStatutoryPlan &&
        html`<li>
          <strong>Have your say</strong> when companies consult on their next draft plans, due in
          February 2028.
        </li>`
      }
    </ul>`;
}
