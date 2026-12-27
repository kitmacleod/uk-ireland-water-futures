import assert from "node:assert/strict";
import test from "node:test";
import { distance, roundDistance } from "../../site/app/model/geography.js";

test("scale bar lengths are round and fit the space", () => {
  assert.deepEqual([134, 99, 50, 23, 1.9].map(roundDistance), [100, 50, 50, 20, 1]);
});

test("distances match a known pair of cities", () => {
  const london = { lat: 51.5074, lon: -0.1278 };
  const edinburgh = { lat: 55.9533, lon: -3.1883 };
  assert.ok(Math.abs(distance(london, edinburgh) - 534) < 3);
});
