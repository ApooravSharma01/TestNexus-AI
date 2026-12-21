import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { createApiServer } from "../../src/server/server.js";
import { openRunsDb } from "../../src/store/runs.js";

const SPEC = {
  openapi: "3.0.3",
  info: { title: "Shop", version: "1" },
  paths: {
    "/items": { get: { summary: "List items", tags: ["catalog"] } },
    "/health": { get: { summary: "Health check" } },
  },
};

function specFile() {
  const file = join(mkdtempSync(join(tmpdir(), "tn-spec-")), "openapi.json");
  writeFileSync(file, JSON.stringify(SPEC));
  return file;
}

function targetServer(delayMs = 0) {
  return new Promise((resolve) => {
    const server = createServer((_request, response) => {
      setTimeout(() => {
        response.writeHead(200);
        response.end("ok");
      }, delayMs);
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

async function start({ features = [], sourceFiles = {}, performance, targetBaseUrl = "", runSuite } = {}) {
  const db = openRunsDb(join(mkdtempSync(join(tmpdir(), "tn-feat-")), "runs.db"));
  const pack = {
    id: "feat",
    displayName: "Feature test",
    targetLabel: "test",
    features,
    sources: { performance },
    sourceFiles,
    suites: [{ id: "smoke", label: "Smoke", npmScript: "test" }],
  };
  const server = createApiServer({
    db,
    pack,
    targetBaseUrl,
    loadSuiteList: async () => pack.suites,
    runSuite: runSuite || (() => ({ promise: new Promise(() => {}), cancel() {} })),
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, close: () => new Promise((done) => server.close(done)) };
}

async function json(response) {
  return { status: response.status, body: await response.json() };
}

async function waitForPerf(base, runId) {
  let run;
  for (let i = 0; i < 200; i += 1) {
    run = (await json(await fetch(`${base}/api/performance/runs/${runId}`))).body;
    if (run.status !== "running") return run;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return run;
}

test("features a pack does not enable answer 404 FEATURE_DISABLED", async () => {
  const api = await start();
  try {
    const catalog = await json(await fetch(`${api.base}/api/catalog`));
    assert.equal(catalog.status, 404);
    assert.equal(catalog.body.error.code, "FEATURE_DISABLED");
    const perf = await json(await fetch(`${api.base}/api/performance/runs`, { method: "POST", body: "{}" }));
    assert.equal(perf.body.error.code, "FEATURE_DISABLED");
  } finally {
    await api.close();
  }
});

test("the pack lists its enabled features", async () => {
  const api = await start({ features: ["api-catalog"], sourceFiles: { openapi: specFile() } });
  try {
    assert.deepEqual((await json(await fetch(`${api.base}/api/pack`))).body.features, ["api-catalog"]);
  } finally {
    await api.close();
  }
});

test("the catalog lists the operations of the pack's OpenAPI file and can filter them", async () => {
  const api = await start({ features: ["api-catalog"], sourceFiles: { openapi: specFile() } });
  try {
    const all = (await json(await fetch(`${api.base}/api/catalog`))).body;
    assert.equal(all.operationCount, 2);
    assert.equal(all.title, "Shop");
    const filtered = (await json(await fetch(`${api.base}/api/catalog?q=health`))).body;
    assert.deepEqual(filtered.operations.map((op) => op.path), ["/health"]);
  } finally {
    await api.close();
  }
});

test("a load test runs against the target and is recorded with per-endpoint numbers", async () => {
  const target = await targetServer();
  const api = await start({
    features: ["performance"],
    performance: { endpoints: [{ name: "Health", method: "GET", path: "/health" }] },
    targetBaseUrl: `http://127.0.0.1:${target.address().port}`,
  });
  try {
    const started = await json(await fetch(`${api.base}/api/performance/runs`, { method: "POST", body: JSON.stringify({ users: 1, seconds: 1 }) }));
    assert.equal(started.status, 202);
    const run = await waitForPerf(api.base, started.body.runId);
    assert.equal(run.status, "passed");
    assert.equal(run.result.perEndpoint[0].name, "Health");
    assert.ok(run.result.overall.requests > 0);
    const history = (await json(await fetch(`${api.base}/api/performance/runs`))).body;
    assert.equal(history.runs[0].id, started.body.runId);
  } finally {
    await api.close();
    await new Promise((resolve) => target.close(resolve));
  }
});

test("a load test without a target URL is refused", async () => {
  const api = await start({ features: ["performance"], performance: { endpoints: [{ method: "GET", path: "/" }] } });
  try {
    const started = await json(await fetch(`${api.base}/api/performance/runs`, { method: "POST", body: "{}" }));
    assert.equal(started.status, 400);
    assert.equal(started.body.error.code, "TARGET_NOT_SET");
  } finally {
    await api.close();
  }
});

test("load-test parameters outside the limits are refused", async () => {
  const api = await start({ features: ["performance"], performance: { endpoints: [{ method: "GET", path: "/" }] }, targetBaseUrl: "http://127.0.0.1:9" });
  try {
    const started = await json(await fetch(`${api.base}/api/performance/runs`, { method: "POST", body: JSON.stringify({ users: 500, seconds: 5 }) }));
    assert.equal(started.body.error.code, "PERF_INVALID_PARAMS");
  } finally {
    await api.close();
  }
});

test("a load test and a suite share the lock, and a running load test can be cancelled", async () => {
  const target = await targetServer(300);
  const api = await start({
    features: ["performance"],
    performance: { endpoints: [{ method: "GET", path: "/slow" }] },
    targetBaseUrl: `http://127.0.0.1:${target.address().port}`,
  });
  try {
    const started = await json(await fetch(`${api.base}/api/performance/runs`, { method: "POST", body: JSON.stringify({ users: 1, seconds: 10 }) }));
    const suite = await json(await fetch(`${api.base}/api/suites/smoke/run`, { method: "POST" }));
    assert.equal(suite.status, 409);
    assert.equal(suite.body.error.code, "RUN_IN_PROGRESS");

    const cancel = await json(await fetch(`${api.base}/api/performance/runs/${started.body.runId}/cancel`, { method: "POST" }));
    assert.equal(cancel.status, 202);
    const run = await waitForPerf(api.base, started.body.runId);
    assert.equal(run.status, "cancelled");
  } finally {
    await api.close();
    await new Promise((resolve) => target.close(resolve));
  }
});
