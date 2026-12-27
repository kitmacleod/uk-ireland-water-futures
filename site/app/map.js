/**
 * The map of supply zones. Leaflet is loaded by the page as the global `L`. Colours are variables
 * from `theme.scss`, so the browser changes them between light and dark by itself.
 */

import { requireElement, setHtml } from "./dom.js";
import { html } from "./html.js";
import { addNorthArrow, addScaleBar } from "./map-controls.js";
import { balance, headline } from "./model/balance.js";

/** @import { NearbyGauge, Place, Point, SiteData, State, ZoneArea } from "./types.js" */

/**
 * Corners of the UK and Ireland.
 * @type {[[number, number], [number, number]]}
 */
const START_BOUNDS = [
  [49.9, -10.4],
  [58.8, 1.8],
];
const PLACE_ZOOM = 8;
const CREDIT = "Zones: Environment Agency. Outlines: Natural Earth.";

/** Colour bands for the balance as a percentage of need. `below` is the top of each band. */
const BANDS = [
  { below: -20, colour: "--short-2", label: "Short: over 20%" },
  { below: -10, colour: "--short-1", label: "10–20%" },
  { below: 0, colour: "--short-0", label: "under 10%" },
  { below: 10, colour: "--spare-0", label: "Spare: under 10%" },
  { below: Infinity, colour: "--spare-1", label: "over 10%" },
];
const NO_FIGURES = { colour: "--map-none", label: "No figures" };

export class ZoneMap {
  /**
   * @param {SiteData} data
   * @param {State} state Read each time the map is drawn, never changed here.
   * @param {(point: Point) => void} onPick Called when someone clicks the map.
   */
  constructor(data, state, onPick) {
    this.data = data;
    this.state = state;
    /**
     * The zone to outline.
     * @type {string | null}
     */
    this.pickedZoneId = null;
    /** @type {L.CircleMarker | null} */
    this.placeMarker = null;

    this.map = L.map("map", {
      zoomSnap: 0.25,
      minZoom: 4.5,
      maxZoom: 11,
      scrollWheelZoom: false,
    }).fitBounds(START_BOUNDS);
    this.map.attributionControl.setPrefix(false).addAttribution(CREDIT);
    addScaleBar(this.map);
    addNorthArrow(this.map);
    this.addLand();
    this.zones = L.geoJSON(data.zones, {
      style: (feature) => this.zoneStyle(feature?.properties),
      onEachFeature: ({ properties }, layer) =>
        layer.bindTooltip(() => this.tooltip(properties), { sticky: true }),
    }).addTo(this.map);
    this.gaugeMarkers = L.layerGroup().addTo(this.map);
    this.map.on("click", ({ latlng }) => onPick({ lat: latlng.lat, lon: latlng.lng }));
    this.drawLegend();
  }

  /** Outlines of the nations and Irish counties, in their own pane below the zones. */
  addLand() {
    this.map.createPane("land").style.zIndex = "300";
    L.geoJSON(this.data.land, {
      pane: "land",
      interactive: false,
      style: {
        color: "var(--map-line)",
        weight: 0.8,
        fillColor: "var(--map-land)",
        fillOpacity: 1,
      },
    }).addTo(this.map);
  }

  drawLegend() {
    setHtml(
      requireElement("#map-legend"),
      html`${[...BANDS, NO_FIGURES].map(
        ({ colour, label }) => html`<li><i style="background:var(${colour})"></i>${label}</li>`,
      )}`,
    );
  }

  /**
   * @param {string} zoneId
   * @returns {string} Name of the colour in `theme.scss`.
   */
  zoneColour(zoneId) {
    const zone = this.data.england.zones[zoneId];
    if (!zone) return NO_FIGURES.colour;
    const { percentOfNeed } = balance(zone, this.state.year, this.state.mapCase);
    const band = BANDS.find(({ below }) => percentOfNeed < below);
    return band?.colour ?? NO_FIGURES.colour;
  }

  /**
   * @param {ZoneArea} zone
   * @returns {L.PathOptions}
   */
  zoneStyle({ id }) {
    const isPicked = id === this.pickedZoneId;
    return {
      color: `var(${isPicked ? "--ink" : "--map-line"})`,
      weight: isPicked ? 2.5 : 0.7,
      fillColor: `var(${this.zoneColour(id)})`,
      fillOpacity: 1,
    };
  }

  /** @param {ZoneArea} zone */
  tooltip({ id, name, company }) {
    const zone = this.data.england.zones[id];
    const result = zone
      ? headline(balance(zone, this.state.year, this.state.mapCase)).text
      : "No open zone figures yet";
    return html`<strong>${name}</strong><br />${company}<br />${result}`.markup;
  }

  /**
   * Recolour the zones for the current year and case, and outline one of them.
   * @param {string | null} [pickedZoneId]
   */
  updateZones(pickedZoneId = this.pickedZoneId) {
    this.pickedZoneId = pickedZoneId;
    this.zones.setStyle((feature) => this.zoneStyle(feature?.properties));
    this.zones.eachLayer((layer) => {
      const zone = /** @type {L.Polygon} */ (layer);
      if (zone.feature?.properties.id === pickedZoneId) zone.bringToFront();
    });
    requireElement("#map-year").textContent = String(this.state.year);
  }

  /** Remove the markers for the last place. */
  clearPlace() {
    this.gaugeMarkers.clearLayers();
    this.placeMarker?.remove();
    this.placeMarker = null;
  }

  /**
   * Mark a place and the river gauges near it.
   * @param {Place} place
   * @param {{ nearby: NearbyGauge[], shown: NearbyGauge | null }} gauges
   */
  showPlace({ lat, lon }, { nearby, shown }) {
    this.clearPlace();
    this.placeMarker = L.circleMarker([lat, lon], {
      radius: 7,
      color: "var(--paper)",
      weight: 2,
      fillColor: "var(--ink)",
      fillOpacity: 1,
      interactive: false,
    }).addTo(this.map);
    for (const option of nearby) {
      const isShown = option === shown;
      L.circleMarker([option.gauge.lat, option.gauge.lon], {
        radius: isShown ? 6 : 4,
        color: "var(--ink)",
        weight: 1.5,
        fillColor: `var(${isShown ? "--water" : "--paper"})`,
        fillOpacity: 1,
        interactive: false,
      }).addTo(this.gaugeMarkers);
    }
  }

  /** @param {Point} point */
  centreOn({ lat, lon }) {
    this.map.setView([lat, lon], PLACE_ZOOM, { animate: false });
  }
}
