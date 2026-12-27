/** Collecting figures for the spreadsheet downloads, and saving them as files. */

import { loadClimate } from "./data.js";
import { environmentCsv, zonesCsv } from "./model/csv.js";
import { nearest } from "./model/geography.js";
import { chooseGroundwater } from "./views/groundwater.js";
import { chooseGauges } from "./views/rivers.js";

/** @import { Nation, Place, SiteData, State, Zone } from "./types.js" */

/** Nations that the four-pathway climate data does not cover. */
const NATIONS_WITHOUT_CLIMATE = new Set(["Ireland", "Northern Ireland"]);

/**
 * @param {string} name
 * @param {string} csv
 */
function saveFile(name, csv) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000); // Gives the download time to start.
}

/**
 * @param {string} name Start of the file name.
 * @param {Record<string, Zone>} zones
 * @param {SiteData} data
 */
export function downloadZones(name, zones, { england, sources }) {
  saveFile(`${name}-supply-demand.csv`, zonesCsv(zones, england.years, sources));
}

/**
 * Save the river, groundwater and climate figures shown for a place.
 * @param {Nation} nation
 * @param {State & { place: Place }} state
 * @param {SiteData} data
 * @throws If the climate file does not load, so that nobody gets a file with a part missing.
 */
export async function downloadEnvironment(nation, state, { gauges, groundwater, sources }) {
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
