import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { loadCatalog, parseOpenApi } from "../../src/catalog/openapi.js";

const DOC = {
  openapi: "3.0.3",
  info: { title: "Shop", version: "2" },
  paths: {
    "/items/{id}": {
      get: { operationId: "getItem", summary: "Get one", tags: ["catalog"], parameters: [{ name: "id", in: "path", required: true }] },
    },
    "/items": {
      post: { summary: "Create", requestBody: { content: {} }, deprecated: true },
      get: { summary: "List", tags: ["catalog"] },
    },
  },
};

test("operations are listed sorted by path and method, with their details", () => {
  const catalog = parseOpenApi(DOC);
  assert.equal(catalog.title, "Shop");
  assert.equal(catalog.operationCount, 3);
  assert.deepEqual(
    catalog.operations.map((op) => op.id),
    ["GET /items", "POST /items", "GET /items/{id}"]
  );
  const getItem = catalog.operations[2];
  assert.equal(getItem.operationId, "getItem");
  assert.deepEqual(getItem.parameters, [{ name: "id", in: "path", required: true }]);
  assert.equal(catalog.operations[1].hasBody, true);
  assert.equal(catalog.operations[1].deprecated, true);
});

test("only OpenAPI 3.x is accepted", () => {
  assert.throws(() => parseOpenApi({ swagger: "2.0", paths: {} }), /Only OpenAPI 3.x/);
  assert.throws(() => parseOpenApi({ openapi: "2.0", paths: {} }), /Only OpenAPI 3.x/);
});

test("a document without paths, or a path without a slash, is rejected", () => {
  assert.throws(() => parseOpenApi({ openapi: "3.0.0" }), /has no paths/);
  assert.throws(() => parseOpenApi({ openapi: "3.0.0", paths: { items: {} } }), /must start with "\/"/);
  assert.throws(() => parseOpenApi([]), /must contain a JSON object/);
});

test("a file that is not JSON gives a readable error", () => {
  const dir = mkdtempSync(join(tmpdir(), "tn-openapi-"));
  const file = join(dir, "openapi.json");
  writeFileSync(file, "{ nope");
  assert.throws(() => loadCatalog(file), /could not be read/);
});
