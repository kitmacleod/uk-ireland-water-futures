/** Number, year and river wording shared by every view. */

const LOCALE = "en-GB";
const MINUS = "\u2212";

/** A volume without its sign: whole numbers from 10 up, more digits below that. */
export function formatAmount(value: number) {
  const size = Math.abs(value);
  if (size >= 10) return Math.round(size).toLocaleString(LOCALE);
  return size.toFixed(size > 0 && size < 0.1 ? 2 : 1);
}

/** A change with an explicit plus or minus. Values that round to zero have no sign. */
export function formatSigned(value: number, digits: number = 1) {
  const size = Math.abs(value).toFixed(digits);
  if (Number(size) === 0) return size;
  return (value > 0 ? "+" : MINUS) + size;
}

export function formatWhole(value: number) {
  return value.toLocaleString(LOCALE);
}

/** A table cell with one decimal place. */
export function formatCell(value: number | null | undefined) {
  if (value === null || value === undefined) return "not given";
  return value
    .toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    .replace("-", MINUS);
}

/** A count of people, in millions once it is large enough. */
export function formatPeople(count: number) {
  return count >= 1e6 ? `${(count / 1e6).toFixed(1)} million` : formatWhole(count);
}

/** A plan year, which runs from April to March: 2035 becomes "2035–36". */
export function formatPlanYear(year: number, dash: string = "\u2013") {
  return `${year}${dash}${String(year + 1).slice(2)}`;
}

/** "River Thames at Kingston", but "Tweed Water at …" for names that already say what they are. */
export function formatGaugeName({ river, name }: { river: string; name: string }) {
  const prefix = /water|burn|brook|beck|stream/i.test(river) ? "" : "River ";
  return `${prefix}${river} at ${name}`;
}
