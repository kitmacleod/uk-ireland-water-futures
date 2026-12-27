/**
 * The explorer page. This file connects the parts: it holds the state, answers clicks and
 * redraws. `docs/javascript.md` describes how the modules fit together.
 */

import { drawBalanceLines } from "./charts/balance-lines.js";
import { loadClimate, loadSiteData } from "./data.js";
import { requireElement, setHtml } from "./dom.js";
import { ZoneMap } from "./map.js";
import { YEAR_INDEX } from "./model/balance.js";
import { zoneCsv } from "./model/csv.js";
import { findSupply } from "./model/supply.js";
import { PlaceSearch } from "./search.js";
import { CHOSEN_POINT, formatHash, initialState, parseHash } from "./state.js";
import { notice, resultsView } from "./views/results.js";
import { chooseGauges, climateTable } from "./views/rivers.js";

/** @import { Case, Place, Point, SiteData, Supply, View, Year } from "./types.js" */

const MOST_COMPARED = 4;
/** Below this width the results sit under the map, so moving to them needs a scroll. */
const SIDE_BY_SIDE_WIDTH = 900;
const AT_SEA = "That point is at sea. Click on land.";

class Explorer {
  /** @param {SiteData} data */
  constructor(data) {
    this.data = data;
    this.state = initialState();
    this.root = requireElement("#explorer");
    this.results = requireElement("#results");
    /** The link last written here, to tell our own changes from the back button or a new link. */
    this.writtenHash = "";
    this.hasCentredMap = false;

    this.readLink();
    this.map = new ZoneMap(data, this.state, (point) => this.pickPoint(point));
    this.search = new PlaceSearch(data.places, (place) => this.showPlace(place));

    this.root.addEventListener("click", (event) => this.onClick(event));
    this.root.addEventListener("change", (event) => this.onChange(event));
    window.addEventListener("hashchange", () => {
      if (location.hash === this.writtenHash) return;
      this.readLink();
      this.render({ hasNewPlace: true });
    });
    this.render();
  }

  // ---------- state ----------

  readLink() {
    Object.assign(this.state, parseHash(location.hash, this.data.places), {
      gaugeId: null,
      boreholeName: null,
    });
  }

  writeLink() {
    this.writtenHash = formatHash(this.state);
    history.replaceState(null, "", this.writtenHash);
  }

  /** Supply figures for the current place, or `null` if there is no place or it is at sea. */
  currentSupply() {
    return this.state.place && findSupply(this.state.place, this.data);
  }

  /** @param {Place} place */
  showPlace(place) {
    this.state.place = place;
    this.state.gaugeId = null;
    this.state.boreholeName = null;
    this.render({ hasNewPlace: true });
  }

  /** @param {Point} point */
  pickPoint(point) {
    const place = { name: CHOSEN_POINT, ...point };
    if (findSupply(place, this.data)) {
      this.search.setText("");
      this.showPlace(place);
    } else this.search.setMessage(AT_SEA);
  }

  // ---------- events ----------

  /**
   * Buttons say what they do in `data-act`, and with which value in `data-value`.
   * @param {Event} event
   */
  onClick(event) {
    const target = /** @type {Element} */ (event.target);
    /** @type {HTMLButtonElement | null} */
    const button = target.closest("button[data-act]");
    if (!button) return;
    const { act, value = "", nation } = button.dataset;
    switch (act) {
      case "year":
        this.state.year = /** @type {Year} */ (Number(value));
        this.render();
        break;
      case "view":
        this.state.view = /** @type {View} */ (value);
        this.render();
        break;
      case "mapcase":
        this.state.mapCase = /** @type {Case} */ (value);
        this.updateButtons();
        this.map.updateZones();
        break;
      case "example":
        this.showExample(value, nation);
        break;
      case "csv":
        this.downloadCsv();
        break;
      case "compare":
        this.addToComparison();
        break;
      case "uncompare":
        this.setComparison(this.state.compare.filter((id) => id !== value));
        break;
    }
  }

  /** @param {Event} event */
  onChange(event) {
    const target = /** @type {HTMLSelectElement} */ (event.target);
    if (target.id === "gauge-pick") this.state.gaugeId = Number(target.value);
    else if (target.id === "borehole-pick") this.state.boreholeName = target.value;
    else return;
    this.render();
    requireElement(`#${target.id}`).focus(); // Drawing the results replaced the list.
  }

  /**
   * @param {string} name
   * @param {string} [nation]
   */
  showExample(name, nation) {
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

  /** @param {string[]} zoneIds */
  setComparison(zoneIds) {
    this.state.compare = zoneIds;
    this.render();
    // The button that was pressed has gone, so move the focus to what it changed.
    const target = zoneIds.length ? "#comparison" : '[data-act="compare"]';
    /** @type {HTMLElement | null} */
    const element = this.root.querySelector(target);
    element?.focus();
  }

  downloadCsv() {
    const supply = this.currentSupply();
    if (supply?.kind !== "zone") return;
    const csv = zoneCsv(supply.zoneId, supply.zone, this.data.england.years);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${supply.zoneId}-supply-demand.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000); // Gives the download time to start.
  }

  // ---------- drawing ----------

  /**
   * Redraw everything from the state.
   * @param {{ hasNewPlace?: boolean }} [options] A new place moves the map and the focus.
   */
  render({ hasNewPlace = false } = {}) {
    this.writeLink();
    this.updateButtons();
    const { place } = this.state;
    const supply = this.currentSupply();
    this.map.updateZones(supply?.zoneId ?? null);
    if (place && supply) {
      this.renderResults(place, supply);
      if (hasNewPlace || !this.hasCentredMap) this.map.centreOn(place);
      this.hasCentredMap = true;
      if (hasNewPlace) this.focusResults();
      return;
    }
    this.map.clearPlace();
    if (place) setHtml(this.results, notice("That point is at sea. Choose a place on land."));
    else this.showWelcome();
  }

  /**
   * @param {Place} place
   * @param {Supply} supply
   */
  renderResults(place, supply) {
    const { year, view, gaugeId } = this.state;
    const gauges = chooseGauges(place, supply.nation, gaugeId, this.data.gauges);
    this.map.showPlace(place, gauges);
    setHtml(this.results, resultsView(supply, gauges, { ...this.state, place }, this.data));
    if (view !== "detailed") return;

    if (supply.kind === "zone") {
      const container = requireElement("#balance-lines", this.results);
      drawBalanceLines(container, supply.zone, this.data.england.years, YEAR_INDEX[year]);
    }
    this.fillClimateTable(place, year);
  }

  focusResults() {
    const isBeside = window.innerWidth > SIDE_BY_SIDE_WIDTH;
    requireElement("#place-name").focus({ preventScroll: isBeside });
  }

  /** Copy the welcome text and example buttons, which are written in `index.qmd`. */
  showWelcome() {
    /** @type {HTMLTemplateElement} */
    const template = requireElement("#welcome");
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

  /**
   * Fill the climate table once its file has loaded.
   * @param {Place} place
   * @param {Year} year
   */
  async fillClimateTable(place, year) {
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
