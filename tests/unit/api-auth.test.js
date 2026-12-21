import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { createApiServer } from "../../src/server/server.js";
import { openRunsDb } from "../../src/store/runs.js";

const PACK = { id: "auth", displayName: "Auth test", targetLabel: "test", features: [], sources: {}, sourceFiles: {}, suites: [] };

async function start(apiToken) {
  const db = openRunsDb(join(mkdtempSync(join(tmpdir(), "tn-auth-")), "runs.db"));
  const server = createApiServer({ db, pack: PACK, apiToken, loadSuiteList: async () => [] });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((done) => server.close(done)) };
}

test("with a token set, API routes need the right bearer token", async () => {
  const api = await start("s3cret-token");
  try {
    assert.equal((await fetch(`${api.base}/api/suites`)).status, 401);
    assert.equal((await fetch(`${api.base}/api/suites`, { headers: { Authorization: "Bearer wrong" } })).status, 401);
    assert.equal((await fetch(`${api.base}/api/suites`, { headers: { Authorization: "Bearer s3cret-token" } })).status, 200);
  } finally {
    await api.close();
  }
});

test("the health check stays open so monitors can reach it", async () => {
  const api = await start("s3cret-token");
  try {
    assert.equal((await fetch(`${api.base}/api/health`)).status, 200);
  } finally {
    await api.close();
  }
});

test("with no token set, the API answers without one (loopback use)", async () => {
  const api = await start("");
  try {
    assert.equal((await fetch(`${api.base}/api/suites`)).status, 200);
  } finally {
    await api.close();
  }
});

test("the API refuses to listen on a network address without a token", async () => {
  const { startApplication } = await import("../../src/app.js");
  const dir = mkdtempSync(join(tmpdir(), "tn-net-"));
  assert.throws(() => startApplication({ host: "0.0.0.0", port: 0, runsDb: join(dir, "r.db"), packId: "", token: "" }), /Set API_TOKEN/);
});
