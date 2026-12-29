import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { planReliance } from "../../site/app/model/reliance.ts";
import type { Year } from "../../site/app/types.ts";
import { siteData } from "../helpers.ts";

const zones = Object.values(siteData.england.zones);
const YEARS: Year[] = [2035, 2050];

test("where the plan finds the water adds up to the difference between the cases", () => {
  for (const zone of zones) {
    for (const year of YEARS) {
      const { items, total, home, planned, withoutHome } = planReliance(zone, year);
      const sum = items.reduce((soFar, { value }) => soFar + value!, 0);
      assert.ok(Math.abs(sum - total) < 0.15, `${zone.name} ${year}: ${sum} is not ${total}`);
      assert.ok(Math.abs(planned - home - withoutHome) < 0.001, zone.name);
    }
  }
});

test("the methodology counts the zones that depend on savings at home correctly", () => {
  const page = readFileSync(new URL("../../site/methodology.qmd", import.meta.url), "utf8");
  const [in2035, in2050] = YEARS.map(
    (year) => zones.filter((zone) => planReliance(zone, year).dependsOnHome).length,
  );
  assert.ok(page.includes(`**${in2035} of the 99 zones**`), `${in2035} in 2035`);
  assert.ok(page.includes(`**${in2050} of the 99** in 2050`), `${in2050} in 2050`);
});

test("every company has a link to its plan, except the one that is parked", () => {
  const { companies, zone_notes: notes } = siteData.advice;
  const boundaries = siteData.zones.features
    .filter(({ properties }) => !siteData.england.zones[properties.id])
    .map(({ properties }) => properties.company);
  const all = new Set([...zones.map(({ company }) => company), ...boundaries]);
  const missing = [...all].filter((company) => !companies[company]);
  assert.deepEqual(missing, ["South West Water"]);
  for (const id of Object.keys(notes)) assert.ok(siteData.england.zones[id], id);
});
