// The engine is product-independent: no pack's id or display name appears in engine code. The packs are data.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import test from "node:test";

import { listPacks } from "../../src/products/load-pack.js";

const ENGINE_DIRS = [resolve("src"), resolve("dashboard/src")];
// Demo data and the recorded snapshot are data, not engine code.
const SKIP = new Set(["demo", "node_modules"]);
// "example" is the template pack and also an ordinary English word, so it is not a product name to search for.
const GENERIC = new Set(["example", "Example product"]);

function engineFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) engineFiles(path, out);
    else if (/\.(js|jsx|mjs|css|html)$/.test(name)) out.push(path);
  }
  return out;
}

test("no pack's id or name appears in the engine code", () => {
  const packs = listPacks().filter((pack) => pack.valid);
  assert.ok(packs.length >= 2, "the bundled packs are found");
  const terms = packs.flatMap((pack) => [pack.id, pack.displayName]).filter((term) => term.length > 3 && !GENERIC.has(term));
  const files = ENGINE_DIRS.flatMap((dir) => engineFiles(dir));
  const hits = [];
  for (const file of files) {
    const text = readFileSync(file, "utf8").toLowerCase();
    for (const term of terms) {
      if (text.includes(term.toLowerCase())) hits.push(`${file} mentions "${term}"`);
    }
  }
  assert.deepEqual(hits, []);
});
