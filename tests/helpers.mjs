// Reads the published data files the way the site does.
import { readFileSync } from "node:fs";
import { unpackPlaces } from "../site/app/data.js";

export const readData = (file) =>
  JSON.parse(readFileSync(new URL(`../site/data/${file}`, import.meta.url), "utf8"));

export const siteData = {
  england: readData("england.json"),
  zones: readData("zones.geojson"),
  land: readData("land.geojson"),
  regions: readData("regions.json"),
  advice: readData("advice.json"),
  gauges: readData("rivers.json").stations,
  groundwater: readData("groundwater.json"),
  places: unpackPlaces(readData("places.json")),
  sources: Object.fromEntries(readData("sources.json").map((source) => [source.id, source])),
};

export const findPlace = (name, nation) =>
  siteData.places.find((place) => place.name === name && place.nation === nation);
