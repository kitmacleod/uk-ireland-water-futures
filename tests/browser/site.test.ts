// Opens the built site in a browser. Run "quarto render site" first.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chromium, type Browser, type Page } from "playwright";

const dir = new URL("../../site/_site/", import.meta.url).pathname;
const types: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".geojson": "application/json",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};
let server: Server, browser: Browser, base: string;
before(async () => {
  server = createServer(async (q, r) => {
    const p = normalize(decodeURIComponent(new URL(q.url!, "http://x").pathname)).replace(
      /\/$/,
      "/index.html",
    );
    try {
      const b = await readFile(join(dir, p));
      r.writeHead(200, { "content-type": types[extname(p)] ?? "application/octet-stream" });
      r.end(b);
    } catch {
      r.writeHead(404);
      r.end();
    }
  }).listen(0, "127.0.0.1");
  await new Promise<void>((ok) => server.once("listening", ok));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(width: number, height: number, hash = "") {
  const page = await browser.newPage({ viewport: { width, height } }),
    errors: string[] = [],
    outside: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url())) outside.push(r.url());
  });
  await page.route(
    (u) => !u.href.startsWith(base),
    (r) => r.abort(),
  );
  await page.goto(base + "index.html" + hash);
  await page.waitForSelector("#results h2");
  return { page, errors, outside };
}
/** The text of an element that must be there. */
const textOf = async (page: Page, selector: string) => (await page.textContent(selector))!;
const heads = (page: Page) =>
  page.$$eval("[data-headline]", (e) => e.map((x) => x.textContent!.trim()));

test("both views show the same headlines, in both years, in every country", async () => {
  const { page, errors } = await open(1280, 800);
  for (const name of ["London", "Cardiff", "Edinburgh", "Belfast", "Wexford"]) {
    await page.fill("#place-input", name);
    await page.keyboard.press("Enter");
    for (const year of ["2035", "2050"]) {
      await page.click(`[data-act=year][data-value="${year}"]`);
      await page.click("[data-act=view][data-value=simple]");
      const simple = await heads(page);
      await page.click("[data-act=view][data-value=detailed]");
      const detailed = await heads(page);
      assert.ok(simple.length >= 1 && (await textOf(page, "#place-name")).includes(name), name);
      assert.deepEqual(simple, detailed, `${name} ${year}`);
    }
  }
  assert.deepEqual(errors, []);
});
test("a shared link opens the same place, and the place is never sent out", async () => {
  const { page, outside } = await open(
    1280,
    800,
    "#place=Leeds&at=53.7965,-1.5478&year=2050&view=detailed",
  );
  assert.match(await textOf(page, "#place-name"), /Leeds in about 2050/);
  await page.waitForSelector("#climate-table table", { state: "attached" });
  assert.deepEqual(
    outside.filter((u) => /leeds|53\.79/i.test(u)),
    [],
  );
});
test("a postcode search sends only the district", async () => {
  const { page, outside } = await open(1280, 800);
  await page.fill("#place-input", "TR18 2AB");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() =>
    /did not answer/.test(document.querySelector("#search-message")!.textContent!),
  );
  assert.deepEqual(
    outside.filter((u) => u.includes("postcodes")),
    ["https://api.postcodes.io/outcodes/TR18"],
  );
});
test("nothing overflows the page sideways", async () => {
  for (const w of [360, 820, 1280]) {
    const { page } = await open(w, 800, "#place=London&at=51.5085,-0.1257&year=2035&view=detailed");
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      `width ${w}`,
    );
  }
});
test("the left-hand navigation shows on a laptop and the footer names GoatCounter", async () => {
  const { page } = await open(1280, 800);
  const box = (await page.locator("#quarto-sidebar").boundingBox())!;
  assert.ok(box.x < 5 && box.width > 150);
  assert.match(await textOf(page, "footer"), /GoatCounter/);
});

const LONDON = "#place=London&at=51.5085,-0.1257&year=2035&view=detailed";

