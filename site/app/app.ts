/**
 * The explorer page. This file connects the parts: it holds the state, answers clicks and
 * redraws. `docs/typescript.md` describes how the modules fit together.
 */

import { drawBalanceLines } from "./charts/balance-lines.ts";
import { loadClimate, loadSiteData } from "./data.ts";
import { requireElement, setHtml } from "./dom.ts";
import { downloadEnvironment, downloadZones } from "./downloads.ts";
import { ZoneMap } from "./map.ts";
import { YEAR_INDEX } from "./model/balance.ts";
import { findSupply } from "./model/supply.ts";
import { PlaceSearch } from "./search.ts";
import { CHOSEN_POINT, MOST_COMPARED, formatHash, initialState, parseHash } from "./state.ts";
import { notice, resultsView } from "./views/results.ts";
import { chooseGauges, climateTable } from "./views/rivers.ts";
import type { Case, Place, Point, SiteData, Supply, View, Year } from "./types.ts";

/** Below this width the results sit under the map, so a new place needs a scroll. */
const SIDE_BY_SIDE_WIDTH = 860;
const AT_SEA = "That point is at sea. Click on land.";

class Explorer {
  private readonly data: SiteData;
  private readonly state = initialState();
  private readonly root = requireElement("#explorer");
  private readonly results = requireElement("#results");
  private readonly map: ZoneMap;
  private readonly search: PlaceSearch;
  /** The link last written here, to tell our own changes from the back button or a new link. */
  private writtenHash = "";
  private hasCentredMap = false;

  constructor(data: SiteData) {
    this.data = data;
    this.readLink();
    this.map = new ZoneMap(data, this.state, (point) => this.pickPoint(point));
    const zoneNames = Object.fromEntries(
      data.zones.features.map(({ properties: { id, name } }) => [id, name]),
    );
    this.search = new PlaceSearch(data.places, zoneNames, (place) => this.showPlace(place));

    this.root.addEventListener("click", (event) => this.onClick(event));
    this.root.addEventListener("change", (event) => this.onChange(event));
    window.addEventListener("hashchange", () => {
      if (location.hash === this.writtenHash) return;
      this.readLink();
      this.search.setText(this.placeText());
      this.render({ hasNewPlace: true, isFromLink: true });
    });
    this.search.setText(this.placeText());
    this.render();
  }

  // ---------- state ----------

  readLink() {
    Object.assign(this.state, parseHash(location.hash, this.data.places, this.data.england.zones), {
      gaugeId: null,
      boreholeName: null,
    });
  }

  /** What the search box should say for the current place. A point on the map has no name. */
  placeText() {
    const { place } = this.state;
    return place && place.name !== CHOSEN_POINT ? place.name : "";
  }

  /**
   * @param isStep Whether the back button should return to what was shown before. True
   *    for a new place, and false for changes of year, view or comparison.
   */
  writeLink(isStep: boolean) {
    this.writtenHash = formatHash(this.state);
    if (this.writtenHash === location.hash) return;
    if (isStep) history.pushState(null, "", this.writtenHash);
    else history.replaceState(null, "", this.writtenHash);
  }

  /** Supply figures for the current place, or `null` if there is no place or it is at sea. */
  currentSupply() {
    return this.state.place && findSupply(this.state.place, this.data);
  }

  showPlace(place: Place) {
    this.state.place = place;
    this.state.gaugeId = null;
    this.state.boreholeName = null;
    this.render({ hasNewPlace: true });
  }

  pickPoint(point: Point) {
    const place = { name: CHOSEN_POINT, ...point };
    if (findSupply(place, this.data)) {
      this.search.setText("");
      this.showPlace(place);
    } else this.search.setMessage(AT_SEA);
  }

  // ---------- events ----------

  /** Buttons say what they do in `data-act`, and with which value in `data-value`. */
  onClick(event: Event) {
    const target = event.target as Element;
    const button: HTMLButtonElement | null = target.closest("button[data-act]");
    if (!button) return;
    const { act, value = "", nation } = button.dataset;
    switch (act) {
      case "year":
        this.state.year = Number(value) as Year;
        this.render();
        break;
      case "view":
        this.state.view = value as View;
        this.render();
        break;
      case "mapcase":
        this.state.mapCase = value as Case;
        this.updateButtons();
        this.map.updateZones();
        break;
      case "example":
        this.showExample(value, nation);
        break;
      case "csv":
        this.downloadCsv(value);
        break;
      case "jump":
        this.jumpTo(value);
        break;
      case "compare":
        this.addToComparison();
        break;
      case "uncompare":
        this.setComparison(this.state.compare.filter((id) => id !== value));
        break;
    }
  }

  onChange(event: Event) {
    const target = event.target as HTMLSelectElement;
    if (target.id === "gauge-pick") this.state.gaugeId = Number(target.value);
    else if (target.id === "borehole-pick") this.state.boreholeName = target.value;
    else return;
    this.render();
    requireElement(`#${target.id}`).focus(); // Drawing the results replaced the list.
  }

  showExample(name: string, nation?: string) {
    const place = this.data.places.find((p) => p.name === name && p.nation === nation);
    if (!place) throw new Error(`The example ${name}, ${nation} is not in the place index`);
    this.search.setText(place.name);
    this.showPlace(place);
  }

