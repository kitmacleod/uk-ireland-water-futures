/** The spreadsheet download for one zone. */

import { formatPlanYear } from "../format.js";

/** @import { CaseFigures, Zone } from "../types.js" */

/** @type {{ key: "baseline" | "plan", label: string }[]} */
const CASES = [
  { key: "baseline", label: "nothing more is done" },
  { key: "plan", label: "plan delivered" },
];
const DEFAULT_UNIT = "million litres per day";
const OTHER_UNITS = new Map([
  ["pcc", "litres per person per day"],
  ["population", "thousand people"],
]);

/** @param {string | number | null} value */
function toCell(value) {
  return typeof value === "number" ? value : `"${String(value ?? "").replaceAll('"', '""')}"`;
}

/**
 * One row for each case and component, one column for each year.
 * @param {string} zoneId
 * @param {Zone} zone
 * @param {number[]} years
 */
export function zoneCsv(zoneId, zone, years) {
  const header = ["zone_id", "zone", "company", "case", "component", "unit"];
  /** @type {(string | number | null)[][]} */
  const rows = [[...header, ...years.map((year) => formatPlanYear(year, "-"))]];
  for (const { key, label } of CASES) {
    for (const [component, series] of Object.entries(zone[key])) {
      const unit = OTHER_UNITS.get(component) ?? DEFAULT_UNIT;
      rows.push([zoneId, zone.name, zone.company, label, component, unit, ...series]);
    }
  }
  return rows.map((row) => `${row.map(toCell).join(",")}\n`).join("");
}
