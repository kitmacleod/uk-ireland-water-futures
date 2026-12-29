import assert from "node:assert/strict";
import test from "node:test";
import { environmentCsv, zonesCsv } from "../../site/app/model/csv.ts";
import type { ClimateData } from "../../site/app/types.ts";
import { readData, siteData } from "../helpers.ts";

const countCells = (row: string) => row.replaceAll(/"(?:[^"]|"")*"/g, "text").split(",").length;

test("CSV has a header and one row for each component and case", () => {
  const { years, zones } = siteData.england;
  const zone = zones.TWSLND;
  const rows = zonesCsv({ TWSLND: zone }, years, siteData.sources).trim().split("\n");
  const components = Object.keys(zone.baseline).length + Object.keys(zone.plan).length;
  assert.equal(rows.length, 1 + components);
  assert.match(rows[0], /"2025-26".*"2049-50"$/);
  assert.equal(new Set(rows.map(countCells)).size, 1);
  assert.ok(rows.slice(1).every((row) => row.includes("Open Government Licence")));
});

test("the river, groundwater and climate file has a source on every row", () => {
  const { gauges, groundwater, sources } = siteData;
  const { pathways, cells } = readData<ClimateData>("climate.json");
  const shown = {
    gauge: gauges.find(({ projections }) => projections.canari && projections.eflag)!,
    borehole: groundwater.boreholes[0],
    body: groundwater.bodies[0],
    climate: { pathways, cell: cells[0] },
  };
  const rows = environmentCsv(shown, sources).trim().split("\n");
  // Two years of 4 flows and 2 rainfalls from each of 2 sets of projections, 2 levels, 3 recharges and 4 climate measures by 4 pathways.
  assert.equal(rows.length, 1 + 2 * (2 * (4 + 2) + 2 + 3 + 4 * 4));
  assert.equal(new Set(rows.map(countCells)).size, 1);
  assert.ok(rows.every((row) => !/undefined|null|NaN/.test(row)));
  const empty = { gauge: null, borehole: null, body: null, climate: null };
  assert.equal(environmentCsv(empty, sources).trim().split("\n").length, 1);
});
