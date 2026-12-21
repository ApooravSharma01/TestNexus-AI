import assert from "node:assert/strict";
import test from "node:test";

import { releaseVerdict } from "./release.js";

const run = (status) => ({ status, startedAt: "2026-01-01T00:00:00Z", durationMs: 1 });

test("no suites means no verdict", () => {
  assert.equal(releaseVerdict([]).state, "none");
});

test("a failing last run blocks the release", () => {
  const verdict = releaseVerdict([{ id: "a", lastRun: run("passed") }, { id: "b", lastRun: run("timeout") }]);
  assert.equal(verdict.state, "blocked");
  assert.deepEqual(verdict.suites.map((suite) => suite.id), ["b"]);
});

test("a suite that never ran, or was cancelled, makes the release incomplete", () => {
  assert.equal(releaseVerdict([{ id: "a", lastRun: null }]).state, "incomplete");
  assert.equal(releaseVerdict([{ id: "a", lastRun: run("cancelled") }]).state, "incomplete");
});

test("all suites passed on their last run means ready", () => {
  const verdict = releaseVerdict([{ id: "a", lastRun: run("passed") }, { id: "b", lastRun: run("passed") }]);
  assert.equal(verdict.state, "ready");
  assert.match(verdict.detail, /All 2 suites/);
});
