/** Finding a place from what someone types. All of this runs in the browser. */

/** @import { IndexedPlace } from "../types.js" */

const SHORTEST_SEARCH = 2;
const SHORTEST_FUZZY_SEARCH = 4;
/** Names this long can have two mistakes instead of one. */
const LONG_NAME = 7;
const CITY = 50_000;
const MUCH_LARGER = 20;
const NO_MATCH = Infinity;

/**
 * Lower case, without accents, hyphens, apostrophes or full stops, and with "Saint" as "St".
 * @param {string} text
 */
function normalise(text) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/-/g, " ")
    .replace(/[’'.]/g, "")
    .replace(/\bsaint /g, "st ")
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
 * Places with exactly this name. More than one means that the name alone is not enough.
 * @param {IndexedPlace[]} places
 * @param {string} text
 */
export function exactPlaces(places, text) {
  const query = normalise(text);
  return places
    .filter(({ name, also }) => normalise(name) === query || normalise(also) === query)
    .sort((a, b) => b.population - a.population);
}

/**
 * Whether the first of several namesakes is so much larger that nobody needs to be asked: Leeds the
 * city, not Leeds the village in Kent.
 * @param {IndexedPlace[]} namesakes Largest first.
 */
export function isObvious([first, second]) {
  return first.population > CITY && first.population > MUCH_LARGER * second.population;
}

/**
 * Where each place is, in enough detail to tell it from the others in the list.
 * @param {IndexedPlace[]} places
 * @param {Record<string, string>} zoneNames Supply zone names by id.
 */
export function areaLabels(places, zoneNames) {
  return places.map((place) => {
    const { name, county, area, nation, zone } = place;
    if (county) return `County ${county}, ${nation}`;
    if (area) return `${area}, ${nation}`;
    const hasNamesake = places.some((other) => other !== place && other.name === name);
    const zoneName = zoneNames[zone];
    return hasNamesake && zoneName ? `${zoneName} supply zone, ${nation}` : nation;
  });
}

/**
 * Number of single-letter changes between two words, or `limit + 1` once it is clearly more.
 * Swapping two neighbouring letters counts as one change.
 * @param {string} a
 * @param {string} b
 * @param {number} limit
 */
function editDistance(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  /** @type {number[]} */
  let beforeLast = [];
  let last = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + cost);
      const isSwap = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1];
      if (isSwap) row[j] = Math.min(row[j], beforeLast[j - 2] + 1);
    }
    [beforeLast, last] = [last, row];
  }
  return last[b.length];
}

/**
 * Places with a similar name, for when nothing matches: "Camebridge" finds Cambridge.
 * @param {IndexedPlace[]} places
 * @param {string} text
 * @param {number} [limit]
 */
export function similarPlaces(places, text, limit = 5) {
  const query = normalise(text);
  if (query.length < SHORTEST_FUZZY_SEARCH) return [];
  const allowed = query.length < LONG_NAME ? 1 : 2;
  return places
    .map((place) => ({ place, changes: editDistance(normalise(place.name), query, allowed) }))
    .filter(({ changes }) => changes <= allowed)
    .sort((a, b) => a.changes - b.changes || b.place.population - a.place.population)
    .slice(0, limit)
    .map(({ place }) => place);
}

/**
 * Whether the text is an Irish Eircode, such as "D02 X285". The first three characters alone
 * count only where no UK postcode district could start with the same letter.
 * @param {string} text
 */
export function isEircode(text) {
  const compact = text.toUpperCase().replace(/\s+/g, "");
  return /^(?:[AC-FHKNPRTV-Y]\d[\dW][\dAC-FHKNPRTV-Y]{4}|[ACDFHKPRTVXY]\d[\dW])$/.test(compact);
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