test("adding to and removing from the comparison keeps the keyboard focus in place", async () => {
  const { page } = await open(1280, 800, LONDON);
  const focused = () =>
    page.evaluate(
      () => document.activeElement!.id || (document.activeElement as HTMLElement).dataset.act,
    );
  await page.click("[data-act=compare]");
  assert.equal(await focused(), "comparison");
  await page.click("[data-act=uncompare]");
  assert.equal(await focused(), "compare");
});

test("a slow postcode reply does not replace a newer choice", async () => {
  const { page } = await open(1280, 800);
  let reply!: () => Promise<void>;
  const asked = new Promise<void>((resolve) => {
    page.route("https://api.postcodes.io/**", (route) => {
      reply = () =>
        route.fulfill({
          headers: { "access-control-allow-origin": "*" },
          json: { result: { latitude: 50.12, longitude: -5.54, country: ["England"] } },
        });
      resolve();
    });
  });
  await page.fill("#place-input", "TR18 2AB");
  await page.keyboard.press("Enter");
  await asked;
  await page.fill("#place-input", "Leeds");
  await page.keyboard.press("Enter");
  await Promise.all([page.waitForResponse(/postcodes/), reply()]);
  await page.waitForTimeout(100);
  assert.match(await textOf(page, "#place-name"), /Leeds/);
});

test("a climate file that fails to load gives a message and can be tried again", async () => {
  const { page, errors } = await open(1280, 800, "#year=2035&view=detailed");
  let isBroken = true;
  await page.route("**/climate.json", (route) => (isBroken ? route.abort() : route.continue()));
  await page.click('[data-act=example][data-value="London"]');
  await page.waitForSelector("#climate-table .notice", { state: "attached" });
  isBroken = false;
  await page.click('[data-act=year][data-value="2050"]');
  await page.waitForSelector("#climate-table table", { state: "attached" });
  assert.deepEqual(errors, []);
});

test("a zone with no published balance says so", async () => {
  const { page, errors } = await open(1280, 800);
  await page.fill("#place-input", "Barton upon Humber");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() =>
    /Barton/.test(document.querySelector("#place-name")?.textContent ?? ""),
  );
  assert.match((await heads(page))[0], /no balance for the South Humber Bank zone/);
  assert.deepEqual(errors, []);
});

test("markup in a shared link is shown as text", async () => {
  const name = encodeURIComponent("<img src=x onerror=alert(1)>");
  const { page } = await open(1280, 800, `#place=${name}&at=51.5085,-0.1257`);
  assert.match(await textOf(page, "#place-name"), /<img src=x/);
  assert.equal(await page.locator("#results img").count(), 0);
});

test("the map has a scale bar that follows the zoom, and a north arrow", async () => {
  const { page, errors } = await open(1280, 800);
  const length = async () =>
    Number((await page.getAttribute(".map-scale [role=img]", "aria-label"))!.match(/[\d.]+/)![0]);
  const wholeMap = await length();
  await page.click(".leaflet-control-zoom-in");
  await page.waitForFunction(
    (before) =>
      !document
        .querySelector(".map-scale [role=img]")!
        .ariaLabel!.includes(` ${before} kilometres`),
    wholeMap,
  );
  assert.ok((await length()) < wholeMap);
  assert.equal(await page.getAttribute(".map-north svg", "aria-label"), "North is up");
  assert.deepEqual(errors, []);
  await page.close();
});

test("each choice has a heading, and links to the old expert view open the detailed view", async () => {
  const { page } = await open(390, 844, "#view=expert");
  assert.deepEqual(await page.$$eval("h2.step", (all) => all.map((h) => h.textContent)), [
    "1. Choose a place",
    "2. Choose a year",
    "3. Choose how much detail",
  ]);
  assert.equal(
    await page.getAttribute("[data-act=view][data-value=detailed]", "aria-pressed"),
    "true",
  );
  await page.close();
});

