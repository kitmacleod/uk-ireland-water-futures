/** Small helpers for reading and changing the page. */

import type { SafeHtml } from "./html.ts";

/**
 * Find an element that the page must have. Failing here names the missing element, instead of
 * giving a vague error later.
 */
export function requireElement<T extends Element = HTMLElement>(
  selector: string,
  root: ParentNode = document,
): T {
  const element = root.querySelector(selector);
  if (!element) throw new Error(`The page has no element matching ${selector}`);
  return element as unknown as T;
}

/** Replace an element's contents. Accepts only escaped markup from the `html` tag. */
export function setHtml(element: Element, content: SafeHtml) {
  element.innerHTML = content.markup;
}
