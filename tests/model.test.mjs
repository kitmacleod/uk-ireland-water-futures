import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as M from "../site/app/model.js";
const read = (f) => JSON.parse(readFileSync(new URL(`../site/data/${f}`, import.meta.url)));
const data = { england: read("england.json"), zones: read("zones.geojson"), land: read("land.geojson"), regions: read("regions.json"),
  places: read("places.json").places.map(([name, nation, county, lon, lat, population, zone, also]) => ({ name, nation, county, lon, lat, population, zone, also })) };
const place = (n, nation) => data.places.find((p) => p.name === n && p.nation === nation);

test("only the first half of a postcode is ever used", () => {
  assert.equal(M.postcodeDistrict("tr18 2ab"), "TR18"); assert.equal(M.postcodeDistrict("SW1A1AA"), "SW1A");
  assert.equal(M.postcodeDistrict("M1 1AE"), "M1"); assert.equal(M.postcodeDistrict("BT7"), "BT7");
  assert.equal(M.postcodeDistrict("Leeds"), null); assert.equal(M.postcodeDistrict("D02 X285"), null);
});
test("places match the right zone or summary", () => {
  assert.equal(M.locate(place("London", "England"), data).zoneId, "TWSLND");
  assert.equal(M.locate(place("Leeds", "England"), data).zoneId, "YWSGRD");
  assert.equal(M.locate(place("Hereford", "England"), data).regions[0].id, "wales");
  assert.equal(M.locate(place("Wrexham", "Wales"), data).regions[0].id, "hafren");
  assert.equal(M.locate(place("Edinburgh", "Scotland"), data).regions[0].id, "scotland");
  assert.equal(M.locate(place("Derry", "Northern Ireland"), data).regions[0].id, "ni");
  assert.equal(M.locate(place("Cork", "Ireland"), data).regions[0].id, "ie_sw");
  assert.equal(M.locate(place("Galway", "Ireland"), data).regions[0].id, "ie_nw");
});
test("map clicks resolve from coordinates alone, and the sea gives nothing", () => {
  assert.equal(M.locate({ lat: 50.12, lon: -5.54 }, data).zoneId, "SWWCLF");
  assert.equal(M.locate({ lat: 53.27, lon: -9.05 }, data).nation, "Ireland");
  assert.equal(M.locate({ lat: 55.0, lon: 2.5 }, data), null);
});
test("every place in the index gives a result", () => { for (const p of data.places) assert.ok(M.locate(p, data), p.name); });
test("search prefers exact and larger places, and ignores accents", () => {
  assert.equal(M.searchPlaces(data.places, "newport")[0].name, "Newport");
  assert.equal(M.searchPlaces(data.places, "dun laoghaire")[0].nation, "Ireland");
  assert.equal(M.searchPlaces(data.places, "gaillimh")[0].name, "Galway");
  assert.equal(M.searchPlaces(data.places, "londonderry")[0].name, "Derry");
  assert.deepEqual(M.searchPlaces(data.places, "zzzz"), []);
});
test("wording follows the sign of the balance", () => {
  assert.equal(M.headline({ value: -514.3 }).text, "Short by 514 million litres a day");
  assert.equal(M.headline({ value: 2.34 }).text, "2.3 million litres a day to spare");
  assert.equal(M.headline({ value: 0.01 }).state, "even");
});
test("CSV has a header and one row per component and case", () => {
  const z = data.england.zones.TWSLND, rows = M.zoneCsv("TWSLND", z, data.england.years).trim().split("\n");
  assert.equal(rows.length, 1 + Object.keys(z.baseline).length + Object.keys(z.plan).length);
  assert.equal(new Set(rows.map((r) => r.split(",").length)).size, 1);
});
