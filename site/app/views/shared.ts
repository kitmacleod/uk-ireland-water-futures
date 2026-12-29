/** Pieces of page used by more than one view. */

import { CHOSEN_POINT } from "../state.ts";
import { html } from "../html.ts";
import type { Link, Place, Source } from "../types.ts";

/** The collated English plans, in `data/sources.yaml`. */
export const WRMP24_SOURCE = "ea_wrmp24";

export function link({ text, url }: Link) {
  return html`<a href="${url}">${text}</a>`;
}

/**
 * The "Source: …" line under a set of figures.
 * @param ids Ids from `data/sources.yaml`.
 */
export function sourceLine(ids: string[], sources: Record<string, Source>) {
  const links = ids.map((id, index) => {
    const { url, publisher, name } = sources[id];
    return html`${index > 0 && "; "}<a href="${url}">${publisher}: ${name}</a>`;
  });
  return html`<p class="source">Source: ${links}</p>`;
}

/** @returns Whether the place was picked on the map and so has no name of its own. */
export function isUnnamed(place: Place | null): boolean {
  return place?.name === CHOSEN_POINT;
}
