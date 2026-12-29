import assert from "node:assert/strict";
import test from "node:test";
import { findSupply } from "../../site/app/model/supply.ts";
import type { Nation, Place, SummarySupply } from "../../site/app/types.ts";
import { findPlace, siteData } from "../helpers.ts";

const supplyOf = (place: Partial<Place>) => findSupply(place as Place, siteData);

test("places match the right zone or summary", () => {
  assert.equal(supplyOf(findPlace("London", "England"))!.zoneId, "TWSLND");
  assert.equal(supplyOf(findPlace("Leeds", "England"))!.zoneId, "YWSGRD");

  const summaries: [string, Nation, string][] = [
    ["Hereford", "England", "wales"],
    ["Wrexham", "Wales", "hafren"],
    ["Edinburgh", "Scotland", "scotland"],
    ["Derry", "Northern Ireland", "ni"],
    ["Cork", "Ireland", "ie_sw"],
    ["Galway", "Ireland", "ie_nw"],
  ];
  for (const [name, nation, id] of summaries) {
    const { regions } = supplyOf(findPlace(name, nation)) as SummarySupply;
    assert.equal(regions[0], siteData.regions.regions[id], name);
  }
});

test("map clicks resolve from coordinates alone, and the sea gives nothing", () => {
  assert.equal(supplyOf({ lat: 50.12, lon: -5.54 })!.zoneId, "SWWCLF");
  assert.equal(supplyOf({ lat: 53.27, lon: -9.05 })!.nation, "Ireland");
  assert.equal(supplyOf({ lat: 55.0, lon: 2.5 }), null);
});

test("every place in the index has figures or a published summary", () => {
  for (const place of siteData.places) {
    const supply = supplyOf(place);
    if (supply?.kind === "zone") continue;
    assert.ok(
      supply?.regions.length && supply.regions.every(({ headline }) => headline),
      place.name,
    );
  }
});

test("every zone on the map without a forecast has a summary", () => {
  for (const { id } of siteData.zones.features.map(({ properties }) => properties)) {
    const supply = supplyOf({ lat: 52, lon: -1, nation: "England", zone: id });
    if (supply?.kind !== "zone") assert.ok(supply?.regions[0]?.headline, id);
  }
});

test("an area that nothing covers gives no result instead of an error", () => {
  assert.equal(supplyOf({ lat: 54.2, lon: -4.5, nation: "Isle of Man" as Nation }), null);
});
