/** Small helpers for reading and changing the page. */

/** @import { SafeHtml } from "./html.js" */

/**
 * Find an element that the page must have. Failing here names the missing element, instead of
 * giving a vague error later.
 *
 * @template {Element} [T=HTMLElement]
 * @param {string} selector
 * @param {ParentNode} [root]
 * @returns {T}
 */
export function requireElement(selector, root = document) {
  const element = root.querySelector(selector);
  if (!element) throw new Error(`The page has no element matching ${selector}`);
  return /** @type {T} */ (/** @type {unknown} */ (element));
}

/**
 * Replace an element's contents. Accepts only escaped markup from the `html` tag.
 * @param {Element} element
 * @param {SafeHtml} content
 */
export function setHtml(element, content) {
  element.innerHTML = content.markup;
}
