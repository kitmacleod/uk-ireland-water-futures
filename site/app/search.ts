/** The search box: suggestions while typing, and place names or postcodes on submit. */

import { requireElement, setHtml } from "./dom.ts";
import { html } from "./html.ts";
import {
  areaLabels,
  exactPlaces,
  isEircode,
  isObvious,
  postcodeDistrict,
  searchPlaces,
  similarPlaces,
} from "./model/places.ts";
import { findDistrict } from "./postcodes.ts";
import type { IndexedPlace, Place } from "./types.ts";

/**
 * A text box with a list of suggestions, following the ARIA combobox pattern.
 * https://www.w3.org/WAI/ARIA/apg/patterns/combobox/
 */
export class PlaceSearch {
  private readonly places: IndexedPlace[];
  private readonly zoneNames: Record<string, string>;
  private readonly onChoose: (place: Place) => void;
  private readonly input = requireElement<HTMLInputElement>("#place-input");
  private readonly list = requireElement("#place-list");
  private readonly message = requireElement("#search-message");
  private options: IndexedPlace[] = [];
  /** Position of the highlighted suggestion, or -1 for none. */
  private activeIndex = -1;
  /** Goes up with each search, so that a slow postcode reply cannot replace a newer choice. */
  private searchNumber = 0;

  /** @param zoneNames Supply zone names by id, to tell namesakes apart. */
  constructor(
    places: IndexedPlace[],
    zoneNames: Record<string, string>,
    onChoose: (place: Place) => void,
  ) {
    this.places = places;
    this.zoneNames = zoneNames;
    this.onChoose = onChoose;

    this.input.addEventListener("input", () => this.suggest());
    this.input.addEventListener("keydown", (event) => this.onKeydown(event));
    this.input.addEventListener("blur", () => this.closeList());
    this.list.addEventListener("pointerdown", (event) => this.onListPress(event));
    requireElement("#place-form").addEventListener("submit", (event) => {
      event.preventDefault();
      this.submit();
    });
  }

  /** Show a message under the box, and drop any postcode search still under way. */
  setMessage(text: string) {
    this.searchNumber += 1;
    this.message.textContent = text;
  }

  /** Put a name in the box when a place was chosen some other way. */
  setText(text: string) {
    this.input.value = text;
    this.setMessage("");
  }

  suggest() {
    this.setMessage("");
    const { value } = this.input;
    this.showList(postcodeDistrict(value) ? [] : searchPlaces(this.places, value));
  }

  showList(places: IndexedPlace[]) {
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

  highlight(index: number) {
    this.activeIndex = index;
    [...this.list.children].forEach((item, i) =>
      item.setAttribute("aria-selected", String(i === index)),
    );
    if (index >= 0) this.input.setAttribute("aria-activedescendant", `opt-${index}`);
    else this.input.removeAttribute("aria-activedescendant");
  }

  onKeydown(event: KeyboardEvent) {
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

  onListPress(event: Event) {
    const item = (event.target as Element).closest("li");
    if (!item) return;
    event.preventDefault(); // Keeps the focus in the box, so the list does not close first.
    this.choose(this.options[[...this.list.children].indexOf(item)]);
  }

  choose(place: IndexedPlace) {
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

  /** The text is not the whole name of a place, so never guess which place was meant. */
  submitInexact(text: string) {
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

  /** Open the list and wait for a choice. */
  ask(places: IndexedPlace[], question: string) {
    this.input.focus(); // The button may have taken the focus, and the list closes without it.
    this.showList(places);
    this.setMessage(question);
  }

  async choosePostcode(district: string) {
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

function suggestion({ name }: IndexedPlace, area: string, index: number) {
  return html`<li role="option" id="opt-${index}" aria-selected="false">
    ${name} <span>${area}</span>
  </li>`;
}
