import assert from "node:assert/strict";
import test from "node:test";

import { describeSuite } from "../../src/suites/suite-registry.js";
import { validateSuites } from "../../src/suites/validate-suites.js";

const good = { id: "smoke-login", label: "Login smoke", npmScript: "test:smoke" };

test("an empty suite list is valid", () => {
  assert.deepEqual(validateSuites([]), []);
});

test("a suite needs a label and either an npmScript or a command", () => {
  assert.throws(() => validateSuites([{ ...good, npmScript: "" }]), /invalid npmScript/);
  assert.throws(() => validateSuites([{ ...good, label: undefined }]), /missing "label"/);
});

test("ids must be lowercase, digits and dashes, and unique", () => {
  assert.throws(() => validateSuites([{ ...good, id: "Bad Id" }]), /must be lowercase/);
  assert.throws(() => validateSuites([good, { ...good }]), /Duplicate suite id/);
});

test("live must be a boolean when given", () => {
  assert.throws(() => validateSuites([{ ...good, live: "yes" }]), /field "live" must be true or false/);
});

test("the dashboard sees only the safe fields of a suite", () => {
  const described = describeSuite({ ...good, description: "d", live: true, secret: "x" });
  assert.deepEqual(Object.keys(described).sort(), ["description", "id", "label", "live", "run"]);
  assert.equal(described.run, "npm run test:smoke");
});
