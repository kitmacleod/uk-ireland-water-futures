import * as M from "./model.js";
import { gauge, driverBars, rangeRows, balanceLines, esc } from "./charts.js";

const $ = (s, el = document) => el.querySelector(s);
const root = $("#explorer");
const state = { place: null, year: 2035, view: "simple", mapCase: "baseline", gauge: null, compare: [] };
let data, map, zoneLayer, marker, stationLayer, picked;

const load = (f) => fetch(`data/${f}`).then((r) => { if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); });

async function start() {
  try {
    const [england, rivers, zones, land, regions, places, sources] = await Promise.all(
      ["england.json", "rivers.json", "zones.geojson", "land.geojson", "regions.json", "places.json", "sources.json"].map(load));
    data = {
      england, zones, land, regions, stations: rivers.stations,
      sources: Object.fromEntries(sources.map((s) => [s.id, s])),
      places: places.places.map(([name, nation, county, lon, lat, population, zone, also]) => ({ name, nation, county, lon, lat, population, zone, also })),
    };
  } catch (e) {
    $("#results").innerHTML = `<p class="notice">The data files did not load. Check your connection, then reload the page.</p>`;
    console.error(e);
    return;
  }
  for (const s of data.stations) s.nation = M.findArea(data.land, s)?.nation ?? M.nearest(s, data.places)[0].item.nation;
  readHash();
  drawMap();
  bind();
  render();
  addEventListener("hashchange", () => { if (location.hash !== written) { readHash(); render(true); } });
}

// The link holds the place, year and view. It stays after the #, so it is never sent to any server.
let written = "";
function readHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  state.year = h.get("year") === "2050" ? 2050 : 2035;
  state.view = h.get("view") === "expert" ? "expert" : "simple";
  const at = h.get("at")?.split(",").map(Number);
  state.gauge = null;
  if (at?.length === 2 && at.every(Number.isFinite)) {
    const name = h.get("place") || "Chosen point";
    const known = data.places.find((p) => p.name === name && Math.abs(p.lat - at[0]) < 0.001 && Math.abs(p.lon - at[1]) < 0.001);
    state.place = known ?? { name, lat: at[0], lon: at[1] };
  } else state.place = null;
}
function writeHash() {
  const h = new URLSearchParams();
  if (state.place) { h.set("place", state.place.name); h.set("at", `${state.place.lat.toFixed(4)},${state.place.lon.toFixed(4)}`); }
  h.set("year", state.year); h.set("view", state.view);
  written = "#" + h;
  history.replaceState(null, "", written);
}

