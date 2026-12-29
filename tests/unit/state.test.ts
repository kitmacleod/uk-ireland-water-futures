import assert from "node:assert/strict";
import test from "node:test";
import { CHOSEN_POINT, formatHash, parseHash } from "../../site/app/state.ts";
import type { State } from "../../site/app/types.ts";
import { findPlace, siteData } from "../helpers.ts";

const parse = (hash: string) => parseHash(hash, siteData.places, siteData.england.zones);

test("a link reads back to the same place, year and view", () => {
  const state: Pick<State, "place" | "year" | "view" | "compare"> = {
    place: findPlace("Leeds", "England"),
    year: 2050,
    view: "detailed",
    compare: ["TWSLND"],
  };
  assert.deepEqual(parse(formatHash(state)), state);
});

test("a place outside the index keeps its name and position", () => {
  assert.deepEqual(parse("#place=Home&at=51.5,-0.1").place, { name: "Home", lat: 51.5, lon: -0.1 });
  assert.equal(parse("#at=51.5,-0.1").place!.name, CHOSEN_POINT);
});

test("links made when the detailed view was called expert still work", () => {
  assert.equal(parse("#view=expert").view, "detailed");
});

test("a malformed link falls back to the defaults", () => {
  const defaults = { place: null, year: 2035, view: "simple", compare: [] };
  for (const hash of [
    "",
    "#",
    "#year=1999&view=x",
    "#at=1",
    "#at=,",
    "#at=a,b",
    "#at=999,0",
    "#compare=x,,__proto__",
  ]) {
    assert.deepEqual(parse(hash), defaults, hash);
  }
});
