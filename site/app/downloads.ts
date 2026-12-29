/** Collecting figures for the spreadsheet downloads, and saving them as files. */

import { loadClimate } from "./data.ts";
import { environmentCsv, zonesCsv } from "./model/csv.ts";
import { nearest } from "./model/geography.ts";
import { chooseGroundwater } from "./views/groundwater.ts";
import { chooseGauges } from "./views/rivers.ts";
import type { Nation, Place, SiteData, State, Zone } from "./types.ts";

/** Nations that the four-pathway climate data does not cover. */
const NATIONS_WITHOUT_CLIMATE = new Set(["Ireland", "Northern Ireland"]);

function saveFile(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000); // Gives the download time to start.
}

/** @param name Start of the file name. */
export function downloadZones(
  name: string,
  zones: Record<string, Zone>,
  { england, sources }: SiteData,
) {
  saveFile(`${name}-supply-demand.csv`, zonesCsv(zones, england.years, sources));
}

/**
 * Save the river, groundwater and climate figures shown for a place.
 * @throws If the climate file does not load, so that nobody gets a file with a part missing.
 */
export async function downloadEnvironment(
  nation: Nation,
  state: State & { place: Place },
  { gauges, groundwater, sources }: SiteData,
) {
  const { place, gaugeId, boreholeName } = state;
  const { shown } = chooseGauges(place, nation, gaugeId, gauges);
  const water = chooseGroundwater(place, nation, boreholeName, groundwater);
  const climate = NATIONS_WITHOUT_CLIMATE.has(nation) ? null : await loadClimate();
  const figures = {
    gauge: shown && shown.gauge,
    borehole: water?.shown?.borehole ?? null,
    body: water && water.body,
    climate: climate && {
      pathways: climate.pathways,
      cell: nearest(place, climate.cells)[0].item,
    },
  };
  saveFile("rivers-groundwater-climate.csv", environmentCsv(figures, sources));
}