  addToComparison() {
    const zoneId = this.currentSupply()?.zoneId;
    if (!zoneId || this.state.compare.includes(zoneId)) return;
    this.setComparison([...this.state.compare, zoneId].slice(-MOST_COMPARED));
  }

  setComparison(zoneIds: string[]) {
    this.state.compare = zoneIds;
    this.render();
    // The button that was pressed has gone, so move the focus to what it changed.
    const target = zoneIds.length ? "#comparison" : '[data-act="compare"]';
    const element: HTMLElement | null = this.root.querySelector(target);
    element?.focus();
  }

  /** @param id Of a heading in the results. */
  jumpTo(id: string) {
    const target = requireElement(`#${id}`);
    target.scrollIntoView();
    target.focus({ preventScroll: true });
  }

  /** @param content "zone", "all" or "environment". */
  async downloadCsv(content: string) {
    const { zones } = this.data.england;
    const { place } = this.state;
    const supply = this.currentSupply();
    if (!place || !supply) return;
    if (content === "all") downloadZones("all-zones", zones, this.data);
    else if (content === "zone" && supply.kind === "zone") {
      downloadZones(supply.zoneId, { [supply.zoneId]: supply.zone }, this.data);
    } else if (content === "environment") {
      try {
        await downloadEnvironment(supply.nation, { ...this.state, place }, this.data);
      } catch (error) {
        console.error(error);
        this.search.setMessage("The climate file did not load, so nothing was saved. Try again.");
      }
    }
  }

  // ---------- drawing ----------

  /**
   * Redraw everything from the state.
   * @param options A new place moves the map
   *    and the focus. It also adds a step for the back button, unless it came from a link.
   */
  render({
    hasNewPlace = false,
    isFromLink = false,
  }: { hasNewPlace?: boolean; isFromLink?: boolean } = {}) {
    this.writeLink(hasNewPlace && !isFromLink);
    this.updateButtons();
    const { place } = this.state;
    const supply = this.currentSupply();
    this.map.updateZones(supply?.zoneId ?? null);
    if (!place || !supply) {
      this.showNoPlace();
      return;
    }
    this.renderResults(place, supply);
    if (hasNewPlace) this.focusResults();
    if (hasNewPlace || !this.hasCentredMap) this.centreMap(place);
  }

  /** The welcome text, or a message if a link points out to sea. */
  showNoPlace() {
    this.map.clearPlace();
    if (!this.state.place) this.showWelcome();
    else setHtml(this.results, notice("That point is at sea. Choose a place on land."));
  }

  centreMap(place: Place) {
    this.map.centreOn(place);
    this.hasCentredMap = true;
  }

  renderResults(place: Place, supply: Supply) {
    const { year, view, gaugeId } = this.state;
    const gauges = chooseGauges(place, supply.nation, gaugeId, this.data.gauges);
    this.map.showPlace(place, gauges);
    const openIds = [...this.results.querySelectorAll("details[open]")].map(({ id }) => id);
    setHtml(this.results, resultsView(supply, gauges, { ...this.state, place }, this.data));
    for (const id of openIds) this.results.querySelector(`#${id}`)?.setAttribute("open", "");
    if (view !== "detailed") return;

    if (supply.kind === "zone") {
      const container = requireElement("#balance-lines", this.results);
      drawBalanceLines(container, supply.zone, this.data.england.years, YEAR_INDEX[year]);
    }
    this.fillClimateTable(place, year);
  }

  /** Where the results are under the map, bring both into view. */
  focusResults() {
    requireElement("#place-name").focus({ preventScroll: true });
    if (window.innerWidth <= SIDE_BY_SIDE_WIDTH) requireElement("#map").scrollIntoView();
  }

  /** Copy the welcome text and example buttons, which are written in `index.qmd`. */
  showWelcome() {
    const template: HTMLTemplateElement = requireElement("#welcome");
    this.results.replaceChildren(template.content.cloneNode(true));
  }

  /** Show which year, view and map case are on. */
  updateButtons() {
    const pressed = {
      year: String(this.state.year),
      view: this.state.view,
      mapcase: this.state.mapCase,
    };
    for (const [act, value] of Object.entries(pressed)) {
      for (const button of this.root.querySelectorAll(`button[data-act="${act}"]`)) {
        const isOn = button.getAttribute("data-value") === value;
        button.setAttribute("aria-pressed", String(isOn));
      }
    }
    this.root.dataset.view = this.state.view;
  }

  /** Fill the climate table once its file has loaded. */
  async fillClimateTable(place: Place, year: Year) {
    // A redraw replaces this element, so a late reply only changes a table nobody can see.
    const container = this.results.querySelector("#climate-table");
    if (!container) return;
    try {
      setHtml(container, climateTable(await loadClimate(), { place, year }));
    } catch (error) {
      console.error(error);
      setHtml(container, notice("The climate file did not load. Reload the page to try again."));
    }
  }
}

async function start() {
  try {
    const data = await loadSiteData();
    new Explorer(data);
  } catch (error) {
    console.error(error);
    setHtml(
      requireElement("#results"),
      notice("The explorer could not start. Check your connection, then reload the page."),
    );
  }
}

start();
