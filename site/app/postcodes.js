/** Looking up the centre of a postcode district with postcodes.io. */

/** @import { Nation, Place } from "./types.js" */

const SERVICE = "https://api.postcodes.io/outcodes/";
const TIMEOUT_MS = 10_000;
const UK_NATIONS = ["England", "Wales", "Scotland", "Northern Ireland"];

/**
 * Only the district is sent, never the full postcode.
 *
 * @param {string} district Such as "TR18".
 * @returns {Promise<Place | null>} `null` if there is no such district.
 * @throws If the service does not answer in time or returns an error.
 */
export async function findDistrict(district) {
  const response = await fetch(SERVICE + encodeURIComponent(district), {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`postcodes.io answered with HTTP ${response.status}`);

  const { latitude: lat, longitude: lon, country } = (await response.json()).result;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  // Districts on a border list two countries. The map outlines then decide.
  const isCertain = country.length === 1 && UK_NATIONS.includes(country[0]);
  const nation = isCertain ? /** @type {Nation} */ (country[0]) : undefined;
  return { name: district, lat, lon, nation };
}
