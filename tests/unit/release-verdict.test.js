import assert from "node:assert/strict";
import test from "node:test";

import { releaseVerdict } from "../../src/features/release.js";

const NOW = new Date("2026-12-22T12:00:00Z");
const daysAgo = (days) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000).toISOString();

const passing = { id: "a", lastRun: { status: "passed" } };
const failing = { id: "b", lastRun: { status: "failed" } };
const never = { id: "c", lastRun: null };
const signedOff = { key: "T-1", signoff: { state: "ready" } };
const open = { key: "T-2", signoff: { state: "incomplete" } };
const blocked = { key: "T-3", signoff: { state: "blocked" } };
const perfOk = { status: "passed", users: 5, seconds: 10, result: { perEndpoint: [{ errors: 0 }] } };
const perfErrors = { status: "passed", users: 5, seconds: 10, result: { perEndpoint: [{ errors: 3 }] } };
const coveredChange = { verdict: "covered" };
const partlyChange = { verdict: "partly" };
const uncoveredChange = { verdict: "uncovered" };

test("ready only when every gate that applies passed", () => {
  const verdict = releaseVerdict({ enabled: ["ticket-qa", "performance", "pr-analysis"], suites: [passing], tickets: [signedOff], performance: perfOk, change: coveredChange });
  assert.equal(verdict.state, "ready");
  assert.ok(verdict.gates.every((gate) => gate.status === "pass"));
});

test("a failed suite, a blocked ticket or a failed request makes the release not ready", () => {
  assert.equal(releaseVerdict({ suites: [passing, failing] }).state, "not-ready");
  assert.equal(releaseVerdict({ enabled: ["ticket-qa"], suites: [passing], tickets: [signedOff, blocked] }).state, "not-ready");
  assert.equal(releaseVerdict({ enabled: ["performance"], suites: [passing], performance: perfErrors }).state, "not-ready");
  assert.equal(releaseVerdict({ enabled: ["pr-analysis"], suites: [passing], change: uncoveredChange }).state, "not-ready");
});

test("a suite that never ran, an open ticket or a partly covered change makes it conditional", () => {
  assert.equal(releaseVerdict({ suites: [passing, never] }).state, "conditional");
  assert.equal(releaseVerdict({ enabled: ["ticket-qa"], suites: [passing], tickets: [open] }).state, "conditional");
  assert.equal(releaseVerdict({ enabled: ["pr-analysis"], suites: [passing], change: partlyChange }).state, "conditional");
});

test("a gate exists only when its feature is on", () => {
  const verdict = releaseVerdict({ enabled: [], suites: [passing], performance: perfErrors, change: uncoveredChange });
  assert.deepEqual(verdict.gates.map((gate) => gate.id), ["suites"]);
  assert.equal(verdict.state, "ready");
});

test("no load test or change analysis yet is a check, not a failure", () => {
  const verdict = releaseVerdict({ enabled: ["performance", "pr-analysis"], suites: [passing] });
  assert.equal(verdict.state, "conditional");
  assert.ok(verdict.gates.every((gate) => gate.status !== "fail"));
});

test("a pack with no suites is conditional, and a cancelled load test is not a failure", () => {
  assert.equal(releaseVerdict({ suites: [] }).state, "conditional");
  const cancelled = { status: "cancelled", users: 1, seconds: 1, result: { perEndpoint: [] } };
  assert.equal(releaseVerdict({ enabled: ["performance"], suites: [passing], performance: cancelled }).gates[1].status, "check");
});

test("a pass older than 24 hours is not proof of this release, so the gate is not proven", () => {
  const old = { id: "a", lastRun: { status: "passed", startedAt: daysAgo(3) } };
  const fresh = { id: "b", lastRun: { status: "passed", startedAt: daysAgo(0.1) } };
  const stale = releaseVerdict({ suites: [old, fresh], now: NOW });
  assert.equal(stale.state, "conditional");
  assert.equal(stale.gates[0].status, "check");
  assert.match(stale.gates[0].detail, /1 of 2 passed more than 24 hours ago/);
  assert.equal(releaseVerdict({ suites: [fresh], now: NOW }).state, "ready");
});
