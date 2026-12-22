import assert from "node:assert/strict";
import test from "node:test";

import { selectTests } from "../../src/features/selection.js";

const RULES = [
  { paths: ["apps/api-server/**/order*"], suites: ["order-api"], grep: "@regression" },
  { paths: ["qa-automation/order-creation/**"], suites: ["order-ui"], grep: "@smoke" },
];
const files = (...paths) => paths.map((path) => ({ path }));

test("no changed files selects nothing, so the job may skip", () => {
  const result = selectTests({ files: [], rules: RULES, fallbackGrep: "@regression" });
  assert.deepEqual(result.selectedTests, []);
  assert.equal(result.fallback, false);
});

test("mapped files select the grep of their rules, combined", () => {
  const result = selectTests({ files: files("apps/api-server/internal/order_service.go", "qa-automation/order-creation/tests/x.spec.js"), rules: RULES, fallbackGrep: "@regression" });
  assert.equal(result.grep, "@regression|@smoke");
  assert.equal(result.fallback, false);
  assert.equal(result.mapped, 2);
});

test("a file no rule maps never causes a skip: the fallback is selected", () => {
  const result = selectTests({ files: files("README.md"), rules: RULES, fallbackGrep: "@regression" });
  assert.equal(result.selectedTests.length, 1);
  assert.equal(result.grep, "@regression");
  assert.equal(result.fallback, true);
  assert.deepEqual(result.unmapped, ["README.md"]);
});

test("a change that maps and one that does not together still run the fallback too", () => {
  const result = selectTests({ files: files("qa-automation/order-creation/x.js", "docs/notes.md"), rules: RULES, fallbackGrep: "@regression" });
  assert.equal(result.grep, "@smoke|@regression");
  assert.equal(result.fallback, true);
});

test("an unmapped change with no fallback named is an error, not a silent skip", () => {
  assert.throws(() => selectTests({ files: files("README.md"), rules: RULES, fallbackGrep: "" }), /no fallbackGrep/);
});