// ---------- search ----------
function bind() {
  const input = $("#place-input"), list = $("#place-list"), msg = $("#search-message");
  let options = [], active = -1;
  const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); active = -1; };
  const choose = (p) => { input.value = p.name; msg.textContent = ""; close(); go(p); };
  const mark = () => {
    [...list.children].forEach((li, i) => li.setAttribute("aria-selected", i === active));
    active >= 0 ? input.setAttribute("aria-activedescendant", `opt-${active}`) : input.removeAttribute("aria-activedescendant");
  };
  input.addEventListener("input", () => {
    msg.textContent = "";
    options = M.postcodeDistrict(input.value) ? [] : M.searchPlaces(data.places, input.value);
    active = -1;
    list.innerHTML = options.map((p, i) => `<li role="option" id="opt-${i}" aria-selected="false">${esc(p.name)} <span>${esc([p.county && `County ${p.county}`, p.nation].filter(Boolean).join(", "))}</span></li>`).join("");
    list.hidden = !options.length;
    input.setAttribute("aria-expanded", String(!!options.length));
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
    if (!options.length || list.hidden) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); active = (active + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length; mark(); }
  });
  list.addEventListener("pointerdown", (e) => { const li = e.target.closest("li"); if (li) { e.preventDefault(); choose(options[[...list.children].indexOf(li)]); } });
  input.addEventListener("blur", close);
  $("#place-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = input.value.trim(), code = M.postcodeDistrict(text);
    if (code) {
      close(); msg.textContent = `Finding ${code}\u2026`;
      try {
        const r = await fetch(`https://api.postcodes.io/outcodes/${encodeURIComponent(code)}`);
        if (r.status === 404) { msg.textContent = `No postcode district called ${code}. Check it, or type a town.`; return; }
        if (!r.ok) throw new Error(r.status);
        const d = (await r.json()).result;
        msg.textContent = `Showing the centre of ${code}. Click the map if you live near a boundary.`;
        go({ name: code, lat: d.latitude, lon: d.longitude, nation: d.country.length === 1 ? d.country[0] : undefined });
      } catch { msg.textContent = "The postcode service did not answer. Type a town or click the map instead."; }
      return;
    }
    const hit = active >= 0 ? options[active] : M.searchPlaces(data.places, text)[0];
    if (hit) choose(hit);
    else msg.textContent = text ? `No place called “${text}” in the index. Try a nearby town, or click the map.` : "Type a town or postcode first.";
  });
  root.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-act]"); if (!b) return;
    const { act, value } = b.dataset;
    if (act === "year") { state.year = Number(value); render(); }
    else if (act === "view") { state.view = value; render(); }
    else if (act === "mapcase") { state.mapCase = value; paint(); }
    else if (act === "example") { const p = data.places.find((q) => q.name === value && q.nation === b.dataset.nation); input.value = p.name; go(p); }
    else if (act === "csv") download();
    else if (act === "compare") { const id = locate().zoneId; if (!state.compare.includes(id)) state.compare = [...state.compare, id].slice(-4); render(); }
    else if (act === "uncompare") { state.compare = state.compare.filter((z) => z !== value); render(); }
  });
  root.addEventListener("change", (e) => { if (e.target.id === "gauge-pick") { state.gauge = Number(e.target.value); render(); $("#gauge-pick")?.focus(); } });
}
function go(place) { state.place = place; state.gauge = null; render(true); }
const locate = () => M.locate(state.place, data);

// ---------- map ----------
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const BANDS = [[-20, "--short-2", "Short by over 20%"], [-10, "--short-1", "Short by 10 to 20%"], [0, "--short-0", "Short by up to 10%"], [10, "--spare-0", "Up to 10% spare"], [Infinity, "--spare-1", "Over 10% spare"]];
function drawMap() {
  map = L.map("map", { zoomSnap: 0.25, minZoom: 5, maxZoom: 11, attributionControl: true, scrollWheelZoom: false }).fitBounds([[49.9, -10.4], [58.8, 1.8]]);
  map.attributionControl.setPrefix(false).addAttribution('Zones: Environment Agency. Outlines: Natural Earth.');
  map.createPane("land").style.zIndex = 300;
  L.geoJSON(data.land, { pane: "land", interactive: false, style: () => ({ color: css("--map-line"), weight: 0.8, fillColor: css("--map-land"), fillOpacity: 1 }) }).addTo(map);
  zoneLayer = L.geoJSON(data.zones, { style: zoneStyle, onEachFeature: (f, l) => l.bindTooltip(() => zoneTip(f.properties), { sticky: true }) }).addTo(map);
  stationLayer = L.layerGroup().addTo(map);
  map.on("click", (e) => {
    const p = { name: "Chosen point", lat: e.latlng.lat, lon: e.latlng.lng };
    if (M.locate(p, data)) { $("#search-message").textContent = ""; $("#place-input").value = ""; go(p); }
    else $("#search-message").textContent = "That point is at sea. Click on land.";
  });
}
function zoneStyle(f) {
  const z = data.england.zones[f.properties.id];
  let fill = css("--map-none");
  if (z) { const p = M.balance(z, state.year, state.mapCase).pctOfNeed; fill = css(BANDS.find(([max]) => p < max)[1]); }
  const on = f.properties.id === picked;
  return { color: on ? css("--ink") : css("--map-line"), weight: on ? 2.5 : 0.7, fillColor: fill, fillOpacity: 1 };
}
function zoneTip(p) {
  const z = data.england.zones[p.id];
  return `<strong>${esc(p.name)}</strong><br>${esc(p.company)}<br>${z ? esc(M.headline(M.balance(z, state.year, state.mapCase)).text) : "No open zone figures yet"}`;
}
function paint() {
  zoneLayer.setStyle(zoneStyle);
  zoneLayer.eachLayer((l) => { if (l.feature.properties.id === picked) l.bringToFront(); });
  root.querySelectorAll('[data-act="mapcase"]').forEach((b) => b.setAttribute("aria-pressed", b.dataset.value === state.mapCase));
  $("#map-legend").innerHTML = BANDS.map(([, v, t]) => `<li><i style="background:var(${v})"></i>${t}</li>`).join("") + `<li><i style="background:var(--map-none)"></i>No open zone figures</li>`;
  $("#map-year").textContent = state.year;
}

