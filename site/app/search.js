/** The search box: suggestions while typing, and place names or postcodes on submit. */

import { requireElement, setHtml } from "./dom.js";
import { html } from "./html.js";
import { postcodeDistrict, searchPlaces } from "./model/places.js";
import { findDistrict } from "./postcodes.js";

/** @import { IndexedPlace, Place } from "./types.js" */

/**
 * A text box with a list of suggestions, following the ARIA combobox pattern.
 * https://www.w3.org/WAI/ARIA/apg/patterns/combobox/
 */
export class PlaceSearch {
  /**
   * @param {IndexedPlace[]} places
   * @param {(place: Place) => void} onChoose
   */
  constructor(places, onChoose) {
    this.places = places;
    this.onChoose = onChoose;
    /** @type {HTMLInputElement} */
    this.input = requireElement("#place-input");
    this.list = requireElement("#place-list");
    this.message = requireElement("#search-message");
    /** @type {IndexedPlace[]} */
    this.options = [];
    /** Position of the highlighted suggestion, or -1 for none. */
    this.activeIndex = -1;
    /** Goes up with each search, so that a slow postcode reply cannot replace a newer choice. */
    this.searchNumber = 0;

    this.input.addEventListener("input", () => this.suggest());
    this.input.addEventListener("keydown", (event) => this.onKeydown(event));
    this.input.addEventListener("blur", () => this.closeList());
    this.list.addEventListener("pointerdown", (event) => this.onListPress(event));
    requireElement("#place-form").addEventListener("submit", (event) => {
      event.preventDefault();
      this.submit();
    });
  }

  /**
   * Show a message under the box, and drop any postcode search still under way.
   * @param {string} text
   */
  setMessage(text) {
    this.searchNumber += 1;
    this.message.textContent = text;
  }

  /**
   * Put a name in the box when a place was chosen some other way.
   * @param {string} text
   */
  setText(text) {
    this.input.value = text;
    this.setMessage("");
  }

  suggest() {
    this.setMessage("");
    const { value } = this.input;
    this.options = postcodeDistrict(value) ? [] : searchPlaces(this.places, value);
    this.activeIndex = -1;
    this.input.removeAttribute("aria-activedescendant");
    setHtml(this.list, html`${this.options.map(suggestion)}`);
    this.list.hidden = !this.options.length;
    this.input.setAttribute("aria-expanded", String(this.options.length > 0));
  }

  closeList() {
    this.list.hidden = true;
    this.input.setAttribute("aria-expanded", "false");
    this.highlight(-1);
  }

  /** @param {number} index */
  highlight(index) {
    this.activeIndex = index;
    [...this.list.children].forEach((item, i) =>
      item.setAttribute("aria-selected", String(i === index)),
    );
    if (index >= 0) this.input.setAttribute("aria-activedescendant", `opt-${index}`);
    else this.input.removeAttribute("aria-activedescendant");
  }

  /** @param {KeyboardEvent} event */
  onKeydown(event) {
    if (event.key === "Escape") this.closeList();
    if (this.list.hidden) return;
    const count = this.options.length;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      this.highlight((this.activeIndex + 1) % count);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      this.highlight(this.activeIndex > 0 ? this.activeIndex - 1 : count - 1);
    }
  }

  /** @param {Event} event */
  onListPress(event) {
    const item = /** @type {Element} */ (event.target).closest("li");
    if (!item) return;
    event.preventDefault(); // Keeps the focus in the box, so the list does not close first.
    this.choose(this.options[[...this.list.children].indexOf(item)]);
  }

  /** @param {IndexedPlace} place */
  choose(place) {
    this.setText(place.name);
    this.closeList();
    this.onChoose(place);
  }

  submit() {
    const text = this.input.value.trim();
    const district = postcodeDistrict(text);
    if (district) {
      this.choosePostcode(district);
      return;
    }
    const place = this.options[this.activeIndex] ?? searchPlaces(this.places, text)[0];
    if (place) this.choose(place);
    else if (text) {
      this.setMessage(
        `No place called “${text}” in the index. Try a nearby town, or click the map.`,
      );
    } else this.setMessage("Type a town or postcode first.");
  }

  /** @param {string} district */
  async choosePostcode(district) {
    this.closeList();
    this.setMessage(`Finding ${district}…`);
    const thisSearch = this.searchNumber;
    try {
      const place = await findDistrict(district);
      if (thisSearch !== this.searchNumber) return;
      if (!place) {
        this.setMessage(`No postcode district called ${district}. Check it, or type a town.`);
        return;
      }
      this.setMessage(
        `Showing the centre of ${district}. Click the map if you live near a boundary.`,
      );
      this.onChoose(place);
    } catch (error) {
      console.error(error);
      if (thisSearch !== this.searchNumber) return;
      this.setMessage("The postcode service did not answer. Type a town or click the map instead.");
    }
  }
}

/**
 * @param {IndexedPlace} place
 * @param {number} index
 */
function suggestion({ name, county, nation }, index) {
  const area = county ? `County ${county}, ${nation}` : nation;
  return html`<li role="option" id="opt-${index}" aria-selected="false">
    ${name} <span>${area}</span>
  </li>`;
}
