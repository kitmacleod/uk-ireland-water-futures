// Opens the built site in a browser. Run "quarto render site" first.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const dir = new URL("../../site/_site/", import.meta.url).pathname;
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".geojson": "application/json",
  ".woff2": "font/woff2",
};
let server, browser, base;
before(async () => {
  server = createServer(async (q, r) => {
    const p = normalize(decodeURIComponent(new URL(q.url, "http://x").pathname)).replace(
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
  await new Promise((ok) => server.once("listening", ok));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(width, height, hash = "") {
  const page = await browser.newPage({ viewport: { width, height } }),
    errors = [],
    outside = [];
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
const heads = (page) => page.$$eval("[data-headline]", (e) => e.map((x) => x.textContent.trim()));

test("both views show the same headlines, in both years, in every country", async () => {
  const { page, errors } = await open(1280, 800);
  for (const name of ["London", "Cardiff", "Edinburgh", "Belfast", "Wexford"]) {
    await page.fill("#place-input", name);
    await page.keyboard.press("Enter");
    for (const year of ["2035", "2050"]) {
      await page.click(`[data-act=year][data-value="${year}"]`);
      await page.click("[data-act=view][data-value=simple]");
      const simple = await heads(page);
      await page.click("[data-act=view][data-value=expert]");
      const expert = await heads(page);
      assert.ok(simple.length >= 1 && (await page.textContent("#place-name")).includes(name), name);
      assert.deepEqual(simple, expert, `${name} ${year}`);
    }
  }
  assert.deepEqual(errors, []);
});
test("a shared link opens the same place, and the place is never sent out", async () => {
  const { page, outside } = await open(
    1280,
    800,
    "#place=Leeds&at=53.7965,-1.5478&year=2050&view=expert",
  );
  assert.match(await page.textContent("#place-name"), /Leeds in about 2050/);
  await page.waitForSelector("#climate-table table");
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
    /did not answer/.test(document.querySelector("#search-message").textContent),
  );
  assert.deepEqual(
    outside.filter((u) => u.includes("postcodes")),
    ["https://api.postcodes.io/outcodes/TR18"],
  );
});
test("nothing overflows the page sideways", async () => {
  for (const w of [360, 820, 1280]) {
    const { page } = await open(w, 800, "#place=London&at=51.5085,-0.1257&year=2035&view=expert");
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      `width ${w}`,
    );
  }
});
test("the left-hand navigation shows on a laptop and the footer names GoatCounter", async () => {
  const { page } = await open(1280, 800);
  const box = await page.locator("#quarto-sidebar").boundingBox();
  assert.ok(box.x < 5 && box.width > 150);
  assert.match(await page.textContent("footer"), /GoatCounter/);
});

const LONDON = "#place=London&at=51.5085,-0.1257&year=2035&view=expert";

test("adding to and removing from the comparison keeps the keyboard focus in place", async () => {
  const { page } = await open(1280, 800, LONDON);
  const focused = () =>
    page.evaluate(() => document.activeElement.id || document.activeElement.dataset.act);
  await page.click("[data-act=compare]");
  assert.equal(await focused(), "comparison");
  await page.click("[data-act=uncompare]");
  assert.equal(await focused(), "compare");
});

test("a slow postcode reply does not replace a newer choice", async () => {
  const { page } = await open(1280, 800);
  let reply;
  const asked = new Promise((resolve) => {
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
  assert.match(await page.textContent("#place-name"), /Leeds/);
});

test("a climate file that fails to load gives a message and can be tried again", async () => {
  const { page, errors } = await open(1280, 800, "#year=2035&view=expert");
  let isBroken = true;
  await page.route("**/climate.json", (route) => (isBroken ? route.abort() : route.continue()));
  await page.click('[data-act=example][data-value="London"]');
  await page.waitForSelector("#climate-table .notice");
  isBroken = false;
  await page.click('[data-act=year][data-value="2050"]');
  await page.waitForSelector("#climate-table table");
  assert.deepEqual(errors, []);
});

test("a zone with no published balance says so", async () => {
  const { page, errors } = await open(1280, 800);
  await page.fill("#place-input", "Barton upon Humber");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() =>
    /Barton/.test(document.querySelector("#place-name")?.textContent),
  );
  assert.match((await heads(page))[0], /no balance for the South Humber Bank zone/);
  assert.deepEqual(errors, []);
});

test("markup in a shared link is shown as text", async () => {
  const name = encodeURIComponent("<img src=x onerror=alert(1)>");
  const { page } = await open(1280, 800, `#place=${name}&at=51.5085,-0.1257`);
  assert.match(await page.textContent("#place-name"), /<img src=x/);
  assert.equal(await page.locator("#results img").count(), 0);
});
