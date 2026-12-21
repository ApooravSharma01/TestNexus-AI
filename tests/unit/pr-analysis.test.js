import assert from "node:assert/strict";
import test from "node:test";

import { analyzeChanges, checkCoverage, globToRegex, suitesFor } from "../../src/features/pr-analysis.js";

test("globs: ** crosses folders, * stays in one folder, ? is one character", () => {
  assert.ok(globToRegex("src/**").test("src/a/b/c.js"));
  assert.ok(globToRegex("src/*.js").test("src/a.js"));
  assert.ok(!globToRegex("src/*.js").test("src/a/b.js"));
  assert.ok(globToRegex("file?.txt").test("file1.txt"));
  assert.ok(!globToRegex("a.b").test("axb"), "dots are literal");
});

test("a path gets the suites of every rule that matches it", () => {
  const rules = [
    { paths: ["src/checkout/**"], suites: ["checkout-e2e"] },
    { paths: ["src/**"], suites: ["smoke"] },
  ];
  assert.deepEqual(suitesFor("src/checkout/cart.js", rules), ["checkout-e2e", "smoke"]);
  assert.deepEqual(suitesFor("docs/readme.md", rules), []);
});

test("the verdict says whether the change is covered, partly covered, uncovered, or empty", () => {
  const rules = [{ paths: ["src/**"], suites: ["smoke"] }];
  const file = (path) => ({ path, added: 1, removed: 0 });
  assert.equal(analyzeChanges({ files: [], rules }).verdict, "no-changes");
  assert.equal(analyzeChanges({ files: [file("src/a.js")], rules }).verdict, "covered");
  assert.equal(analyzeChanges({ files: [file("docs/a.md")], rules }).verdict, "uncovered");
  const partly = analyzeChanges({ files: [file("src/a.js"), file("docs/a.md")], rules });
  assert.equal(partly.verdict, "partly");
  assert.deepEqual(partly.unmapped, ["docs/a.md"]);
  assert.deepEqual(partly.suggestedSuites, ["smoke"]);
});

test("suites named by a rule but not in the pack are reported, not silently run", () => {
  const result = analyzeChanges({
    files: [{ path: "src/a.js", added: 1, removed: 0 }],
    rules: [{ paths: ["src/**"], suites: ["smoke", "ghost"] }],
    knownSuiteIds: ["smoke"],
  });
  assert.deepEqual(result.suggestedSuites, ["smoke"]);
  assert.deepEqual(result.unknownSuites, ["ghost"]);
});

test("coverage rules are checked with a clear message", () => {
  assert.throws(() => checkCoverage({}), /must be a list/);
  assert.throws(() => checkCoverage([{ paths: [], suites: ["a"] }]), /non-empty "paths"/);
  assert.throws(() => checkCoverage([{ paths: ["a"] }]), /"suites" list/);
  assert.doesNotThrow(() => checkCoverage([{ paths: ["a/**"], suites: ["s"] }]));
});
