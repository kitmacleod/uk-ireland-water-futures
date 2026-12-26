/** Working out which water supply figures describe a place. */

import { findArea, nearest } from "./geography.js";

/** @import { Nation, Place, SiteData, Supply } from "../types.js" */
/** @typedef {Pick<SiteData, "england" | "zones" | "land" | "regions" | "places">} SupplyData */

/** A point outside every outline and this far from every known place is treated as sea. */
const FURTHEST_FROM_PLACE_KM = 10;

/** Nations that the zone boundary file does not cover. */
const NATIONS_WITHOUT_ZONES = new Set(["Scotland", "Northern Ireland", "Ireland"]);

/** Zones on the map that have no open forecast: the start of their id, and the summary to show. */
const SUMMARY_BY_ZONE_PREFIX = Object.entries({
  HDD: "hafren",
  DCW: "wales",
  SWWIOS: "scilly",
  AWSSHB: "humber_bank",
  UUXBAR: "barepot",
});

/** Ireland is not here because its summary depends on the county. */
const SUMMARY_BY_NATION = new Map([
  ["Scotland", "scotland"],
  ["Wales", "wales"],
  ["Northern Ireland", "ni"],
]);

/**
 * The nation and Irish county at a point. The outlines are simplified, so a coastal point can fall
 * just outside them. It then takes these details from the nearest known place.
 *
 * @param {Place} place
 * @param {SupplyData} data
 * @param {boolean} isOnLand Whether the point is already known to be on land.
 * @returns {{ nation: Nation, county: string } | null} `null` at sea.
 */
function findNation(place, { land, places }, isOnLand) {
  const area = findArea(land, place);
  if (area) return { nation: area.nation, county: area.nation === "Ireland" ? area.name : "" };
  const [{ item: neighbour, km }] = nearest(place, places);
  return km <= FURTHEST_FROM_PLACE_KM || isOnLand ? neighbour : null;
}

/**
 * @param {Place} place
 * @param {SupplyData} data
 * @returns {string} The zone's id, or empty if no zone boundary contains the place.
 */
function findZoneId(place, { zones }) {
  if (place.zone) return place.zone;
  if (place.nation && NATIONS_WITHOUT_ZONES.has(place.nation)) return "";
  return findArea(zones, place)?.id ?? "";
}

/**
 * @param {Place} place
 * @param {SupplyData} data
 * @returns {{ nation: Nation, county: string, zoneId: string } | null} `null` at sea.
 */
function identifyArea(place, data) {
  const zoneId = findZoneId(place, data);
  const { nation, county = "" } = place;
  const isComplete = nation && (nation !== "Ireland" || county);
  const area = isComplete ? { nation, county } : findNation(place, data, Boolean(zoneId));
  if (!area) return null;

  if (area.nation === "England" && !zoneId) {
    // Every part of England has a zone, so this is a small gap between simplified boundaries.
    const placesWithZones = data.places.filter(({ zone }) => zone);
    const [{ item: neighbour }] = nearest(place, placesWithZones);
    return { nation: area.nation, county: area.county, zoneId: neighbour.zone };
  }
  return { nation: area.nation, county: area.county, zoneId };
}

/**
 * Ids of the published summaries that cover an area, most relevant first.
 * @param {{ nation: Nation, county: string, zoneId: string }} area
 * @param {Record<string, string[]>} irishCounties
 * @returns {string[]}
 */
function summaryIds({ nation, county, zoneId }, irishCounties) {
  const byZone = SUMMARY_BY_ZONE_PREFIX.find(([prefix]) => zoneId.startsWith(prefix));
  if (byZone) return [byZone[1]];
  if (nation === "Ireland") return irishCounties[county] ?? [];
  const byNation = SUMMARY_BY_NATION.get(nation);
  return byNation ? [byNation] : [];
}

/**
 * The best supply figures for a place: a zone forecast where one is published, otherwise the
 * summaries that cover it.
 *
 * @param {Place} place
 * @param {SupplyData} data
 * @returns {Supply | null} `null` when the point is at sea or nothing covers it.
 */
export function findSupply(place, data) {
  const area = identifyArea(place, data);
  if (!area) return null;
  const { nation, county, zoneId } = area;

  const zone = data.england.zones[zoneId];
  if (zone) return { kind: "zone", nation, county, zoneId, zone };

  const ids = summaryIds(area, data.regions.ireland_counties);
  if (!ids.length) return null;
  const boundary = data.zones.features.find(({ properties }) => properties.id === zoneId);
  return {
    kind: "summary",
    nation,
    county,
    zoneId: zoneId || null,
    boundary: boundary?.properties ?? null,
    regions: ids.map((id) => data.regions.regions[id]),
  };
}
