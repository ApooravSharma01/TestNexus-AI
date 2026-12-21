import assert from "node:assert/strict";
import test from "node:test";

import { validateSuites } from "../../src/suites/validate-suites.js";

const base = { id: "s1", label: "Suite" };

test("a suite needs exactly one of npmScript or command", () => {
  assert.throws(() => validateSuites([base]), /needs exactly one of/);
  assert.throws(() => validateSuites([{ ...base, npmScript: "test", command: ["x"] }]), /needs exactly one of/);
  assert.doesNotThrow(() => validateSuites([{ ...base, npmScript: "test" }]));
  assert.doesNotThrow(() => validateSuites([{ ...base, command: ["npx", "playwright", "test"] }]));
});

test("a command must be a non-empty list of strings", () => {
  assert.throws(() => validateSuites([{ ...base, command: [] }]), /non-empty list of strings/);
  assert.throws(() => validateSuites([{ ...base, command: "npx test" }]), /non-empty list of strings/);
});

test("cwd must be an environment variable name, never a path", () => {
  assert.doesNotThrow(() => validateSuites([{ ...base, command: ["x"], cwd: "PROJECT_FOLDER" }]));
  assert.throws(() => validateSuites([{ ...base, command: ["x"], cwd: "/home/me/project" }]), /cwd must be the name of an environment variable/);
});

test("an npm script name cannot carry arguments", () => {
  assert.throws(() => validateSuites([{ ...base, npmScript: "test && rm -rf /" }]), /invalid npmScript/);
});
