import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";

import { checkLoadParams, percentile, runLoad, summarize } from "../../src/perf/load.js";

test("percentiles use the nearest rank of a sorted list", () => {
  const values = [10, 20, 30, 40, 50];
  assert.equal(percentile(values, 50), 30);
  assert.equal(percentile(values, 95), 50);
  assert.equal(percentile(values, 0), 10);
  assert.equal(percentile([], 50), null);
});

test("a summary counts errors and reports latency", () => {
  const summary = summarize([
    { ms: 10, ok: true },
    { ms: 30, ok: true },
    { ms: 50, ok: false },
  ]);
  assert.equal(summary.requests, 3);
  assert.equal(summary.errors, 1);
  assert.equal(summary.errorRate, 0.3333);
  assert.equal(summary.p50Ms, 30);
  assert.equal(summary.maxMs, 50);
  assert.equal(summarize([]).requests, 0);
});

test("load parameters are checked against the engine limits before any request", () => {
  assert.throws(() => checkLoadParams({ users: 0, seconds: 5 }), /users must be/);
  assert.throws(() => checkLoadParams({ users: 21, seconds: 5 }), /users must be/);
  assert.throws(() => checkLoadParams({ users: 2, seconds: 61 }), /seconds must be/);
  assert.throws(() => checkLoadParams({ users: 2.5, seconds: 5 }), /users must be/);
  assert.doesNotThrow(() => checkLoadParams({ users: 20, seconds: 60 }));
});

test("a load run reaches each endpoint and counts server errors as errors", async () => {
  const server = createServer((request, response) => {
    response.writeHead(request.url === "/broken" ? 500 : 200);
    response.end("ok");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const result = await runLoad({
      baseUrl,
      endpoints: [
        { name: "Good", method: "GET", path: "/ok" },
        { name: "Bad", method: "GET", path: "/broken" },
      ],
      users: 2,
      seconds: 1,
    });
    const good = result.perEndpoint.find((endpoint) => endpoint.name === "Good");
    const bad = result.perEndpoint.find((endpoint) => endpoint.name === "Bad");
    assert.ok(good.requests > 0);
    assert.ok(bad.requests > 0);
    assert.equal(good.errors, 0);
    assert.equal(bad.errorRate, 1);
    assert.equal(result.overall.requests, good.requests + bad.requests);
    assert.equal(result.stopped, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("a load run stops when asked", async () => {
  const server = createServer((_request, response) => response.end("ok"));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const result = await runLoad({
      baseUrl: `http://127.0.0.1:${server.address().port}`,
      endpoints: [{ method: "GET", path: "/" }],
      users: 1,
      seconds: 30,
      shouldStop: () => true,
    });
    assert.equal(result.stopped, true);
    assert.equal(result.overall.requests, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("a load run without a target URL is refused", async () => {
  await assert.rejects(runLoad({ baseUrl: "", endpoints: [{ method: "GET", path: "/" }], users: 1, seconds: 1 }), /TARGET_BASE_URL is not set/);
});
