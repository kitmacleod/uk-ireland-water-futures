/** Loading the site's data files. */

import type {
  Advice,
  ClimateData,
  Gauge,
  GaugeRecord,
  GroundwaterData,
  IndexedPlace,
  ProjectionId,
  RegionData,
  SiteData,
  Source,
} from "./types.ts";

/** A file of river projections. */
interface GaugeFile {
  stations: GaugeRecord[];
}
/** Rows of values, in the order that `fields` gives. */
interface PlaceFile {
  fields: string[];
  places: unknown[][];
}

/**
 * The caller says what the file holds. The files are checked by `tests/unit/data-files.test.ts`,
 * not here.
 */
async function loadJson<T>(file: string): Promise<T> {
  const response = await fetch(`data/${file}`);
  if (!response.ok) throw new Error(`Could not load ${file}: HTTP ${response.status}`);
  return response.json();
}

/**
 * `places.json` lists each place as a row of values to keep the file small. Its `fields` give the
 * order.
 */
export function unpackPlaces({ fields, places }: PlaceFile): IndexedPlace[] {
  return places.map(
    (row) => Object.fromEntries(fields.map((field, index) => [field, row[index]])) as IndexedPlace,
  );
}

/** One list of gauges from the two sets of projections. Most gauges are in both. */
export function joinGauges({ canari, eflag }: Record<ProjectionId, GaugeRecord[]>): Gauge[] {
  const gauges: Map<number, Gauge> = new Map();
  const add = (projectionId: ProjectionId, list: GaugeRecord[]) => {
    for (const { flow, rain, pet, models, ...about } of list) {
      const gauge = gauges.get(about.id) ?? { ...about, projections: {} };
      gauge.projections[projectionId] = { flow, rain, pet, models };
      gauges.set(about.id, gauge);
    }
  };
  add("canari", canari);
  add("eflag", eflag);
  return [...gauges.values()];
}

/** Everything the page needs before it can show a result. */
export async function loadSiteData(): Promise<SiteData> {
  const [england, canari, eflag, groundwater, zones, land, regions, advice, places, sources] =
    await Promise.all([
      loadJson<SiteData["england"]>("england.json"),
      loadJson<GaugeFile>("canari.json"),
      loadJson<GaugeFile>("rivers.json"),
      loadJson<GroundwaterData>("groundwater.json"),
      loadJson<SiteData["zones"]>("zones.geojson"),
      loadJson<SiteData["land"]>("land.geojson"),
      loadJson<RegionData>("regions.json"),
      loadJson<Advice>("advice.json"),
      loadJson<PlaceFile>("places.json"),
      loadJson<Source[]>("sources.json"),
    ]);
  return {
    england,
    zones,
    land,
    regions,
    advice,
    gauges: joinGauges({ canari: canari.stations, eflag: eflag.stations }),
    groundwater,
    places: unpackPlaces(places),
    sources: Object.fromEntries(sources.map((source) => [source.id, source])),
  };
}

let climate: Promise<ClimateData> | undefined;

/** Climate squares, which only the detailed view needs. A failed load can be tried again. */
export function loadClimate() {
  climate ??= loadJson<ClimateData>("climate.json").catch((error) => {
    climate = undefined;
    throw error;
  });
  return climate;
}
