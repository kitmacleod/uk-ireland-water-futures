/** Pieces of page used by more than one view. */

import { CHOSEN_POINT } from "../state.js";
import { html } from "../html.js";

/** @import { Link, Place, Source } from "../types.js" */

/** The collated English plans, in `data/sources.yaml`. */
export const WRMP24_SOURCE = "ea_wrmp24";

/** @param {Link} link */
export function link({ text, url }) {
  return html`<a href="${url}">${text}</a>`;
}

/**
 * The "Source: …" line under a set of figures.
 * @param {string[]} ids Ids from `data/sources.yaml`.
 * @param {Record<string, Source>} sources
 */
export function sourceLine(ids, sources) {
  const links = ids.map((id, index) => {
    const { url, publisher, name } = sources[id];
    return html`${index > 0 && "; "}<a href="${url}">${publisher}: ${name}</a>`;
  });
  return html`<p class="source">Source: ${links}</p>`;
}

/**
 * @param {Place | null} place
 * @returns {boolean} Whether the place was picked on the map and so has no name of its own.
 */
export function isUnnamed(place) {
  return place?.name === CHOSEN_POINT;
}
