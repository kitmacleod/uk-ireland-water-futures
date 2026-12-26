import assert from "node:assert/strict";
import test from "node:test";
import { html } from "../../site/app/html.js";

test("values are escaped, so a link cannot add markup to the page", () => {
  const name = `<img src=x onerror="alert('hi')">`;
  assert.equal(
    html`<p title="${name}">${name}</p>`.markup,
    `<p title="${"&lt;img src=x onerror=&quot;alert(&#39;hi&#39;)&quot;&gt;"}">` +
      "&lt;img src=x onerror=&quot;alert(&#39;hi&#39;)&quot;&gt;</p>",
  );
});

test("nested templates and arrays are not escaped twice", () => {
  const items = ["a & b", "c"].map((text) => html`<li>${text}</li>`);
  // Not written as markup, because the formatter would add spaces between the tags.
  assert.equal(html`${items}`.markup, "<li>a &amp; b</li><li>c</li>");
});

test("empty values print nothing, but zero is kept", () => {
  assert.equal(html`${null}${undefined}${false}${0}`.markup, "0");
});
