// Integration: every pack under products/ runs through the same engine. For each pack and each core feature, the feature's
// endpoint is reachable exactly when the pack turns the feature on. This is the check that the engine has no product in it.
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

import { createApiServer } from "../../src/server/server.js";
import { loadPackProfile } from "../../src/products/load-pack.js";
import { openRunsDb } from "../../src/store/runs.js";

const PRODUCTS = resolve("products");
const FEATURE_CALLS = {
  "api-catalog": { method: "GET", path: "/api/catalog" },
  performance: { method: "GET", path: "/api/performance/runs" },
  "pr-analysis": { method: "GET", path: "/api/pr/reviews" },
  ask: { method: "POST", path: "/api/ask", body: { question: "how long does it take" } },
  "ticket-qa": { method: "GET", path: "/api/tickets" },
};

const packIds = readdirSync(PRODUCTS).filter((name) => statSync(join(PRODUCTS, name)).isDirectory());

async function withServer(packId, fn) {
  const pack = loadPackProfile(packId);
  const db = openRunsDb(join(mkdtempSync(join(tmpdir(), "tn-int-")), "runs.db"));
  const server = createApiServer({ db, pack, loadSuiteList: async () => pack.suites });
  await new Promise((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn({ base, pack });
  } finally {
    await new Promise((done) => server.close(done));
    db.close();
  }
}

async function call(base, { method, path, body }) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}

test("every pack in products/ loads and reports itself through the API", async () => {
  assert.ok(packIds.length >= 4, `expected the bundled packs, found ${packIds.join(", ")}`);
  for (const packId of packIds) {
    await withServer(packId, async ({ base, pack }) => {
      const info = await call(base, { method: "GET", path: "/api/pack" });
      assert.equal(info.status, 200, packId);
      assert.equal(info.body.id, pack.id, packId);
      assert.deepEqual(info.body.features, pack.features, packId);
      const suites = await call(base, { method: "GET", path: "/api/suites" });
      assert.equal(suites.body.suites.length, pack.suites.length, `${packId}: suite count`);
    });
  }
});

test("a core feature answers only when its pack enables it, for every pack", async () => {
  for (const packId of packIds) {
    await withServer(packId, async ({ base, pack }) => {
      for (const [feature, endpoint] of Object.entries(FEATURE_CALLS)) {
        const { status, body } = await call(base, endpoint);
        const disabled = body?.error?.code === "FEATURE_DISABLED";
        if (pack.features.includes(feature)) {
          assert.ok(!disabled, `${packId}: ${feature} is on but answered FEATURE_DISABLED`);
        } else {
          assert.equal(status, 404, `${packId}: ${feature} is off and must answer 404`);
          assert.ok(disabled, `${packId}: ${feature} is off and must say FEATURE_DISABLED`);
        }
      }
    });
  }
});

test("the handbook pack answers from its own policies, with no other feature in the way", async () => {
  await withServer("handbook", async ({ base }) => {
    const answer = await call(base, { method: "POST", path: "/api/ask", body: { question: "how many days of annual leave" } });
    assert.equal(answer.status, 200);
    assert.equal(answer.body.mode, "retrieval");
    assert.ok(answer.body.results.length > 0);
    assert.ok(answer.body.results.some((result) => result.file === "leave.md"), "the leave policy is among the sources");
    assert.ok(answer.body.results.every((result) => result.snippet && result.heading));
  });
});

test("the showcase pack: catalog, tickets and sign-off work through the API", async () => {
  await withServer("showcase", async ({ base }) => {
    const catalog = await call(base, { method: "GET", path: "/api/catalog" });
    assert.equal(catalog.status, 200);
    assert.ok(catalog.body.operations.length >= 5, "the catalog lists the pack's operations");

    const tickets = await call(base, { method: "GET", path: "/api/tickets" });
    assert.ok(tickets.body.tickets.length >= 6);
    const key = "SHOP-206"; // one criterion
    const before = await call(base, { method: "GET", path: `/api/tickets/${key}` });
    assert.equal(before.body.signoff.state, "incomplete");
    const updated = await call(base, { method: "POST", path: `/api/tickets/${key}/cases/0`, body: { status: "pass", note: "checked" } });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.signoff.state, "ready");
    const invalid = await call(base, { method: "POST", path: `/api/tickets/${key}/cases/0`, body: { status: "maybe" } });
    assert.equal(invalid.body.error.code, "CASE_INVALID");
  });
});

test("every pack has a release verdict that lists only the gates its features turn on", async () => {
  for (const packId of packIds) {
    await withServer(packId, async ({ base, pack }) => {
      const release = await call(base, { method: "GET", path: "/api/release" });
      assert.equal(release.status, 200, packId);
      assert.ok(["ready", "conditional", "not-ready"].includes(release.body.state), packId);
      assert.equal(release.body.pack, pack.id);
      const expected = ["suites"];
      if (pack.features.includes("ticket-qa")) expected.push("tickets");
      if (pack.features.includes("performance")) expected.push("performance");
      if (pack.features.includes("pr-analysis")) expected.push("changes");
      assert.deepEqual(release.body.gates.map((gate) => gate.id), expected, packId);
    });
  }
});
