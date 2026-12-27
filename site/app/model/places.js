/** Finding a place from what someone types. All of this runs in the browser. */

/** @import { IndexedPlace } from "../types.js" */

const SHORTEST_SEARCH = 2;
const NO_MATCH = Infinity;

/**
 * Lower case, without accents, hyphens or apostrophes.
 * @param {string} text
 */
function normalise(text) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[-’']/g, " ")
    .trim();
}

/**
 * How well a name matches: 0 is exact, 1 starts with the text, 2 has a later word that does.
 * @param {string} name
 * @param {string} query Already normalised.
 */
function matchRank(name, query) {
  const text = normalise(name);
  if (text === query) return 0;
  if (text.startsWith(query)) return 1;
  return text.includes(` ${query}`) ? 2 : NO_MATCH;
}

/**
 * Places that match, best match first and then largest first.
 * @param {IndexedPlace[]} places
 * @param {string} text
 * @param {number} [limit]
 */
export function searchPlaces(places, text, limit = 8) {
  const query = normalise(text);
  if (query.length < SHORTEST_SEARCH) return [];
  return places
    .map((place) => ({
      place,
      rank: Math.min(
        matchRank(place.name, query),
        place.also ? matchRank(place.also, query) : NO_MATCH,
      ),
    }))
    .filter(({ rank }) => rank !== NO_MATCH)
    .sort((a, b) => a.rank - b.rank || b.place.population - a.place.population)
    .slice(0, limit)
    .map(({ place }) => place);
}

/**
 * The first half of a UK postcode: "TR18" from "TR18 2AB" or "TR18".
 * @param {string} text
 * @returns {string | null} `null` if the text is not a UK postcode.
 */
export function postcodeDistrict(text) {
  const compact = text.toUpperCase().replace(/\s+/g, "");
  const match = compact.match(/^([A-Z]{1,2}\d[A-Z\d]?)(?:\d[A-Z]{2})?$/);
  return match ? match[1] : null;
}
