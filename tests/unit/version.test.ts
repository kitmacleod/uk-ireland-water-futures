// The version number is written in three places, which must agree.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (file: string) => readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");

test("the package, the methodology page and the change log give the same version", () => {
  const { version } = JSON.parse(read("package.json"));
  assert.match(read("site/_variables.yml"), new RegExp(`^version: "${version}"$`, "m"));
  assert.equal(read("CHANGELOG.md").match(/^## \[(\d[^\]]*)\]/m)![1], version);
});
