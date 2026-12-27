/** The search box: suggestions while typing, and place names or postcodes on submit. */

import { requireElement, setHtml } from "./dom.js";
import { html } from "./html.js";
import {
  areaLabels,
  exactPlaces,
  isEircode,
  isObvious,
  postcodeDistrict,
  searchPlaces,
  similarPlaces,
} from "./model/places.js";
import { findDistrict } from "./postcodes.js";

/** @import { IndexedPlace, Place } from "./types.js" */

/**
 * A text box with a list of suggestions, following the ARIA combobox pattern.
 * https://www.w3.org/WAI/ARIA/apg/patterns/combobox/
 */
export class PlaceSearch {
  /**
   * @param {IndexedPlace[]} places
   * @param {Record<string, string>} zoneNames Supply zone names by id, to tell namesakes apart.
   * @param {(place: Place) => void} onChoose
   */
  constructor(places, zoneNames, onChoose) {
    this.places = places;
    this.zoneNames = zoneNames;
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
    this.showList(postcodeDistrict(value) ? [] : searchPlaces(this.places, value));
  }

  /** @param {IndexedPlace[]} places */
  showList(places) {
    this.options = places;
    this.activeIndex = -1;
    this.input.removeAttribute("aria-activedescendant");
    const labels = areaLabels(places, this.zoneNames);
    setHtml(
      this.list,
      html`${places.map((place, index) => suggestion(place, labels[index], index))}`,
    );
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
    if (isEircode(text)) {
      this.setMessage("Eircodes cannot be looked up yet. Type your town, or click the map.");
      return;
    }
    const picked = this.options[this.activeIndex];
    const exact = exactPlaces(this.places, text);
    if (picked) this.choose(picked);
    else if (exact.length > 1 && !isObvious(exact)) {
      this.ask(exact, `There are ${exact.length} places called ${exact[0].name}. Which one?`);
    } else if (exact.length) this.choose(exact[0]);
    else this.submitInexact(text);
  }

  /**
   * The text is not the whole name of a place, so never guess which place was meant.
   * @param {string} text
   */
  submitInexact(text) {
    const partial = searchPlaces(this.places, text);
    if (partial.length === 1) {
      this.choose(partial[0]);
      return;
    }
    const options = partial.length ? partial : similarPlaces(this.places, text);
    if (options.length) this.ask(options, `No place called “${text}”. Did you mean one of these?`);
    else if (text) {
      this.setMessage(
        `No place called “${text}” in the index. Try a nearby town, or click the map.`,
      );
    } else this.setMessage("Type a town or postcode first.");
  }

  /**
   * Open the list and wait for a choice.
   * @param {IndexedPlace[]} places
   * @param {string} question
   */
  ask(places, question) {
    this.input.focus(); // The button may have taken the focus, and the list closes without it.
    this.showList(places);
    this.setMessage(question);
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
 * @param {string} area
 * @param {number} index
 */
function suggestion({ name }, area, index) {
  return html`<li role="option" id="opt-${index}" aria-selected="false">
    ${name} <span>${area}</span>
  </li>`;
}
