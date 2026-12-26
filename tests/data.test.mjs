// Checks the published data files against totals from the original sources.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as M from "../site/app/model.js";

const read = (f) => JSON.parse(readFileSync(new URL(`../site/data/${f}`, import.meta.url)));
const england = read("england.json"), rivers = read("rivers.json"), regions = read("regions.json");
const zones = Object.values(england.zones);
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ""} ${a} is not within ${tol} of ${b}`);

test("English zone balances add up to the source workbook's national totals", () => {
  assert.equal(zones.length, 99);
  const sum = (w, y) => zones.reduce((t, z) => t + M.balance(z, y, w).value, 0);
  near(sum("baseline", 2035), -2368.5, 1);
  near(sum("baseline", 2050), -4897.2, 1); // published as "nearly 5 billion litres"
  near(sum("plan", 2035), 1030.0, 1);
  near(sum("plan", 2050), 886.0, 1);
});
test("supply minus demand minus margin equals the published balance everywhere", () => {
  for (const z of zones) for (const w of ["baseline", "plan"]) for (const y of [2035, 2050]) {
    const b = M.balance(z, y, w); near(b.supply - b.need, b.value, 0.1, z.name);
  }
});
test("driver bars add up to the change in balance", () => {
  for (const z of zones) for (const w of ["baseline", "plan"]) for (const y of [2035, 2050]) {
    const d = M.drivers(z, y, w); near(d.items.reduce((t, i) => t + i.value, 0), d.total, 0.15, `${z.name} ${w} ${y}`);
  }
});
test("Irish zone shortfalls match the total in the Study Area M report", () => {
  const w = regions.wexford_wicklow; assert.equal(w.zones.length, 26);
  near(w.zones.reduce((t, z) => t + z.shortfall[0], 0), 13.83, 0.01);
  near(w.zones.reduce((t, z) => t + z.shortfall[5], 0), 18.524, 0.01);
});
test("every gauge has flows and rainfall for both windows, with ordered ranges", () => {
  assert.equal(rivers.stations.length, 200);
  for (const s of rivers.stations) for (const w of ["2035", "2050"])
    for (const r of [...Object.values(s.flow[w]), ...Object.values(s.rain[w]), ...Object.values(s.pet[w])])
      assert.ok(r.lo <= r.mid && r.mid <= r.hi && r.n >= 12, `${s.id} ${w}`);
});
test("every source id used in the regions file is in the register", () => {
  const ids = new Set(read("sources.json").map((s) => s.id));
  for (const r of Object.values(regions.regions)) for (const s of r.sources) assert.ok(ids.has(s), s);
  for (const s of [regions.wexford_wicklow.source, ...regions.ireland_climate.sources]) assert.ok(ids.has(s), s);
});
