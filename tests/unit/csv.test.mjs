import assert from "node:assert/strict";
import test from "node:test";
import { zoneCsv } from "../../site/app/model/csv.js";
import { siteData } from "../helpers.mjs";

test("CSV has a header and one row for each component and case", () => {
  const { years, zones } = siteData.england;
  const zone = zones.TWSLND;
  const rows = zoneCsv("TWSLND", zone, years).trim().split("\n");
  const components = Object.keys(zone.baseline).length + Object.keys(zone.plan).length;
  assert.equal(rows.length, 1 + components);
  assert.match(rows[0], /"2025-26".*"2049-50"$/);
  assert.equal(new Set(rows.map((row) => row.split(",").length)).size, 1);
});
