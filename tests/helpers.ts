// Reads the published data files the way the site does.
import { readFileSync } from "node:fs";
import { joinGauges, unpackPlaces } from "../site/app/data.ts";
import type { GaugeRecord, Nation, SiteData, Source } from "../site/app/types.ts";

/** The caller says what the file holds. JSON is not checked against the type. */
export const readData = <T>(file: string): T =>
  JSON.parse(readFileSync(new URL(`../site/data/${file}`, import.meta.url), "utf8")) as T;

export const siteData: SiteData = {
  england: readData("england.json"),
  zones: readData("zones.geojson"),
  land: readData("land.geojson"),
  regions: readData("regions.json"),
  advice: readData("advice.json"),
  gauges: joinGauges({
    canari: readData<{ stations: GaugeRecord[] }>("canari.json").stations,
    eflag: readData<{ stations: GaugeRecord[] }>("rivers.json").stations,
  }),
  groundwater: readData("groundwater.json"),
  places: unpackPlaces(readData("places.json")),
  sources: Object.fromEntries(
    readData<Source[]>("sources.json").map((source) => [source.id, source]),
  ),
};

export const findPlace = (name: string, nation: Nation) =>
  siteData.places.find((place) => place.name === name && place.nation === nation)!;
