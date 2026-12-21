import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { createApiServer } from "../../src/server/server.js";
import { openRunsDb } from "../../src/store/runs.js";

const PACK = { id: "demo", displayName: "Demo", targetLabel: "demo environment", suites: [] };
const SUITES = [{ id: "smoke", label: "Smoke", npmScript: "test:smoke", live: false, description: "d" }];

const passing = () => ({
  promise: Promise.resolve({ status: "passed", exitCode: 0, durationMs: 5, output: "done" }),
  cancel() {},
});
const hanging = () => {
  let cancelled = false;
  return {
    promise: new Promise((resolve) => {
      const timer = setInterval(() => {
        if (cancelled) {
          clearInterval(timer);
          resolve({ status: "cancelled", exitCode: null, durationMs: 1, output: "" });
        }
      }, 10);
      timer.unref();
    }),
    cancel() {
      cancelled = true;
    },
  };
};

function start({ suites = SUITES, runSuite = passing } = {}) {
  const db = openRunsDb(join(mkdtempSync(join(tmpdir(), "tn-api-")), "runs.db"));
  const server = createApiServer({ db, pack: { ...PACK, suites }, loadSuiteList: async () => suites, runSuite });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const base = `http://127.0.0.1:${server.address().port}`;
      resolve({ base, close: () => new Promise((done) => server.close(done)) });
    });
  });
}

async function json(response) {
  return { status: response.status, body: await response.json() };
}

async function waitForRun(base, runId, wanted = (run) => run.status !== "running") {
  let run;
  for (let i = 0; i < 100; i += 1) {
    run = (await json(await fetch(`${base}/api/runs/${runId}`))).body;
    if (wanted(run)) return run;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return run;
}

test("the server refuses to start without a database or pack", () => {
  assert.throws(() => createApiServer({ pack: PACK }), /needs db and pack/);
});

test("health and pack answer with the pack's display fields and features only", async () => {
  const api = await start();
  try {
    assert.deepEqual((await json(await fetch(`${api.base}/api/health`))).body, { ok: true });
    const pack = (await json(await fetch(`${api.base}/api/pack`))).body;
    assert.deepEqual(Object.keys(pack).sort(), ["displayName", "features", "id", "targetLabel"]);
    assert.deepEqual(pack.features, []);
  } finally {
    await api.close();
  }
});

test("env reports only whether target settings are set, never their values", async () => {
  const api = await start();
  try {
    const env = (await json(await fetch(`${api.base}/api/env`))).body;
    assert.equal(env.packId, "demo");
    assert.ok(Object.values(env.targetVariables).every((value) => typeof value === "boolean"));
  } finally {
    await api.close();
  }
});

test("suites carry their safe fields, running state and last run", async () => {
  const api = await start();
  try {
    const before = (await json(await fetch(`${api.base}/api/suites`))).body;
    assert.equal(before.suites[0].running, false);
    assert.equal(before.suites[0].lastRun, null);

    const started = await json(await fetch(`${api.base}/api/suites/smoke/run`, { method: "POST" }));
    await waitForRun(api.base, started.body.runId);
    const after = (await json(await fetch(`${api.base}/api/suites`))).body;
    assert.equal(after.suites[0].lastRun.status, "passed");
    assert.equal(after.activeRunId, null);
  } finally {
    await api.close();
  }
});

test("a suite run is accepted, recorded and finished", async () => {
  const api = await start();
  try {
    const started = await json(await fetch(`${api.base}/api/suites/smoke/run`, { method: "POST" }));
    assert.equal(started.status, 202);
    const run = await waitForRun(api.base, started.body.runId);
    assert.equal(run.status, "passed");
    assert.equal(run.output, "done");
  } finally {
    await api.close();
  }
});

test("only one suite runs at a time", async () => {
  const api = await start({ runSuite: hanging });
  try {
    assert.equal((await fetch(`${api.base}/api/suites/smoke/run`, { method: "POST" })).status, 202);
    const second = await json(await fetch(`${api.base}/api/suites/smoke/run`, { method: "POST" }));
    assert.equal(second.status, 409);
    assert.equal(second.body.error.code, "RUN_IN_PROGRESS");
  } finally {
    await api.close();
  }
});

test("a running suite can be cancelled and is recorded as cancelled", async () => {
  const api = await start({ runSuite: hanging });
  try {
    const started = await json(await fetch(`${api.base}/api/suites/smoke/run`, { method: "POST" }));
    const cancel = await json(await fetch(`${api.base}/api/runs/${started.body.runId}/cancel`, { method: "POST" }));
    assert.equal(cancel.status, 202);
    const run = await waitForRun(api.base, started.body.runId);
    assert.equal(run.status, "cancelled");
  } finally {
    await api.close();
  }
});

test("cancel is refused for a run that is not in progress", async () => {
  const api = await start();
  try {
    const started = await json(await fetch(`${api.base}/api/suites/smoke/run`, { method: "POST" }));
    await waitForRun(api.base, started.body.runId);
    const late = await json(await fetch(`${api.base}/api/runs/${started.body.runId}/cancel`, { method: "POST" }));
    assert.equal(late.status, 409);
    assert.equal(late.body.error.code, "RUN_NOT_ACTIVE");
  } finally {
    await api.close();
  }
});

test("an unknown suite, run or route is a clean 404", async () => {
  const api = await start();
  try {
    assert.equal((await json(await fetch(`${api.base}/api/suites/nope/run`, { method: "POST" }))).body.error.code, "SUITE_NOT_FOUND");
    assert.equal((await json(await fetch(`${api.base}/api/runs/nope`))).status, 404);
    assert.equal((await json(await fetch(`${api.base}/api/runs/nope/cancel`, { method: "POST" }))).status, 404);
    assert.equal((await json(await fetch(`${api.base}/api/unknown`))).status, 404);
  } finally {
    await api.close();
  }
});
