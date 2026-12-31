const test = require("node:test");
const assert = require("node:assert/strict");
const { computeStats } = require("./consumer");
const { generateNewPrice } = require("./producer");

test("computeStats matches the worked example of the assignment", () => {
  const { mar, mean, ...rest } = computeStats([1.0, 1.1, 1.2, 1.15]);
  assert.deepEqual(rest, { low: 1, high: 1.2, opening: 1, closing: 1.15 });
  assert.ok(Math.abs(mean - 1.1125) < 1e-9);
  assert.ok(Math.abs(mar - (0.1 / 1.1 + 0.1 / 1.2 + 0.05 / 1.15) / 3) < 1e-9);
});

test("a single price has no change", () => {
  assert.equal(computeStats([5]).mar, 0);
});

test("prices stay within one jump and never become negative", () => {
  for (let i = 0; i < 1000; i++) {
    assert.ok(Math.abs(generateNewPrice(100, 2) - 100) <= 2);
    assert.ok(generateNewPrice(0.5, 10) >= 0);
  }
});
