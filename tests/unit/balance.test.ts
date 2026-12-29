import assert from "node:assert/strict";
import test from "node:test";
import { drivers, equivalentPeople, headline, wholePercent } from "../../site/app/model/balance.ts";
import type { Zone } from "../../site/app/types.ts";
import { siteData } from "../helpers.ts";

const { zones } = siteData.england;

test("wording follows the sign of the balance", () => {
  assert.equal(headline({ value: -514.3 }).text, "Short by 514 million litres a day");
  assert.equal(headline({ value: 2.34 }).text, "2.3 million litres a day to spare");
  assert.equal(headline({ value: 0.01 }).state, "even");
});

test("equivalent people uses the zone's own use per person, to two figures", () => {
  // Only the figures that the function reads.
  const zoneUsing = (pcc: number[]) => ({ plan: { pcc } }) as Zone;
  const zone = zoneUsing(Array(25).fill(125));
  assert.equal(equivalentPeople(zone, 2035, "plan", -1), 8000);
  assert.equal(equivalentPeople(zone, 2035, "plan", 1.234), 9900);
  assert.equal(equivalentPeople(zone, 2035, "plan", 0), 0);
  assert.equal(equivalentPeople(zoneUsing([]), 2035, "plan", 1), null);
});

test("a driver that was never published is blank, not zero", () => {
  const value = (zoneId: string, id: string) =>
    drivers(zones[zoneId], 2035).items.find((d) => d.id === id)!.value;
  assert.equal(value("SVTRTL", "climate"), null);
  assert.equal(value("SVTRTL", "rivers"), null);
  assert.equal(typeof value("TWSLND", "climate"), "number");
});

test("a shortfall never shows as having all the water needed", () => {
  assert.equal(wholePercent({ value: -0.1, percentMet: 99.97 }), 99);
  assert.equal(wholePercent({ value: 0.1, percentMet: 100.03 }), 100);
});
