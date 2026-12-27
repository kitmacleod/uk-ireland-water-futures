import assert from "node:assert/strict";
import test from "node:test";
import { joinGauges } from "../../site/app/data.js";
import { describeAgreement, newest } from "../../site/app/views/projections.js";

const record = (id, name) => ({ id, name, flow: {}, rain: {}, pet: {}, models: {} });
const flows = (q95, summer, winter) => ({
  q95: { mid: q95 },
  summer: { mid: summer },
  winter: { mid: winter },
});

test("a gauge in both sets appears once, and the newer set is preferred", () => {
  const gauges = joinGauges({
    canari: [record(1, "both"), record(2, "newer only")],
    eflag: [record(1, "both"), record(3, "earlier only")],
  });
  assert.deepEqual(gauges.map(({ id }) => id).sort(), [1, 2, 3]);
  assert.deepEqual(gauges.map(newest), ["canari", "canari", "eflag"]);
  assert.deepEqual(Object.keys(gauges[0].projections), ["canari", "eflag"]);
});

test("the comparison says where the two sets agree and where they do not", () => {
  assert.equal(
    describeAgreement(flows(-30, -20, -10), flows(-40, -25, -5)),
    "The newer and earlier projections both point to lower flows in dry spells, summer and winter.",
  );
  assert.equal(
    describeAgreement(flows(-26, -24, -4), flows(-32, -34, 4)),
    "The newer and earlier projections both point to lower flows in dry spells and summer. " +
      "In winter, the newer set points to lower flows and the earlier to higher flows.",
  );
  assert.match(
    describeAgreement(flows(-3, 1, 9), flows(3, 5, -9)),
    /^The newer and earlier projections differ\. In dry spells/,
  );
});
