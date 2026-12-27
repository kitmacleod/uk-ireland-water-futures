/** A scale bar and a north arrow for the map. */

import { setHtml } from "./dom.js";
import { html } from "./html.js";
import { roundDistance } from "./model/geography.js";

const LONGEST_BAR_PX = 130;
const SEGMENTS = 4;
/** Below this width the middle label would touch the last one. */
const MIDDLE_LABEL_PX = 90;

/**
 * Put an element in a corner of a Leaflet map.
 * @param {L.Map} map
 * @param {L.ControlPosition} position
 * @param {string} className
 */
function addCorner(map, position, className) {
  const element = L.DomUtil.create("div", className);
  const control = new L.Control({ position });
  control.onAdd = () => element;
  control.addTo(map);
  return element;
}

/**
 * A bar in alternating segments, measured across the middle of the map. The map projection
 * stretches places further north, so the bar is redrawn whenever the map moves.
 * @param {L.Map} map
 */
export function addScaleBar(map) {
  const element = addCorner(map, "bottomleft", "map-scale");

  function draw() {
    const { x, y } = map.getSize().divideBy(2);
    const metres = map.distance(
      map.containerPointToLatLng([x - LONGEST_BAR_PX / 2, y]),
      map.containerPointToLatLng([x + LONGEST_BAR_PX / 2, y]),
    );
    const longestKm = metres / 1000;
    if (!longestKm) return; // The map has no size yet.
    const km = roundDistance(longestKm);
    const width = Math.round((LONGEST_BAR_PX * km) / longestKm);
    setHtml(
      element,
      html`<div role="img" aria-label="Scale: the bar is ${km} kilometres long">
        <div class="labels" style="width:${width}px">
          <span style="left:0">0</span>
          ${width >= MIDDLE_LABEL_PX && html`<span style="left:50%">${km / 2}</span>`}
          <span style="left:100%">${km} km</span>
        </div>
        <div class="bar" style="width:${width}px">
          ${Array.from({ length: SEGMENTS }, () => html`<i></i>`)}
        </div>
      </div>`,
    );
  }

  map.on("moveend zoomend resize", draw);
  draw();
}

/**
 * The map never rotates, so north is always up.
 * @param {L.Map} map
 */
export function addNorthArrow(map) {
  const element = addCorner(map, "topright", "map-north");
  setHtml(
    element,
    html`<svg viewBox="0 0 20 34" role="img" aria-label="North is up">
      <path d="M10 0L18 20L10 15L2 20z" />
      <text x="10" y="33" text-anchor="middle">N</text>
    </svg>`,
  );
}
