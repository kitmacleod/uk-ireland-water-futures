import assert from "node:assert/strict";
import test from "node:test";
import { chooseGroundwater } from "../../site/app/views/groundwater.ts";
import type { Nation } from "../../site/app/types.ts";
import { findPlace, siteData } from "../helpers.ts";

const choose = (name: string, nation: Nation, borehole: string | null = null) =>
  chooseGroundwater(findPlace(name, nation), nation, borehole, siteData.groundwater);

test("the nearest borehole is shown unless another is picked", () => {
  const { nearby, shown } = choose("Marlborough", "England")!;
  assert.equal(shown, nearby[0]);
  const second = nearby[1].borehole.name;
  assert.equal(choose("Marlborough", "England", second)!.shown!.borehole.name, second);
  assert.equal(
    choose("Marlborough", "England", "Not a borehole")!.shown!.borehole,
    shown!.borehole,
  );
});

test("a distant borehole is left out, but recharge is still shown", () => {
  const { shown, body } = choose("Stornoway", "Scotland")!;
  assert.equal(shown, null);
  assert.ok(body.recharge["2035"].annual);
});

test("nothing is shown across the sea in Northern Ireland or Ireland", () => {
  assert.equal(choose("Belfast", "Northern Ireland"), null);
  assert.equal(choose("Cork", "Ireland"), null);
});
