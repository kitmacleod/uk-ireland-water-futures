/**
 * Safe HTML templates.
 *
 * Every value put into an `html` template is escaped unless it came from another `html`
 * template. Place names can arrive in a shared link, so views must build markup this way.
 */

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Markup that is safe to put on the page. Only the `html` tag creates it. */
export class SafeHtml {
  readonly markup: string;

  constructor(markup: string) {
    this.markup = markup;
  }

  toString() {
    return this.markup;
  }
}

function toMarkup(value: unknown): string {
  if (value instanceof SafeHtml) return value.markup;
  if (Array.isArray(value)) return value.map(toMarkup).join("");
  if (value === null || value === undefined || value === false) return "";
  return String(value).replace(
    /[&<>"']/g,
    (character) => ENTITIES[character as keyof typeof ENTITIES],
  );
}

/**
 * Template tag. Arrays are joined; `null`, `undefined` and `false` print nothing, so
 * `${condition && html`…`}` works. Use `String(flag)` where the word "false" is wanted.
 */
export function html(strings: TemplateStringsArray, ...values: unknown[]): SafeHtml {
  return new SafeHtml(String.raw({ raw: strings }, ...values.map(toMarkup)));
}