test("every page describes itself to search engines and link previews", async () => {
  const page = await browser.newPage();
  await page.route(
    (url) => !url.href.startsWith(base),
    (route) => route.abort(),
  );
  const descriptions = new Set();
  const pages = [
    "index",
    "added-value",
    "methodology",
    "countries",
    "sources",
    "data-dictionary",
    "decisions",
  ];
  for (const name of pages) {
    await page.goto(`${base}${name}.html`);
    const content = (selector: string) =>
      page.getAttribute(selector, "content").then((text) => text!);
    const description = await content('meta[name="description"]');
    assert.ok(description.length > 50 && description.length < 200, `${name}: ${description}`);
    descriptions.add(description);
    assert.match(await content('meta[property="og:image"]'), /^https:.*social-card\.png$/);
    assert.match((await page.getAttribute('link[rel="canonical"]', "href"))!, /^https:/);
    assert.equal(await page.getAttribute("html", "lang"), "en-GB");
  }
  assert.equal(descriptions.size, pages.length);
  await page.goto(`${base}index.html`);
  const structured = JSON.parse(await textOf(page, 'script[type="application/ld+json"]'));
  assert.equal(structured["@type"], "WebApplication");
  await page.close();
});

test("groundwater shows where there is data, and picking a borehole keeps the focus", async () => {
  const { page, errors } = await open(1280, 800, LONDON);
  const headline = () => textOf(page, '[data-headline="groundwater"]');
  const first = await headline();
  await page.selectOption("#borehole-pick", { index: 1 });
  assert.notEqual(await headline(), first);
  assert.equal(await page.evaluate(() => document.activeElement!.id), "borehole-pick");
  await page.fill("#place-input", "Belfast");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() =>
    /Belfast/.test(document.querySelector("#place-name")?.textContent ?? ""),
  );
  assert.match(await textOf(page, "#results"), /No groundwater projections for Northern Ireland/);
  assert.equal(await page.locator("#borehole-pick").count(), 0);
  assert.deepEqual(errors, []);
});

const placeName = (page: Page) => textOf(page, "#place-name");
async function search(page: Page, text: string) {
  await page.fill("#place-input", text);
  await page.keyboard.press("Enter");
}

test("a name shared by several towns opens a list instead of guessing", async () => {
  const { page, errors } = await open(1280, 800);
  await search(page, "St Ives");
  assert.match(await textOf(page, "#search-message"), /There are 3 places called St Ives/);
  await page.click("#place-list li:has-text('Cambridgeshire')");
  assert.match(await placeName(page), /St Ives/);
  assert.match(await textOf(page, "#results"), /Cambridge Water/);
  await search(page, "Camebridge");
  assert.match(await textOf(page, "#search-message"), /Did you mean/);
  await search(page, "D02 X285");
  assert.match(await textOf(page, "#search-message"), /Eircodes cannot be looked up/);
  assert.deepEqual(errors, []);
  await page.close();
});

test("the browser's Back button returns to the last place", async () => {
  const { page } = await open(1280, 800, LONDON);
  await search(page, "Leeds");
  assert.match(await placeName(page), /Leeds/);
  await page.click('[data-act=year][data-value="2050"]');
  await page.goBack();
  assert.match(await placeName(page), /London/);
  await page.close();
});

test("a compared zone is still there when the link is opened again", async () => {
  const { page } = await open(1280, 800, LONDON);
  await page.click("[data-act=compare]");
  const link = await page.evaluate(() => location.hash);
  await page.close();
  const { page: second } = await open(1280, 800, link);
  assert.equal(await second.locator("[data-act=uncompare]").count(), 1);
  await second.close();
});

test("every result says what it means for people who live there", async () => {
  const { page, errors } = await open(390, 844);
  for (const name of ["London", "Cardiff", "Edinburgh", "Belfast", "Wexford"]) {
    await search(page, name);
    assert.match(await placeName(page), new RegExp(name));
    assert.equal(await textOf(page, "#meaning"), "What this means for you");
    assert.ok((await page.locator("#meaning ~ ul a").count()) > 0, name);
  }
  assert.deepEqual(errors, []);
  await page.close();
});

