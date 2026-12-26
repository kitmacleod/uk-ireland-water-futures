// Calculations behind both views. Nothing here touches the page, so tests can run it directly.
export const YEAR_INDEX = { 2035: 10, 2050: 24 }; // plan years 2035-36 and 2049-50
export const CASES = { baseline: "If nothing more is done", plan: "If the plan is delivered" };

export function balance(zone, year, which) {
  const c = zone[which], i = YEAR_INDEX[year];
  const supply = c.supply[i], need = c.demand[i] + c.headroom[i], value = c.balance[i];
  return { value, supply, demand: c.demand[i], headroom: c.headroom[i], need, pctOfNeed: (100 * value) / need, met: (100 * supply) / need };
}

export function amount(x) {
  const a = Math.abs(x);
  return a >= 10 ? Math.round(a).toLocaleString("en-GB") : a.toFixed(a < 0.1 && a > 0 ? 2 : 1);
}
export function signed(x, digits = 1) {
  const a = Math.abs(x).toFixed(digits);
  return Number(a) === 0 ? (0).toFixed(digits) : (x > 0 ? "+" : "\u2212") + a;
}

/** One headline used by the simple and the expert view alike. */
export function headline(b) {
  if (Math.abs(b.value) < 0.05) return { state: "even", text: "Just enough, with nothing spare" };
  return b.value < 0
    ? { state: "short", text: `Short by ${amount(b.value)} million litres a day` }
    : { state: "spare", text: `${amount(b.value)} million litres a day to spare` };
}

/** Home use of how many people equals this volume, at the zone's own use per person. */
export function people(zone, year, which, value) {
  const pcc = zone[which].pcc[YEAR_INDEX[year]];
  if (!pcc) return null;
  const n = (Math.abs(value) * 1e6) / pcc;
  const step = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
  return Math.round(n / step) * step;
}

/** Effect of each driver on the balance between 2025-26 and the chosen year. Minus means less spare water. */
export function drivers(zone, year, which = "baseline") {
  const c = zone[which], i = YEAR_INDEX[year];
  const d = (k) => (c[k]?.[i] ?? 0) - (c[k]?.[0] ?? 0);
  const supply = d("supply"), climate = d("climate"), rivers = d("abstraction") + d("environment"), drought = d("drought");
  const demandOther = d("demand") - d("household") - d("nonhousehold") - d("leakage");
  const list = [
    ["home", "Water used at home", -d("household")],
    ["business", "Water used by businesses and services", -d("nonhousehold")],
    ["leakage", "Leakage", -d("leakage")],
  ];
  if (which === "baseline") {
    list.push(["climate", "Climate change reducing supplies", climate],
      ["rivers", "Leaving more water in rivers and the ground", rivers],
      ["supply", "Other changes to supplies", supply - climate - rivers]);
  } else list.push(["supply", "New and changed supplies, after climate change and river protection", supply]);
  list.push(["margin", "Safety margin and other demand", -d("headroom") - demandOther]);
  return { total: c.balance[i] - c.balance[0], items: list.map(([id, label, value]) => ({ id, label, value })) };
}

const R = Math.PI / 180;
export function distance(a, b) { // km
  const h = Math.sin(((b.lat - a.lat) * R) / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin(((b.lon - a.lon) * R) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export function nearest(point, items, n = 1) {
  return items.map((item) => ({ item, km: distance(point, item) })).sort((p, q) => p.km - q.km).slice(0, n);
}

function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export function contains(geometry, { lon, lat }) {
  const polys = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return polys.some(([outer, ...holes]) => inRing(lon, lat, outer) && !holes.some((h) => inRing(lon, lat, h)));
}
export function findArea(collection, point) {
  return collection.features.find((f) => contains(f.geometry, point))?.properties ?? null;
}

export function searchPlaces(places, text, limit = 8) {
  const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[-’']/g, " ").trim();
  const q = norm(text);
  if (q.length < 2) return [];
  const scored = [];
  for (const p of places) {
    const rank = (n) => (n === q ? 0 : n.startsWith(q) ? 1 : n.includes(" " + q) ? 2 : 9);
    const s = Math.min(rank(norm(p.name)), p.also ? rank(norm(p.also)) : 9);
    if (s < 9) scored.push([s, -p.population, p]);
  }
  return scored.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, limit).map((x) => x[2]);
}

/** The first half of a UK postcode ("TR18" from "TR18 2XX"), or null if the text is not a postcode. */
export function postcodeDistrict(text) {
  const t = text.toUpperCase().replace(/\s+/g, "");
  const full = t.match(/^([A-Z]{1,2}\d[A-Z\d]?)\d[A-Z]{2}$/), part = t.match(/^[A-Z]{1,2}\d[A-Z\d]?$/);
  return full ? full[1] : part ? part[0] : null;
}

const NOZONE = { HDD: "hafren", DCW: "wales", SWWIOS: "scilly" };
/** What we can say about public supply here: a full zone forecast, or a published summary. */
export function locate(point, data) {
  const { england, zones, land, regions, places } = data;
  let zid = point.zone || "", nation = point.nation, county = point.county || "";
  if (!zid && nation !== "Scotland" && nation !== "Northern Ireland" && nation !== "Ireland") zid = findArea(zones, point)?.id || "";
  if (!nation || (nation === "Ireland" && !county)) {
    const area = findArea(land, point);
    if (area) { nation = area.nation; county = nation === "Ireland" ? area.name : ""; }
    else {
      const near = nearest(point, places)[0];
      if (near.km > 10 && !zid) return null;
      nation = near.item.nation; county = near.item.county;
      if (!zid && nation === "England") zid = near.item.zone;
    }
  }
  if (nation === "England" && !zid) zid = nearest(point, places.filter((p) => p.zone), 1)[0].item.zone;
  const out = { nation, county, zoneId: zid || null };
  if (zid && england.zones[zid]) return { ...out, kind: "zone", zone: england.zones[zid] };
  const boundary = zid && zones.features.find((f) => f.properties.id === zid)?.properties;
  let keys;
  if (zid) keys = [NOZONE[zid] || NOZONE[zid.slice(0, 3)]];
  else keys = { Scotland: ["scotland"], Wales: ["wales"], "Northern Ireland": ["ni"], Ireland: regions.ireland_counties[county] }[nation];
  return { ...out, kind: "summary", boundary: boundary || null, regions: keys.map((k) => ({ id: k, ...regions.regions[k] })) };
}

export function zoneCsv(id, zone, years) {
  const comps = Object.keys(zone.baseline), q = (s) => `"${String(s).replaceAll('"', '""')}"`;
  const rows = [["zone_id", "zone", "company", "case", "component", "unit", ...years.map((y) => `${y}-${String(y + 1).slice(2)}`)]];
  for (const w of ["baseline", "plan"]) for (const c of comps) {
    const unit = c === "pcc" ? "litres per person per day" : c === "population" ? "thousand people" : "million litres per day";
    if (zone[w][c]) rows.push([id, zone.name, zone.company, w === "baseline" ? "nothing more is done" : "plan delivered", c, unit, ...zone[w][c].map((v) => v ?? "")]);
  }
  return rows.map((r) => r.map((v) => (typeof v === "number" ? v : q(v))).join(",")).join("\n") + "\n";
}
