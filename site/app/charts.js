// Small SVG charts. Colours come from CSS variables so light and dark themes stay in step.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
import { signed, amount } from "./model.js";

/** A river gauge board: the line is what the zone needs, the water level is what it has. */
export function gauge(b, label) {
  const top = 130, h = 150, scale = h / top; // board runs from 0 to 130% of need
  const y = (p) => h - Math.max(0, Math.min(top, p)) * scale + 6;
  let ticks = "";
  for (let p = 0; p <= 120; p += 10) ticks += `<rect class="g-tick" x="${p % 20 ? 34 : 24}" y="${y(p) - 1}" width="${p % 20 ? 12 : 22}" height="2"/>`;
  const met = Math.round(b.met), short = b.value < 0;
  const lo = Math.min(b.met, 100), hi = Math.max(b.met, 100);
  return `<svg class="gauge" viewBox="0 0 170 164" role="img" aria-label="${esc(label)}: water available is ${met}% of what is needed">
    <rect class="g-board" x="8" y="6" width="38" height="${h}" />
    <rect class="g-water" x="8" y="${y(b.met)}" width="38" height="${h + 6 - y(b.met)}"/>
    <rect class="${short ? "g-short" : "g-spare"}" x="8" y="${y(hi)}" width="38" height="${Math.max(0, y(lo) - y(hi))}"/>
    ${ticks}
    <line class="g-need" x1="2" x2="60" y1="${y(100)}" y2="${y(100)}"/>
    <text class="g-label" x="66" y="${y(100) + (short ? -4 : 14)}">Water needed</text>
    <text class="g-level" x="66" y="${short ? Math.max(y(b.met) + 8, y(100) + 18) : Math.min(y(b.met) + 2, y(100) - 6)}">Has ${met}%</text>
  </svg>`;
}

export function driverBars(items, total) {
  const max = Math.max(...items.map((d) => Math.abs(d.value)), 0.1);
  const row = (d, cls = "") => {
    const w = (46 * Math.abs(d.value)) / max, neg = d.value < 0;
    return `<tr class="${cls}"><th scope="row">${esc(d.label)}</th><td class="bar-cell" aria-hidden="true"><span class="bar ${neg ? "neg" : "pos"}" style="width:${w.toFixed(1)}%;${neg ? "right" : "left"}:50%"></span></td><td class="num">${signed(d.value)}</td></tr>`;
  };
  return `<table class="drivers"><caption class="sr-only">Effect of each change on spare water, in million litres a day</caption>
    <thead><tr><th scope="col">What changes</th><th scope="col" class="bar-head"><span>less spare</span><span>more spare</span></th><th scope="col" class="num">Ml/d</th></tr></thead>
    <tbody>${items.map((d) => row(d)).join("")}</tbody>
    <tfoot><tr><th scope="row">All together</th><td></td><td class="num">${signed(total)}</td></tr></tfoot></table>`;
}

/** Middle value and 10th to 90th percentile range, on one shared scale. */
export function rangeRows(rows, unit = "%") {
  const all = rows.flatMap((r) => [r.lo, r.hi]);
  const lim = Math.max(20, Math.ceil(Math.max(...all.map(Math.abs)) / 20) * 20);
  const x = (v) => 50 + (50 * v) / lim;
  return `<table class="ranges"><thead><tr><th scope="col">Measure</th><th scope="col" class="range-head"><span>\u2212${lim}${unit}</span><span>no change</span><span>+${lim}${unit}</span></th><th scope="col" class="num">Middle (range)</th></tr></thead><tbody>
    ${rows.map((r) => `<tr><th scope="row">${esc(r.label)}</th><td class="range-cell" aria-hidden="true"><i class="zero"></i><span class="range" style="left:${x(r.lo)}%;width:${x(r.hi) - x(r.lo)}%"></span><b style="left:${x(r.mid)}%"></b></td><td class="num"><strong>${signed(r.mid, 0)}${unit}</strong> <span class="sub">(${signed(r.lo, 0)} to ${signed(r.hi, 0)})</span></td></tr>`).join("")}
  </tbody></table>`;
}

/** Balance year by year for both cases, with a readout that follows the pointer or arrow keys. */
export function balanceLines(el, zone, years, picked) {
  const W = 640, H = 250, L = 52, Rm = 118, T = 14, B = 28;
  const s = [["baseline", "Nothing more is done"], ["plan", "Plan is delivered"]].map(([k, name]) => ({ k, name, v: zone[k].balance }));
  const all = s.flatMap((q) => q.v).concat(0), raw = Math.max(...all) - Math.min(...all) || 1;
  const mag = 10 ** Math.floor(Math.log10(raw / 4)), step = [1, 2, 5, 10].map((m) => m * mag).find((m) => raw / m <= 5);
  const lo = Math.floor(Math.min(...all) / step) * step, hi = Math.ceil(Math.max(...all) / step) * step;
  const x = (i) => L + ((W - L - Rm) * i) / (years.length - 1), y = (v) => T + ((H - T - B) * (hi - v)) / (hi - lo);
  let grid = "";
  for (let v = lo; v <= hi + step / 2; v += step) grid += `<line class="${Math.abs(v) < step / 9 ? "axis0" : "grid"}" x1="${L}" x2="${W - Rm}" y1="${y(v)}" y2="${y(v)}"/><text class="tick" x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${Number(v.toFixed(3)).toLocaleString("en-GB")}</text>`;
  for (const q of [2025, 2030, 2035, 2040, 2045, 2049]) grid += `<text class="tick" x="${x(q - 2025)}" y="${H - 8}" text-anchor="middle">${q}</text>`;
  const ends = s.map((q) => y(q.v.at(-1)));
  if (Math.abs(ends[0] - ends[1]) < 16) { const up = ends[0] < ends[1] ? 0 : 1; ends[up] -= 8; ends[1 - up] += 8; }
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" tabindex="0" role="img" aria-label="Spare water each year from 2025 to 2049 in both cases. Use the left and right arrow keys to read values.">
    ${grid}${s.map((q, n) => `<path class="line ${q.k}" d="M${q.v.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("L")}"/><text class="end" x="${W - Rm + 8}" y="${ends[n] + 4}">${q.name.replace("Nothing more is", "Nothing more").replace("Plan is", "Plan")}</text>`).join("")}
    <g class="cursor"><line y1="${T}" y2="${H - B}"/>${s.map((q) => `<circle r="5" class="${q.k}"/>`).join("")}</g></svg><p class="readout" aria-live="polite"></p>`;
  const svg = el.querySelector("svg"), cur = el.querySelector(".cursor"), out = el.querySelector(".readout");
  let at = picked;
  const show = (i) => {
    at = Math.max(0, Math.min(years.length - 1, i));
    cur.querySelector("line").setAttribute("x1", x(at)); cur.querySelector("line").setAttribute("x2", x(at));
    cur.querySelectorAll("circle").forEach((c, n) => { c.setAttribute("cx", x(at)); c.setAttribute("cy", y(s[n].v[at])); });
    out.textContent = `${years[at]}\u2013${String(years[at] + 1).slice(2)}: ` + s.map((q) => `${q.name.toLowerCase()}, ${signed(q.v[at])}`).join("; ") + " million litres a day";
  };
  svg.addEventListener("pointermove", (e) => { const r = svg.getBoundingClientRect(); show(Math.round(((((e.clientX - r.left) / r.width) * W - L) / (W - L - Rm)) * (years.length - 1))); });
  svg.addEventListener("pointerleave", () => show(picked));
  svg.addEventListener("keydown", (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); show(at + d); } });
  show(picked);
}
export { esc, amount };
