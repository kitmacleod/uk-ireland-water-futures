/**
 * Safe HTML templates.
 *
 * Every value put into an `html` template is escaped unless it came from another `html`
 * template. Place names can arrive in a shared link, so views must build markup this way.
 */

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Markup that is safe to put on the page. Only the `html` tag creates it. */
export class SafeHtml {
  /** @param {string} markup */
  constructor(markup) {
    this.markup = markup;
  }

  toString() {
    return this.markup;
  }
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function toMarkup(value) {
  if (value instanceof SafeHtml) return value.markup;
  if (Array.isArray(value)) return value.map(toMarkup).join("");
  if (value === null || value === undefined || value === false) return "";
  return String(value).replace(
    /[&<>"']/g,
    (character) => ENTITIES[/** @type {keyof typeof ENTITIES} */ (character)],
  );
}

/**
 * Template tag. Arrays are joined; `null`, `undefined` and `false` print nothing, so
 * `${condition && html`…`}` works. Use `String(flag)` where the word "false" is wanted.
 *
 * @param {TemplateStringsArray} strings
 * @param {...unknown} values
 * @returns {SafeHtml}
 */
export function html(strings, ...values) {
  return new SafeHtml(String.raw({ raw: strings }, ...values.map(toMarkup)));
}
