import assert from "node:assert/strict";
import test from "node:test";
import {
  areaLabels,
  exactPlaces,
  isEircode,
  isObvious,
  postcodeDistrict,
  searchPlaces,
  similarPlaces,
} from "../../site/app/model/places.ts";
import { siteData } from "../helpers.ts";

const search = (text: string) => searchPlaces(siteData.places, text);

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

test("places that share a name can be told apart", () => {
  const stIves = exactPlaces(siteData.places, "St. Ives");
  assert.deepEqual(stIves.map(({ area }) => area).sort(), ["Cambridgeshire", "Cornwall", "Dorset"]);
  const labels = areaLabels(stIves, {});
  assert.equal(new Set(labels).size, 3);
});

test("a city is chosen over a village of the same name, but similar towns are not", () => {
  assert.equal(isObvious(exactPlaces(siteData.places, "Leeds")), true);
  assert.equal(isObvious(exactPlaces(siteData.places, "Newport")), false);
});

test("Welsh and Gaelic names and Saint in full find the place", () => {
  assert.equal(search("caerdydd")[0].name, "Cardiff");
  assert.equal(search("abertawe")[0].name, "Swansea");
  assert.equal(search("saint neots")[0].name, "St Neots");
});

test("a misspelt name finds similar places, largest first", () => {
  assert.equal(similarPlaces(siteData.places, "camebridge")[0].name, "Cambridge");
  assert.equal(similarPlaces(siteData.places, "Birmingam")[0].name, "Birmingham");
  assert.deepEqual(similarPlaces(siteData.places, "zzzzzz"), []);
});

test("Eircodes are recognised, and towns and UK postcodes are not", () => {
  for (const text of ["D02 X285", "h91e9x8", "D02"]) assert.equal(isEircode(text), true, text);
  for (const text of ["Leeds", "TR18 2AB", "M1 1AE", ""])
    assert.equal(isEircode(text), false, text);
});
