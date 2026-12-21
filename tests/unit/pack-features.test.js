import assert from "node:assert/strict";
import test from "node:test";

import { FEATURES, validatePack } from "../../src/products/validate-pack.js";

const BASE = { id: "p", displayName: "P", targetLabel: "t" };
const WITH_SPEC = { ...BASE, features: ["api-catalog"], sources: { openapi: "openapi.json" } };
const WITH_PERF = {
  ...BASE,
  features: ["performance"],
  sources: { performance: { endpoints: [{ method: "GET", path: "/health" }] } },
};

test("the available features are the ones the engine implements (five)", () => {
  assert.deepEqual(FEATURES, ["api-catalog", "performance", "pr-analysis", "ask", "ticket-qa"]);
});

test("a pack with no features and no sources is valid", () => {
  assert.doesNotThrow(() => validatePack("p", BASE, []));
});

test("an unknown or repeated feature is rejected", () => {
  assert.throws(() => validatePack("p", { ...BASE, features: ["pr-analyzer"] }, []), /unknown feature "pr-analyzer"/);
  assert.throws(() => validatePack("p", { ...BASE, features: ["performance", "performance"] }, []), /must not repeat/);
});

test("a feature needs its source", () => {
  assert.throws(() => validatePack("p", { ...BASE, features: ["api-catalog"] }, []), /needs sources.openapi/);
  assert.throws(() => validatePack("p", { ...BASE, features: ["performance"] }, []), /needs sources.performance/);
});

test("an unknown source is rejected", () => {
  assert.throws(() => validatePack("p", { ...BASE, sources: { jira: {} } }, []), /unknown source "jira"/);
});

test("the OpenAPI source must name a .json file", () => {
  assert.throws(() => validatePack("p", { ...BASE, sources: { openapi: "spec.yaml" } }, []), /must be the name of a .json file/);
});

test("performance endpoints must be relative paths", () => {
  const bad = { ...BASE, sources: { performance: { endpoints: [{ method: "GET", path: "https://other.example/x" }] } } };
  assert.throws(() => validatePack("p", bad, []), /must start with "\/"/);
});

test("writing endpoints are refused unless the pack allows writes", () => {
  const write = { ...BASE, sources: { performance: { endpoints: [{ method: "POST", path: "/orders" }] } } };
  assert.throws(() => validatePack("p", write, []), /writes data; set allowWrites/);
  const allowed = { ...BASE, sources: { performance: { endpoints: [{ method: "POST", path: "/orders" }], allowWrites: true } } };
  assert.doesNotThrow(() => validatePack("p", allowed, []));
});

test("a valid performance feature passes and returns its sources", () => {
  const checked = validatePack("p", WITH_PERF, []);
  assert.deepEqual(checked.features, ["performance"]);
  assert.equal(checked.sources.performance.endpoints.length, 1);
  assert.equal(validatePack("p", WITH_SPEC, []).features[0], "api-catalog");
});