// ---------- results ----------
const src = (ids) => ids.map((id) => { const s = data.sources[id]; return `<a href="${esc(s.url)}">${esc(s.publisher)}: ${esc(s.name)}</a>`; }).join("; ");
const label = (kind) => kind === "zone"
  ? `<span class="tag detailed">Detailed: forecast for this supply zone</span>`
  : `<span class="tag summary">Summary: limited published figures here</span>`;

function render(move) {
  root.dataset.view = state.view;
  root.querySelectorAll('button[data-act="year"],button[data-act="view"]').forEach((b) => b.setAttribute("aria-pressed", b.dataset.value === String(state[b.dataset.act])));
  writeHash();
  const loc = state.place && locate();
  picked = loc?.zoneId ?? null;
  paint();
  stationLayer.clearLayers(); marker?.remove();
  if (!loc) { $("#results").innerHTML = state.place ? `<p class="notice">That point is at sea. Choose a place on land.</p>` : $("#welcome").innerHTML; return; }
  marker = L.circleMarker([state.place.lat, state.place.lon], { radius: 7, color: css("--paper"), weight: 2, fillColor: css("--ink"), fillOpacity: 1, interactive: false }).addTo(map);
  if (move || !map._placed) { map._placed = true; map.setView([state.place.lat, state.place.lon], 8, { animate: false }); }

  const place = state.place.name === "Chosen point" ? "The point you chose" : state.place.name;
  const where = loc.kind === "zone" ? `${loc.zone.name} supply zone, run by ${loc.zone.company}`
    : loc.boundary ? `${loc.boundary.name} supply zone, run by ${loc.boundary.company}`
    : [loc.county && `County ${loc.county}`, loc.nation].filter(Boolean).join(", ");
  $("#results").innerHTML = `<header class="place-head"><h2 id="place-name" tabindex="-1">${esc(place)} in about ${state.year}</h2><p>${esc(where)}</p>${label(loc.kind)}</header>
    ${loc.kind === "zone" ? zoneSection(loc) : summarySection(loc)}
    ${riverSection(loc)}
    ${gapsSection(loc)}`;
  const lines = $("#balance-lines");
  if (lines) balanceLines(lines, loc.zone, data.england.years, M.YEAR_INDEX[state.year]);
  if (state.view === "expert" && $("#climate-table")) climateTable();
  if (move) $("#place-name").focus({ preventScroll: innerWidth > 900 });
}

