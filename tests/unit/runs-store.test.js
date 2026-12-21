import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { finishRun, getRun, listRuns, markInterruptedRuns, openRunsDb, startRun } from "../../src/store/runs.js";

function freshDb() {
  return openRunsDb(join(mkdtempSync(join(tmpdir(), "tn-runs-")), "runs.db"));
}

test("a run is stored when it starts and completed when it finishes", () => {
  const db = freshDb();
  const id = startRun(db, "smoke-login", new Date("2026-01-01T10:00:00Z"));
  assert.equal(getRun(db, id).status, "running");
  finishRun(db, id, { status: "passed", exitCode: 0, durationMs: 1200, output: "ok", now: new Date("2026-01-01T10:00:02Z") });
  const run = getRun(db, id);
  assert.equal(run.status, "passed");
  assert.equal(run.exitCode, 0);
  assert.equal(run.output, "ok");
  assert.equal(run.finishedAt, "2026-01-01T10:00:02.000Z");
});

test("runs list newest first and can be filtered by suite", () => {
  const db = freshDb();
  startRun(db, "a", new Date("2026-01-01T10:00:00Z"));
  startRun(db, "b", new Date("2026-01-02T10:00:00Z"));
  startRun(db, "a", new Date("2026-01-03T10:00:00Z"));
  assert.deepEqual(listRuns(db).map((run) => run.suiteId), ["a", "b", "a"]);
  assert.equal(listRuns(db, { suiteId: "a" }).length, 2);
});

test("only the last 20000 characters of output are kept", () => {
  const db = freshDb();
  const id = startRun(db, "a");
  finishRun(db, id, { status: "failed", exitCode: 1, durationMs: 1, output: "x".repeat(30000) });
  assert.equal(getRun(db, id).output.length, 20000);
});

test("an unknown run is null", () => {
  assert.equal(getRun(freshDb(), "missing"), null);
});

test("runs left running by a previous process are marked interrupted", () => {
  const db = freshDb();
  const left = startRun(db, "a", new Date("2026-01-01T10:00:00Z"));
  const done = startRun(db, "b", new Date("2026-01-01T11:00:00Z"));
  finishRun(db, done, { status: "passed", exitCode: 0, durationMs: 1 });
  assert.equal(markInterruptedRuns(db, new Date("2026-01-01T12:00:00Z")), 1);
  assert.equal(getRun(db, left).status, "interrupted");
  assert.equal(getRun(db, left).finishedAt, "2026-01-01T12:00:00.000Z");
  assert.equal(getRun(db, done).status, "passed");
});
