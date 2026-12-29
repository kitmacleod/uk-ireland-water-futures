/** Supply and demand calculations for one English supply zone. */

import { formatAmount } from "../format.ts";
import type { Balance, Case, CaseFigures, Driver, Year, Zone } from "../types.ts";

/** Position of each year in the published series: plan years 2035-36 and 2049-50. */
export const YEAR_INDEX = Object.freeze({ 2035: 10, 2050: 24 });

export const CASE_LABELS: Readonly<Record<Case, string>> = Object.freeze({
  baseline: "If nothing more is done",
  plan: "If the plan is delivered",
});

/** Balances closer to zero than this, in million litres a day, are called even. */
const EVEN_WITHIN = 0.05;
const LITRES_PER_MEGALITRE = 1e6;

export function balance(zone: Zone, year: Year, whichCase: Case): Balance {
  const figures = zone[whichCase];
  const index = YEAR_INDEX[year];
  const supply = figures.supply[index];
  const demand = figures.demand[index];
  const headroom = figures.headroom[index];
  const value = figures.balance[index];
  const need = demand + headroom;
  return {
    value,
    supply,
    demand,
    headroom,
    need,
    percentOfNeed: (100 * value) / need,
    percentMet: (100 * supply) / need,
  };
}

/**
 * How much of the water needed is there, as a whole percentage. A shortfall is rounded down, so
 * that it never shows as 100%.
 */
export function wholePercent({ value, percentMet }: Pick<Balance, "value" | "percentMet">) {
  return value < 0 ? Math.floor(percentMet) : Math.round(percentMet);
}

/** The one-line result. Both views use it, so they can never disagree. */
export function headline({ value }: Pick<Balance, "value">): {
  state: "even" | "short" | "spare";
  text: string;
} {
  if (Math.abs(value) < EVEN_WITHIN) {
    return { state: "even", text: "Just enough, with nothing spare" };
  }
  return value < 0
    ? { state: "short", text: `Short by ${formatAmount(value)} million litres a day` }
    : { state: "spare", text: `${formatAmount(value)} million litres a day to spare` };
}

/**
 * How many people's home use equals a volume, at the zone's own use per person.
 * Rounded to two significant figures.
 * @param volume Million litres a day; the sign is ignored.
 * @returns `null` where use per person is not published.
 */
export function equivalentPeople(
  zone: Zone,
  year: Year,
  whichCase: Case,
  volume: number,
): number | null {
  const litresPerPerson = zone[whichCase].pcc[YEAR_INDEX[year]];
  if (!litresPerPerson) return null;
  const people = (Math.abs(volume) * LITRES_PER_MEGALITRE) / litresPerPerson;
  if (people === 0) return 0;
  const step = 10 ** Math.max(0, Math.floor(Math.log10(people)) - 1);
  return Math.round(people / step) * step;
}

/**
 * What moves the balance between 2025-26 and the chosen year. Negative values mean less spare
 * water, and the values add up to `total`. The method page explains the grouping.
 */
export function drivers(
  zone: Zone,
  year: Year,
  whichCase: Case = "baseline",
): { total: number; items: Driver[] } {
  const figures = zone[whichCase];
  const index = YEAR_INDEX[year];

  const change = (component: keyof CaseFigures) => {
    const series = figures[component];
    // Companies leave early years blank until a reduction begins, so a blank counts as zero.
    return (series?.[index] ?? 0) - (series?.[0] ?? 0);
  };
  const isPublished = (...components: (keyof CaseFigures)[]) =>
    components.some((component) => figures[component]?.some((value) => value !== null));

  const supply = change("supply");
  const climate = change("climate");
  const rivers = change("abstraction") + change("environment");
  const household = change("household");
  const business = change("nonhousehold");
  const leakage = change("leakage");
  const otherDemand = change("demand") - household - business - leakage;

  const supplyItems: Driver[] =
    whichCase === "baseline"
      ? [
          {
            id: "climate",
            label: "Climate change effect on supplies",
            value: isPublished("climate") ? climate : null,
          },
          {
            id: "rivers",
            label: "Leaving more water in rivers and the ground",
            value: isPublished("abstraction", "environment") ? rivers : null,
          },
          {
            id: "supply",
            label: "Other changes to supplies",
            value: supply - climate - rivers,
          },
        ]
      : [
          {
            id: "supply",
            label: "New and changed supplies, after climate change and river protection",
            value: supply,
          },
        ];

  return {
    total: figures.balance[index] - figures.balance[0],
    items: [
      { id: "home", label: "Water used at home", value: -household },
      { id: "business", label: "Water used by businesses and services", value: -business },
      { id: "leakage", label: "Leakage", value: -leakage },
      ...supplyItems,
      {
        id: "margin",
        label: "Safety margin and other demand",
        value: -change("headroom") - otherDemand,
      },
    ],
  };
}
