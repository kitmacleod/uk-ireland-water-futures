import assert from "node:assert/strict";
import test from "node:test";
import * as format from "../../site/app/format.js";

test("signed values use a real minus sign, and zero has no sign", () => {
  assert.equal(format.formatSigned(2.34), "+2.3");
  assert.equal(format.formatSigned(-2.34), "−2.3");
  assert.equal(format.formatSigned(-0.04), "0.0");
});

test("small amounts keep more digits than large ones", () => {
  assert.equal(format.formatAmount(-1234.5), "1,235");
  assert.equal(format.formatAmount(2.34), "2.3");
  assert.equal(format.formatAmount(0.034), "0.03");
});

test("missing cells say so", () => {
  assert.equal(format.formatCell(null), "not given");
  assert.equal(format.formatCell(0), "0.0");
});

test("plan years and river names read naturally", () => {
  assert.equal(format.formatPlanYear(2049), "2049–50");
  assert.equal(
    format.formatGaugeName({ river: "Thames", name: "Kingston" }),
    "River Thames at Kingston",
  );
  assert.equal(
    format.formatGaugeName({ river: "Mells Brook", name: "Vallis" }),
    "Mells Brook at Vallis",
  );
});
