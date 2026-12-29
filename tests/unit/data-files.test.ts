// Checks the published data files against totals from the original sources.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { balance, drivers } from "../../site/app/model/balance.ts";
import type { Case, ProjectionId, Range, Year, YearKey, Zone } from "../../site/app/types.ts";
import { siteData } from "../helpers.ts";

const { gauges, groundwater, regions, sources } = siteData;
const zones = Object.values(siteData.england.zones);
const CASES: Case[] = ["baseline", "plan"];
const YEARS: Year[] = [2035, 2050];
const YEAR_KEYS: YearKey[] = ["2035", "2050"];
/** The files also give the number of model runs, which the site does not use. */
type CountedRange = Range & { n: number };

function assertNear(actual: number, expected: number, tolerance: number, label = "") {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label} ${actual} is not within ${tolerance} of ${expected}`,
  );
}
const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0);

function forEveryResult(check: (zone: Zone, year: Year, whichCase: Case) => void) {
  for (const zone of zones) {
    for (const whichCase of CASES) for (const year of YEARS) check(zone, year, whichCase);
  }
}

test("English zone balances add up to the source workbook's national totals", () => {
  assert.equal(zones.length, 99);
  const national = (whichCase: Case, year: Year) =>
    total(zones.map((zone) => balance(zone, year, whichCase).value));
  assertNear(national("baseline", 2035), -2368.5, 1);
  assertNear(national("baseline", 2050), -4897.2, 1); // Published as "nearly 5 billion litres".
  assertNear(national("plan", 2035), 1030.0, 1);
  assertNear(national("plan", 2050), 886.0, 1);
});

test("supply minus demand minus margin equals the published balance everywhere", () => {
  forEveryResult((zone, year, whichCase) => {
    const { supply, need, value } = balance(zone, year, whichCase);
    assertNear(supply - need, value, 0.1, zone.name);
  });
});

test("driver bars add up to the change in balance", () => {
  forEveryResult((zone, year, whichCase) => {
    const { items, total: change } = drivers(zone, year, whichCase);
    const sum = total(items.map(({ value }) => value ?? 0));
    assertNear(sum, change, 0.15, `${zone.name} ${whichCase} ${year}`);
  });
});

test("Irish zone shortfalls match the total in the Study Area M report", () => {
  const { years, zones: irishZones } = regions.wexford_wicklow;
  const shortfall = (year: number) =>
    total(irishZones.map((zone) => zone.shortfall[years.indexOf(year)]));
  assert.equal(irishZones.length, 26);
  assert.ok(years.includes(2035), "the site shows 2035");
  assertNear(shortfall(2019), 13.83, 0.01);
  assertNear(shortfall(2044), 18.524, 0.01);
});

test("every gauge has flows and rainfall for both windows, with ordered ranges", () => {
  const covered = (id: ProjectionId) => gauges.filter(({ projections }) => projections[id]);
  assert.equal(covered("eflag").length, 200);
  assert.equal(covered("canari").length, 645); // The source has 646, and one dries up in the baseline.
  assert.equal(gauges.length, 657);
  const all = gauges.flatMap(({ id, projections }) =>
    Object.values(projections).map((projection) => ({ id, ...projection })),
  );
  for (const { id, flow, rain, pet } of all) {
    for (const year of YEAR_KEYS) {
      for (const group of [flow, rain, pet]) {
        for (const { lo, mid, hi, n } of Object.values(group[year]) as CountedRange[]) {
          assert.ok(lo <= mid && mid <= hi && n >= 12, `${id} ${year}`);
          assert.ok(lo >= -100 && hi < 200, `${id} ${year} has a believable range`);
        }
      }
    }
  }
});

test("every borehole and groundwater area has ordered ranges for both windows", () => {
  const { boreholes, bodies } = groundwater;
  assert.equal(boreholes.length, 53); // The source has 54, and one has a doubtful position.
  assert.equal(new Set(boreholes.map(({ name }) => name)).size, 53, "names pick a borehole");
  assert.equal(bodies.length, 558);
  const all = [
    ...boreholes.map(({ name, level }) => ({ name, ranges: level })),
    ...bodies.map(({ name, recharge }) => ({ name, ranges: recharge })),
  ];
  for (const { name, ranges } of all) {
    for (const year of YEAR_KEYS) {
      for (const { lo, mid, hi, n } of Object.values(ranges[year]) as CountedRange[]) {
        assert.ok(lo <= mid && mid <= hi && n === 12, `${name} ${year}`);
      }
    }
  }
});

test("every source id used in the regions file is in the register", () => {
  const used = [
    ...Object.values(regions.regions).flatMap((region) => region.sources),
    ...regions.ireland_climate.sources,
    regions.wexford_wicklow.source,
  ];
  for (const id of used) assert.ok(sources[id], id);
});

test("the worked example in the methodology matches the data", () => {
  const page = readFileSync(new URL("../../site/methodology.qmd", import.meta.url), "utf8");
  const london = siteData.england.zones.TWSLND;
  const format = (value: number) =>
    (value < 0 ? "−" : "") +
    Math.abs(value).toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  for (const component of ["supply", "demand", "headroom", "balance"] as const) {
    const [baseline, plan] = CASES.map((whichCase) => format(london[whichCase][component][10]));
    const row = new RegExp(`\\| \\**${baseline}\\** \\| \\**${plan}\\** \\|`);
    assert.match(page, row, component);
  }
});