test("the downloads give files with the zones and the figures for the place", async () => {
  const { page } = await open(1280, 800, LONDON);
  const saved = async (selector: string) => {
    const [download] = await Promise.all([page.waitForEvent("download"), page.click(selector)]);
    return {
      name: download.suggestedFilename(),
      text: await readFile(await download.path(), "utf8"),
    };
  };
  const all = await saved('[data-act=csv][data-value="all"]');
  const zones = new Set(
    all.text
      .trim()
      .split("\n")
      .slice(1)
      .map((row) => row.split(",")[0]),
  );
  assert.equal(zones.size, 99);
  const place = await saved('[data-act=csv][data-value="environment"]');
  assert.match(place.name, /^rivers-groundwater-climate\.csv$/);
  assert.match(place.text, /river flow/);
  await page.close();
});

test("the newer river projections come first and are compared with the earlier ones", async () => {
  const { page, errors } = await open(
    1280,
    800,
    "#place=Huntingdon&at=52.3305,-0.1865&year=2050&view=simple",
  );
  const rivers = page.locator("section:has(#rivers)");
  assert.match(await rivers.locator(".preliminary").innerText(), /New and preliminary/);
  const agreement = rivers.locator("[data-headline=agreement]");
  assert.match(await agreement.innerText(), /do not cover this gauge.*Bedford Ouse at Offord/);
  await rivers.locator("#gauge-pick").selectOption("33026");
  assert.match(await rivers.locator("[data-headline=river]").innerText(), /Bedford Ouse/);
  assert.match(await agreement.innerText(), /both point to/);
  await rivers.locator("#compare-projections summary").click();
  assert.equal(await rivers.locator("#compare-projections .earlier").count(), 3);
  assert.match(await rivers.locator(".source").innerText(), /CANARI-LE.*eFLaG/s);
  assert.deepEqual(errors, []);
  await page.close();
});

test("on a phone the map comes after the options and before the results", async () => {
  const { page } = await open(390, 844);
  const top = async (selector: string) => (await page.locator(selector).boundingBox())!.y;
  const mapTop = await top("#map");
  assert.ok((await top(".switches")) < mapTop && mapTop < (await top("#results")));
  assert.ok(mapTop < 700, "the map starts on the first screen");
  await search(page, "Leeds");
  await page.waitForTimeout(200);
  assert.ok((await top("#map")) < 100, "a new place brings the map into view");
  assert.ok((await top("#place-name")) < 844, "with the start of the results below it");
  await page.close();
});

test("dark mode follows the device, and the menu changes it for the map too", async () => {
  const context = await browser.newContext({ colorScheme: "dark" });
  const page = await context.newPage();
  await page.route(
    (url) => !url.href.startsWith(base),
    (route) => route.abort(),
  );
  await page.goto(`${base}index.html`);
  await page.waitForSelector("#results h2");
  const colours = () =>
    page.evaluate(() => [
      getComputedStyle(document.body).backgroundColor,
      getComputedStyle(document.querySelector(".leaflet-land-pane path")!).fill,
    ]);
  const dark = await colours();
  assert.equal(dark[0], "rgb(15, 29, 36)");
  await page.click(".quarto-color-scheme-toggle");
  await page.waitForFunction(
    () => getComputedStyle(document.body).backgroundColor === "rgb(255, 255, 255)",
  );
  assert.notEqual((await colours())[1], dark[1]);
  await context.close();
});

test("no page scrolls sideways on a phone", async () => {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  await page.route(
    (url) => !url.href.startsWith(base),
    (route) => route.abort(),
  );
  for (const name of ["added-value", "countries", "methodology", "sources", "data-dictionary"]) {
    await page.goto(`${base}${name}.html`);
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(extra <= 1, `${name}: ${extra}`);
  }
  await page.close();
});
