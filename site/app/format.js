/** Number, year and river wording shared by every view. */

const LOCALE = "en-GB";
const MINUS = "\u2212";

/**
 * A volume without its sign: whole numbers from 10 up, more digits below that.
 * @param {number} value
 */
export function formatAmount(value) {
  const size = Math.abs(value);
  if (size >= 10) return Math.round(size).toLocaleString(LOCALE);
  return size.toFixed(size > 0 && size < 0.1 ? 2 : 1);
}

/**
 * A change with an explicit plus or minus. Values that round to zero have no sign.
 * @param {number} value
 * @param {number} [digits]
 */
export function formatSigned(value, digits = 1) {
  const size = Math.abs(value).toFixed(digits);
  if (Number(size) === 0) return size;
  return (value > 0 ? "+" : MINUS) + size;
}

/** @param {number} value */
export function formatWhole(value) {
  return value.toLocaleString(LOCALE);
}

/**
 * A table cell with one decimal place.
 * @param {number | null | undefined} value
 */
export function formatCell(value) {
  if (value === null || value === undefined) return "not given";
  return value
    .toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    .replace("-", MINUS);
}

/**
 * A count of people, in millions once it is large enough.
 * @param {number} count
 */
export function formatPeople(count) {
  return count >= 1e6 ? `${(count / 1e6).toFixed(1)} million` : formatWhole(count);
}

/**
 * A plan year, which runs from April to March: 2035 becomes "2035–36".
 * @param {number} year
 * @param {string} [dash]
 */
export function formatPlanYear(year, dash = "\u2013") {
  return `${year}${dash}${String(year + 1).slice(2)}`;
}

/**
 * "River Thames at Kingston", but "Tweed Water at …" for names that already say what they are.
 * @param {{ river: string, name: string }} gauge
 */
export function formatGaugeName({ river, name }) {
  const prefix = /water|burn|brook|beck|stream/i.test(river) ? "" : "River ";
  return `${prefix}${river} at ${name}`;
}
