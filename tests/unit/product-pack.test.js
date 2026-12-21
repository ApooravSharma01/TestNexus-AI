import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { loadPackProfile, neutralPack } from "../../src/products/load-pack.js";
import { validatePack } from "../../src/products/validate-pack.js";

const GOOD = { id: "demo", displayName: "Demo", targetLabel: "demo environment" };
const SUITE = { id: "demo-smoke", label: "Smoke", npmScript: "test" };

test("no pack set: neutral profile with no suites", () => {
  assert.deepEqual(loadPackProfile(""), neutralPack());
  assert.deepEqual(neutralPack().suites, []);
});

test("the example pack loads", () => {
  const pack = loadPackProfile("example");
  assert.equal(pack.id, "example");
  assert.equal(pack.targetLabel, "test environment");
});

test("the demo pack loads its suites from suites.json", () => {
  const pack = loadPackProfile("demo-shop");
  assert.ok(pack.suites.length >= 1);
  assert.ok(pack.suites.every((suite) => suite.npmScript));
});

test("a valid profile passes and returns its suites", () => {
  const checked = validatePack("demo", GOOD, [SUITE]);
  assert.equal(checked.profile.displayName, "Demo");
  assert.equal(checked.suites.length, 1);
});

test("unknown profile fields are rejected, so obsolete fields fail loudly", () => {
  assert.throws(() => validatePack("demo", { ...GOOD, endpoints: {} }, []), /unknown field "endpoints"/);
});

test("the profile id must match the folder name", () => {
  assert.throws(() => validatePack("demo", { ...GOOD, id: "other" }, []), /must match the folder name/);
});

test("required profile text must be present and bounded", () => {
  assert.throws(() => validatePack("demo", { ...GOOD, displayName: "" }, []), /"displayName" must be a non-empty string/);
  assert.throws(() => validatePack("demo", { ...GOOD, targetLabel: "x".repeat(41) }, []), /at most 40 characters/);
});

test("a bad suite makes the whole pack invalid, with the pack name in the message", () => {
  assert.throws(() => validatePack("demo", GOOD, [{ ...SUITE, npmScript: "" }]), /Product pack "demo".*npmScript/);
});

test("an invalid or missing pack is rejected", () => {
  assert.throws(() => loadPackProfile("../etc"), /is not a pack/);
  assert.throws(() => loadPackProfile("no-such-pack"), /is not a pack/);
});

test("a pack with broken JSON reports which file", () => {
  const productsDir = mkdtempSync(join(tmpdir(), "tn-pack-"));
  mkdirSync(join(productsDir, "broken"), { recursive: true });
  writeFileSync(join(productsDir, "broken", "profile.json"), "{ not json");
  try {
    assert.throws(() => loadPackProfile("broken", { productsDir }), /profile.json is not valid JSON/);
  } finally {
    rmSync(productsDir, { recursive: true, force: true });
  }
});

test("a pack without suites.json has no suites", () => {
  const productsDir = mkdtempSync(join(tmpdir(), "tn-pack-"));
  mkdirSync(join(productsDir, "bare"), { recursive: true });
  writeFileSync(join(productsDir, "bare", "profile.json"), JSON.stringify({ ...GOOD, id: "bare" }));
  try {
    assert.deepEqual(loadPackProfile("bare", { productsDir }).suites, []);
  } finally {
    rmSync(productsDir, { recursive: true, force: true });
  }
});