const countPeople = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} million` : n.toLocaleString("en-GB"));
function caseCard(zone, which) {
  const b = M.balance(zone, state.year, which), h = M.headline(b), n = M.people(zone, state.year, which, b.value);
  const extra = h.state === "even" || !n ? "" : h.state === "short"
    ? `That is about what ${countPeople(n)} people here would use at home.`
    : `That is about what ${countPeople(n)} more people here could use at home.`;
  return `<div class="case ${h.state}">${gauge(b, M.CASES[which])}<div><h4>${M.CASES[which]}</h4><p class="headline" data-headline="${which}">${h.text}</p><p>${extra}</p></div></div>`;
}

function zoneSection({ zone, zoneId }) {
  const y = state.year, i = M.YEAR_INDEX[y], d = M.drivers(zone, y), c = zone.baseline, p = zone.plan;
  const popUp = 100 * (c.population[i] / c.population[0] - 1), hasEnv = (c.environment?.[i] ?? 0) < -0.05;
  const span = y === 2035 ? "2035\u201336" : "2049\u201350";
  return `<section><h3>Will there be enough water for homes and businesses?</h3>
    <div class="cases">${caseCard(zone, "baseline")}${caseCard(zone, "plan")}</div>
    <p class="how">Planned balance for an average day in a dry year, ${span}. “Water needed” is demand plus the company’s safety margin. A shortfall here is what a plan has to fix. It is not a forecast that taps will run dry.</p></section>
  <section><h3>What is driving the change?</h3>
    <ul class="facts">
      <li><strong>${M.signed(popUp, 0)}%</strong> people living in this zone, from ${Math.round(c.population[0] * 1000 / 100) * 100 >= 1e6 ? (c.population[0] / 1000).toFixed(1) + " million" : (Math.round(c.population[0] * 10) * 100).toLocaleString("en-GB")} in 2025</li>
      <li><strong>${Math.round(c.pcc[0])} to ${Math.round(p.pcc[i])}</strong> litres each person uses a day, if the plan is delivered</li>
      <li><strong>${M.signed(p.leakage[0] ? 100 * (p.leakage[i] / p.leakage[0] - 1) : 0, 0)}%</strong> leakage, if the plan is delivered</li>
    </ul>
    <h4>Effect on spare water from 2025 to ${y}, if nothing more is done</h4>
    ${driverBars(d.items, d.total)}
    ${hasEnv ? `<p class="how">Leaving more water in rivers means taking less from sensitive places. It counts as a loss to public supply and a gain for nature.</p>` : ""}
    ${state.view === "expert" ? expertZone(zoneId, zone) : ""}
    <p class="source">Source: ${src(["ea_wrmp24"])}</p></section>`;
}

const ROWS = [["supply", "Water available for use"], ["demand", "Demand (distribution input)"], ["household", "Homes"], ["nonhousehold", "Businesses and services"], ["leakage", "Leakage"], ["headroom", "Target headroom (safety margin)"], ["balance", "Supply demand balance"], ["climate", "Climate change effect on deployable output"], ["abstraction", "Confirmed abstraction reductions"], ["environment", "Environmental destination reductions"], ["pcc", "Average use per person (litres a day)"], ["population", "Population (thousands)"]];
function expertZone(id, zone) {
  const ys = [0, 5, 10, 15, 20, 24], years = data.england.years, f = (v) => (v == null ? "not given" : v.toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).replace("-", "\u2212"));
  const table = (w) => `<div class="scroll"><table class="wf-grid"><caption>${M.CASES[w]}</caption><thead><tr><th scope="col">Million litres a day unless stated</th>${ys.map((i) => `<th scope="col" class="num">${years[i]}\u2013${String(years[i] + 1).slice(2)}</th>`).join("")}</tr></thead><tbody>${ROWS.filter(([k]) => zone[w][k]).map(([k, t]) => `<tr class="${k === "balance" ? "strong" : ""}"><th scope="row">${t}</th>${ys.map((i) => `<td class="num">${f(zone[w][k][i])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  const on = state.compare.includes(id);
  return `<h4>Balance year by year, million litres a day</h4><div id="balance-lines" class="lines"></div>
    <h4>Every component</h4>${table("baseline")}${table("plan")}
    <p class="actions"><button type="button" data-act="csv">Download all years as CSV</button>${on ? "" : `<button type="button" data-act="compare">Add this zone to the comparison</button>`}</p>${comparison()}`;
}
function comparison() {
  if (!state.compare.length) return "";
  const rows = state.compare.map((id) => {
    const z = data.england.zones[id], b = M.balance(z, state.year, "baseline"), p = M.balance(z, state.year, "plan"), i = M.YEAR_INDEX[state.year];
    return `<tr><th scope="row">${esc(z.name)}<br><span class="sub">${esc(z.company)}</span></th><td class="num">${M.signed(b.value)}</td><td class="num">${M.signed(b.pctOfNeed, 0)}%</td><td class="num">${M.signed(p.value)}</td><td class="num">${Math.round(z.plan.pcc[i])}</td><td><button type="button" data-act="uncompare" data-value="${id}" aria-label="Remove ${esc(z.name)}">Remove</button></td></tr>`;
  }).join("");
  return `<h4>Your comparison, ${state.year}</h4><div class="scroll"><table class="wf-grid"><thead><tr><th scope="col">Zone</th><th scope="col" class="num">Balance, nothing more done</th><th scope="col" class="num">As share of need</th><th scope="col" class="num">Balance, plan delivered</th><th scope="col" class="num">Litres per person, plan delivered</th><td></td></tr></thead><tbody>${rows}</tbody></table></div><p class="how">Holds up to four zones. Find another place, then add it.</p>`;
}
function download() {
  const l = locate(), url = URL.createObjectURL(new Blob([M.zoneCsv(l.zoneId, l.zone, data.england.years)], { type: "text/csv" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${l.zoneId}-supply-demand.csv` });
  a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function summaryTable(t) {
  return `<div class="scroll"><table class="wf-grid"><thead><tr>${t.columns.map((c, i) => `<th scope="col"${i ? ' class="num"' : ""}>${esc(c)}</th>`).join("")}</tr></thead><tbody>${t.rows.map((r) => `<tr>${r.map((v, i) => (i ? `<td class="num">${v == null ? "not given" : esc(typeof v === "number" ? v.toLocaleString("en-GB") : v)}</td>` : `<th scope="row">${esc(v)}</th>`)).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function summarySection(loc) {
  const [main, ...others] = loc.regions, ie = loc.nation === "Ireland", own = ownZone(loc);
  const yearNote = { Ireland: `Irish plans run to 2044. ${state.year === 2050 ? "There is no 2050 figure, so 2044 is the closest." : "Regional totals are published for 2019 and 2044, not 2035."}`, "Northern Ireland": "This plan stops in 2042, so there is no 2050 figure.", Scotland: state.year === 2035 ? "No national figure for 2035 was found, so the figures for now and 2050 are shown." : "" }[loc.nation] ?? "";
  return `<section><h3>Will there be enough water for homes and businesses?</h3>
    ${own ? `<p class="headline" data-headline="own">${own.shortfall[3] ? `The ${esc(own.name)} supply zone would be ${short(own.shortfall[3])} million litres a day short in 2035 and ${short(own.shortfall[5])} in 2044` : `The ${esc(own.name)} supply zone has no shortfall forecast in 2035 or 2044`}, in a peak period of a dry year, if nothing more is done.</p>` : ""}
    <p class="${own ? "" : "headline"}" data-headline="summary">${esc(main.headline)}</p>
    <p class="how">The ${own ? "second figure" : "figure"} describes ${/region$/.test(main.name) ? "the " : ""}${esc(main.name)}, not ${state.place.name === "Chosen point" ? "this point" : esc(state.place.name)} alone. ${yearNote}</p>
    ${ie ? wexfordWicklow(loc) : ""}
    ${main.table ? `<h4>${esc(main.name)}</h4>${summaryTable(main.table)}` : ""}${main.note ? `<p class="how">${esc(main.note)}</p>` : ""}
    ${others.length ? `<p class="how">Some parts of County ${esc(loc.county)} are planned in the ${others.map((o) => esc(o.name)).join(" and the ")}.</p>` : ""}
    <p class="source">Source: ${src(main.sources)}</p></section>`;
}
const short = (v) => (v === 0 ? "no shortfall" : v < 0.01 ? "under 0.01" : v.toFixed(2));
/** The Study Area M zone that shares its name with the chosen town, if there is one. */
function ownZone(loc) {
  if (!["Wexford", "Wicklow"].includes(loc.county)) return null;
  const name = state.place.name.toLowerCase();
  return data.regions.wexford_wicklow.zones.find((z) => z.name.toLowerCase().split(" ")[0] === name) ?? null;
}
function wexfordWicklow(loc) {
  if (!["Wexford", "Wicklow"].includes(loc.county)) return "";
  const w = data.regions.wexford_wicklow, i = 3, j = 5, own = ownZone(loc), say = short;
  const list = state.view === "expert" ? w.zones : w.zones.filter((z) => z.population > 1500 || z === own);
  return `<h4>Zones in Wexford and south Wicklow, peak period in a dry year</h4><div class="scroll"><table class="wf-grid"><thead><tr><th scope="col">Zone</th><th scope="col" class="num">People</th><th scope="col" class="num">Short in 2035 (Ml/d)</th><th scope="col" class="num">Short in 2044 (Ml/d)</th></tr></thead><tbody>${[...list].sort((a, b) => b.population - a.population).map((z) => `<tr class="${z === own ? "strong" : ""}"><th scope="row">${esc(z.name)}</th><td class="num">${z.population.toLocaleString("en-GB")}</td><td class="num">${say(z.shortfall[i])}</td><td class="num">${say(z.shortfall[j])}</td></tr>`).join("")}</tbody></table></div>
    <p class="source">Source: ${src([w.source])}</p>`;
}

const riverName = (s) => `${/water|burn|brook|beck|stream/i.test(s.river) ? "" : "River "}${s.river} at ${s.name}`;
function riverSection(loc) {
  const list = M.nearest(state.place, data.stations, 5), ie = loc.nation === "Ireland";
  const usable = ie ? [] : list;
  const climate = ie ? `<p>${esc(data.regions.ireland_climate.text)}</p><p class="source">Source: ${src(data.regions.ireland_climate.sources)}</p>` : "";
  if (!usable.length) return `<section><h3>What is happening to rivers and the climate?</h3>${climate}</section>`;
  const pick = usable.find((q) => q.item.id === state.gauge) ?? usable[0], s = pick.item, w = String(state.year);
  for (const q of usable) L.circleMarker([q.item.lat, q.item.lon], { radius: q === pick ? 6 : 4, color: css("--ink"), weight: 1.5, fillColor: css(q === pick ? "--water" : "--paper"), fillOpacity: 1, interactive: false }).addTo(stationLayer);
  const f = s.flow[w], rows = [{ label: "River flow in dry spells", ...f.q95 }, { label: "River flow in summer", ...f.summer }, { label: "River flow in winter", ...f.winter }, { label: "Summer rainfall", ...s.rain[w].summer }, { label: "Winter rainfall", ...s.rain[w].winter }];
  const q = f.q95, dir = q.hi < 0 ? "lower in at least nine in ten model runs" : q.lo > 0 ? "higher in at least nine in ten model runs" : "uncertain: model runs disagree on whether they rise or fall";
  const far = pick.km > 40 ? ` It is ${Math.round(pick.km)} km away, so treat it as a regional guide.` : "";
  return `<section><h3>What is happening to rivers and the climate?</h3>
    <p class="headline small" data-headline="river">Dry-spell flows in the ${esc(riverName(s).replace(/^River /, "River "))} are ${dir}. The middle projection is ${M.signed(q.mid, 0)}%.</p>
    <p><label for="gauge-pick">Nearest modelled river gauges</label> <select id="gauge-pick">${usable.map((o) => `<option value="${o.item.id}"${o === pick ? " selected" : ""}>${esc(riverName(o.item))} (${Math.round(o.km)} km)</option>`).join("")}</select></p>
    ${rangeRows(rows)}
    <p class="how">Change from 1981–2010 to ${state.year === 2035 ? "2020–2049" : "2035–2064"}. The bar covers the middle 80% of model runs, which are possible outcomes and not odds. All use one high-emissions pathway, and show natural flow without abstraction or reservoirs.${far}</p>
    ${state.view === "expert" ? expertRiver(s, w, loc) : ""}
    <p class="source">Source: ${src(loc.nation === "Northern Ireland" || state.view === "simple" ? ["eflag"] : ["eflag", "chess_scape"])}</p></section>`;
}
function expertRiver(s, w, loc) {
  const n = (v) => `${M.signed(v, 0)}%`;
  const rows = Object.entries(s.models).map(([m, v]) => `<tr><th scope="row">${m}</th>${["q95", "summer", "winter", "annual"].map((k) => `<td class="num">${n(v[w][k])}</td>`).join("")}</tr>`).join("");
  const pet = s.pet[w];
  return `<h4>Middle projection from each river model</h4><div class="scroll"><table class="wf-grid"><thead><tr><th scope="col">Model</th><th scope="col" class="num">Q95 low flow</th><th scope="col" class="num">Summer mean</th><th scope="col" class="num">Winter mean</th><th scope="col" class="num">Annual mean</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="how">Each model has 12 climate runs. Catchment area ${s.area.toLocaleString("en-GB")} km², NRFA station ${s.id}. Potential evaporation in summer changes by ${n(pet.summer.mid)} (${n(pet.summer.lo)} to ${n(pet.summer.hi)}).</p>
    ${loc.nation === "Northern Ireland" ? `<p class="how">The four-pathway climate data covers Great Britain only.</p>` : `<h4>Climate under four emissions pathways, 20 km square around this place</h4><div id="climate-table" class="scroll"><p class="how">Loading…</p></div>`}`;
}
async function climateTable() {
  const at = state.place, w = String(state.year);
  try { data.climate ??= await load("climate.json"); } catch { $("#climate-table").innerHTML = `<p class="notice">The climate file did not load. Reload the page to try again.</p>`; return; }
  const box = $("#climate-table"); if (!box || at !== state.place || w !== String(state.year)) return;
  const cell = M.nearest(at, data.climate.cells)[0].item[w];
  const f = ([lo, mid, hi], u, d) => `${M.signed(mid, d)}${u} <span class="sub">(${M.signed(lo, d)} to ${M.signed(hi, d)})</span>`;
  box.innerHTML = `<table class="wf-grid"><thead><tr><th scope="col">Pathway</th><th scope="col" class="num">Summer rainfall</th><th scope="col" class="num">Winter rainfall</th><th scope="col" class="num">Summer temperature</th><th scope="col" class="num">Winter temperature</th></tr></thead><tbody>${data.climate.pathways.map((p, i) => `<tr><th scope="row">${p}</th><td class="num">${f(cell.rain_summer[i], "%", 0)}</td><td class="num">${f(cell.rain_winter[i], "%", 0)}</td><td class="num">${f(cell.temp_summer[i], " °C", 1)}</td><td class="num">${f(cell.temp_winter[i], " °C", 1)}</td></tr>`).join("")}</tbody></table>
    <p class="how">Mean of four model runs, with the lowest and highest. Change from 1980–2010 to ${w === "2035" ? "2020–2050" : "2040–2060"}. These windows differ from the river windows: see the <a href="methodology.html">methodology</a>.</p>`;
}
function gapsSection(loc) {
  const n = data.regions.nations[loc.nation];
  return `<section class="gaps"><h3>What this cannot tell you</h3><ul>${n.limits.map((t) => `<li>${esc(t)}</li>`).join("")}<li>Homes on a private well, spring or borehole are not part of these supply figures.</li><li>Water used by farming, industry and power stations with their own supply is not included.</li></ul><p><a href="countries.html">Compare what each country publishes</a></p></section>`;
}
start();
