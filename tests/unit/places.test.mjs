import assert from "node:assert/strict";
import test from "node:test";
import { postcodeDistrict, searchPlaces } from "../../site/app/model/places.js";
import { siteData } from "../helpers.mjs";

const search = (text) => searchPlaces(siteData.places, text);

test("only the first half of a postcode is ever used", () => {
  const expected = {
    "tr18 2ab": "TR18",
    SW1A1AA: "SW1A",
    "M1 1AE": "M1",
    BT7: "BT7",
    Leeds: null,
    "D02 X285": null, // An Irish Eircode.
  };
  for (const [text, district] of Object.entries(expected)) {
    assert.equal(postcodeDistrict(text), district, text);
  }
});

test("search prefers exact and larger places, and ignores accents", () => {
  assert.equal(search("newport")[0].name, "Newport");
  assert.equal(search("dun laoghaire")[0].nation, "Ireland");
  assert.equal(search("gaillimh")[0].name, "Galway");
  assert.equal(search("londonderry")[0].name, "Derry");
  assert.deepEqual(search("zzzz"), []);
  assert.deepEqual(search("l"), [], "one letter is too short");
});
