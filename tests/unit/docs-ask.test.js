import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { buildIndex, listDocs, search, sectionsOf, snippetFor, tokenize } from "../../src/sources/docs-index.js";
import { askDocs } from "../../src/features/ask.js";

function docsFolder() {
  const dir = mkdtempSync(join(tmpdir(), "tn-docs-"));
  mkdirSync(join(dir, "guides"));
  writeFileSync(join(dir, "refunds.md"), "# Refunds\nA refund returns money to the customer within five days.\n\n## Partial refunds\nPartial refunds apply to single items.\n");
  writeFileSync(join(dir, "guides", "shipping.md"), "# Shipping\nParcels ship from the main warehouse.\n");
  writeFileSync(join(dir, "notes.bin"), "not a document");
  return dir;
}

test("tokens are lowercase words of two letters or more, without stop words", () => {
  assert.deepEqual(tokenize("How do REFUNDS work?"), ["refunds", "work"]);
});

test("documents are split at their headings; a plain document is one section", () => {
  const sections = sectionsOf("# Top\nalpha\n## Sub\nbeta\n", "a.md");
  assert.deepEqual(sections.map((s) => s.heading), ["Top", "Sub"]);
  assert.equal(sectionsOf("just text", "plain.txt")[0].heading, "plain.txt");
});

test("only markdown and text files are listed, recursively", () => {
  const names = listDocs(docsFolder()).map((file) => file.split("/").pop());
  assert.deepEqual(names.sort(), ["refunds.md", "shipping.md"]);
});

test("search ranks the section that answers the question first, with a snippet", () => {
  const index = buildIndex(docsFolder());
  const results = search(index, "how long does a refund take");
  assert.equal(results[0].heading, "Refunds");
  assert.equal(results[0].file, "refunds.md");
  assert.match(results[0].snippet, /refund/);
  assert.deepEqual(search(index, "the and of"), []);
});

test("a snippet centres on the first matching word and marks cut text", () => {
  const text = "x ".repeat(200) + "target word here";
  const snippet = snippetFor(text, ["target"], 40);
  assert.ok(snippet.startsWith("…"));
  assert.ok(snippet.includes("target"));
});

test("a snippet drops markdown marks so answers read as plain text", () => {
  const snippet = snippetFor("## Statuses\n- **delivered**: received by the `customer`.", ["delivered"], 200);
  assert.ok(!/[*`#]/.test(snippet), `markdown left in: ${snippet}`);
  assert.ok(snippet.includes("delivered: received by the customer"));
});

test("Ask refuses very short or very long questions and answers from the folder", () => {
  const dir = docsFolder();
  assert.match(askDocs(dir, "hi").error, /between 3 and 500/);
  const answer = askDocs(dir, "partial refunds items");
  assert.equal(answer.results[0].heading, "Partial refunds");
  assert.equal(answer.searchedSections, 3);
});
