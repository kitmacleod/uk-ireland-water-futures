/** How far a zone's plan depends on people using less water. */

import { YEAR_INDEX, balance } from "./balance.ts";
import type { Driver, Reliance, Year, Zone } from "../types.ts";

/** Volumes smaller than this, in million litres a day, are treated as nothing. */
const NOTHING = 0.05;

/**
 * What the plan adds in one year compared with "nothing more is done", and what would be left if
 * the extra savings at home did not happen. The items add up to `total`.
 *
 * The last step is a subtraction and not a forecast: a company that missed its savings would
 * change other parts of its plan.
 */
export function planReliance(zone: Zone, year: Year): Reliance {
  const index = YEAR_INDEX[year];
  const { baseline, plan } = zone;
  const cut = (
    component: "household" | "nonhousehold" | "leakage" | "demand" | "headroom" | "supply",
  ) => baseline[component][index] - plan[component][index];

  const home = cut("household");
  const business = cut("nonhousehold");
  const leakage = cut("leakage");
  const otherDemand = cut("demand") - home - business - leakage;
  const planned = balance(zone, year, "plan").value;
  const withoutHome = planned - home;

  const items: Driver[] = [
    { id: "home", label: "People using less at home", value: home },
    { id: "business", label: "Businesses and services using less", value: business },
    { id: "leakage", label: "Fewer leaks", value: leakage },
    { id: "supply", label: "New and changed supplies", value: -cut("supply") },
    { id: "margin", label: "Safety margin and other demand", value: cut("headroom") + otherDemand },
  ];
  return {
    items,
    total: planned - balance(zone, year, "baseline").value,
    home,
    planned,
    withoutHome,
    dependsOnHome: planned > -NOTHING && withoutHome < -NOTHING,
    litresNow: plan.pcc[0],
    litresThen: plan.pcc[index],
  };
}
