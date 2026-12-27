/**
 * What the page remembers, and how it is written in the link.
 *
 * The place, year and view are kept after the `#`, which browsers never send to a server.
 */

/** @import { Place, State } from "./types.js" */

/** Name given to a point picked on the map. */
export const CHOSEN_POINT = "Chosen point";
/** The detailed view was first called "expert", so links made then still work. */
const DETAILED_VIEW_NAMES = ["detailed", "expert"];
/** Links hold four decimal places, about 10 metres. */
const SAME_PLACE_DEGREES = 0.001;

/** @returns {State} */
export function initialState() {
  return {
    place: null,
    year: 2035,
    view: "simple",
    mapCase: "baseline",
    gaugeId: null,
    boreholeName: null,
    compare: [],
  };
}

/**
 * Read a link. Anything missing or malformed falls back to its default.
 * @param {string} hash
 * @param {Place[]} places The index, so that a known place keeps its zone and county.
 * @returns {Pick<State, "place" | "year" | "view">}
 */
export function parseHash(hash, places) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  return {
    year: params.get("year") === "2050" ? 2050 : 2035,
    view: DETAILED_VIEW_NAMES.includes(params.get("view") ?? "") ? "detailed" : "simple",
    place: parsePlace(params, places),
  };
}

/**
 * @param {URLSearchParams} params
 * @param {Place[]} places
 * @returns {Place | null}
 */
function parsePlace(params, places) {
  const position = params.get("at")?.split(",") ?? [];
  if (position.length !== 2 || position.some((part) => !part.trim())) return null;
  const [lat, lon] = position.map(Number);
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return null;

  const name = params.get("place") || CHOSEN_POINT;
  const known = places.find(
    (place) =>
      place.name === name &&
      Math.abs(place.lat - lat) < SAME_PLACE_DEGREES &&
      Math.abs(place.lon - lon) < SAME_PLACE_DEGREES,
  );
  return known ?? { name, lat, lon };
}

/**
 * The link for the current state. `parseHash` reads it back.
 * @param {Pick<State, "place" | "year" | "view">} state
 */
export function formatHash({ place, year, view }) {
  const params = new URLSearchParams();
  if (place) {
    params.set("place", place.name);
    params.set("at", `${place.lat.toFixed(4)},${place.lon.toFixed(4)}`);
  }
  params.set("year", String(year));
  params.set("view", view);
  return `#${params}`;
}
