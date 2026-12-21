import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { createApiServer } from "../../src/server/server.js";
import { openRunsDb } from "../../src/store/runs.js";

const git = (dir, ...args) => execFileSync("git", ["-C", dir, ...args], { stdio: ["ignore", "pipe", "pipe"] });

function fixture({ features = ["pr-analysis", "ask", "ticket-qa"] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "tn-fx-"));
  const repo = join(dir, "repo");
  mkdirSync(repo);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.email", "t@example.invalid");
  git(repo, "config", "user.name", "T");
  mkdirSync(join(repo, "src"));
  writeFileSync(join(repo, "src", "a.js"), "a\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "base");
  git(repo, "checkout", "-q", "-b", "feature");
  writeFileSync(join(repo, "src", "a.js"), "a\nb\n");
  git(repo, "commit", "-qam", "change");

  const docs = join(dir, "docs");
  mkdirSync(docs);
  writeFileSync(join(docs, "refunds.md"), "# Refunds\nA refund returns money within five days.\n\n## Partial refunds\nPartial refunds apply to single items.\n");
  const tickets = join(dir, "tickets.json");
  writeFileSync(tickets, JSON.stringify([{ key: "SHOP-1", title: "Refunds", criteria: ["one", "two"] }]));
  const coverage = join(dir, "coverage.json");
  writeFileSync(coverage, JSON.stringify([{ paths: ["src/**"], suites: ["health", "ghost"] }]));

  return {
    repo,
    env: { TEST_FX_REPO: repo },
    pack: {
      id: "fx",
      displayName: "Fixture",
      targetLabel: "test",
      features,
      sources: {
        git: { provider: "local-git", path: "TEST_FX_REPO", baseBranch: "main" },
        docs: { provider: "markdown", dir: "docs" },
        tracker: { provider: "file", file: "tickets.json" },
        coverage: { file: "coverage.json" },
      },
      sourceFiles: { docs, tracker: tickets, coverage },
      suites: [],
    },
  };
}

async function start(setup) {
  const db = openRunsDb(join(mkdtempSync(join(tmpdir(), "tn-fxdb-")), "runs.db"));
  for (const [key, value] of Object.entries(setup.env)) process.env[key] = value;
  const server = createApiServer({ db, pack: setup.pack, loadSuiteList: async () => [{ id: "health", label: "Health", npmScript: "x" }] });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((done) => server.close(done)) };
}

async function call(api, path, { method = "GET", body } = {}) {
  const res = await fetch(api.base + path, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json() };
}

test("a pull request is analysed from the pack's git repository and stored as a review", async () => {
  const setup = fixture();
  const api = await start(setup);
  try {
    const created = await call(api, "/api/pr/reviews", { method: "POST", body: { base: "main", head: "feature" } });
    assert.equal(created.status, 201);
    assert.equal(created.body.verdict, "covered");
    assert.deepEqual(created.body.files.map((f) => f.path), ["src/a.js"]);
    assert.deepEqual(created.body.unknownSuites, ["ghost"], "a suite the pack does not define is reported, not run");
    const list = await call(api, "/api/pr/reviews");
    assert.equal(list.body.reviews.length, 1);
    const one = await call(api, `/api/pr/reviews/${created.body.id}`);
    assert.equal(one.body.head, "feature");
  } finally {
    await api.close();
  }
});

test("a bad branch name is refused before git runs", async () => {
  const api = await start(fixture());
  try {
    const res = await call(api, "/api/pr/reviews", { method: "POST", body: { base: "main", head: "-x" } });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "REF_INVALID");
  } finally {
    await api.close();
  }
});

test("Ask answers from the pack's documents and records feedback", async () => {
  const api = await start(fixture());
  try {
    const answer = await call(api, "/api/ask", { method: "POST", body: { question: "can a partial refund cover one item" } });
    assert.equal(answer.status, 200);
    assert.equal(answer.body.results[0].heading, "Partial refunds");
    const bad = await call(api, "/api/ask", { method: "POST", body: { question: "x" } });
    assert.equal(bad.status, 400);
    const feedback = await call(api, "/api/ask/feedback", { method: "POST", body: { question: "partial refund", helpful: true } });
    assert.equal(feedback.status, 201);
    const summary = await call(api, "/api/ask/feedback");
    assert.deepEqual(summary.body, { total: 1, helpful: 1 });
  } finally {
    await api.close();
  }
});

test("Ticket to QA lists tickets, records case results and signs off from them", async () => {
  const api = await start(fixture());
  try {
    const list = await call(api, "/api/tickets");
    assert.equal(list.body.tickets[0].signoff.state, "incomplete");
    await call(api, "/api/tickets/SHOP-1/cases/0", { method: "POST", body: { status: "pass", note: "ok" } });
    const partial = await call(api, "/api/tickets/SHOP-1");
    assert.equal(partial.body.signoff.state, "incomplete");
    await call(api, "/api/tickets/SHOP-1/cases/1", { method: "POST", body: { status: "pass" } });
    const ready = await call(api, "/api/tickets/SHOP-1");
    assert.equal(ready.body.signoff.state, "ready");
    const failed = await call(api, "/api/tickets/SHOP-1/cases/1", { method: "POST", body: { status: "fail", note: "broken" } });
    assert.equal(failed.body.signoff.state, "blocked");
    const outside = await call(api, "/api/tickets/SHOP-1/cases/9", { method: "POST", body: { status: "pass" } });
    assert.equal(outside.status, 404);
    const unknown = await call(api, "/api/tickets/NOPE-1");
    assert.equal(unknown.body.error.code, "TICKET_NOT_FOUND");
  } finally {
    await api.close();
  }
});

test("a feature a pack does not enable is refused", async () => {
  const api = await start(fixture({ features: [] }));
  try {
    assert.equal((await call(api, "/api/ask", { method: "POST", body: { question: "anything here" } })).body.error.code, "FEATURE_DISABLED");
    assert.equal((await call(api, "/api/tickets")).body.error.code, "FEATURE_DISABLED");
    assert.equal((await call(api, "/api/pr/reviews")).body.error.code, "FEATURE_DISABLED");
  } finally {
    await api.close();
  }
});
