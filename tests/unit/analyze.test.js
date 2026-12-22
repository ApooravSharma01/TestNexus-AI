import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { analyzePullRequest, parseArgs, summaryMarkdown } from "../../src/commands/analyze.js";
import { main as grepMain } from "../../src/commands/playwright-grep.js";

/** A temporary products folder holding one pack with a coverage map that carries Playwright grep expressions. */
function packsFolder() {
  const dir = mkdtempSync(join(tmpdir(), "tn-analyze-"));
  const pack = join(dir, "shop");
  mkdirSync(pack);
  writeFileSync(join(pack, "profile.json"), JSON.stringify({
    id: "shop",
    displayName: "Shop",
    targetLabel: "test",
    features: ["pr-analysis"],
    sources: { git: { provider: "local-git", path: "SHOP_REPO_PATH", baseBranch: "main" }, coverage: { file: "coverage.json", fallbackGrep: "@regression" } },
  }));
  writeFileSync(join(pack, "coverage.json"), JSON.stringify([{ paths: ["api/**"], suites: ["api"], grep: "@api" }]));
  return dir;
}

test("unknown or misplaced flags are refused, so a typo cannot change the selection", () => {
  assert.deepEqual(parseArgs(["--project", "shop", "--pr", "4"]), { project: "shop", pr: "4" });
  assert.throws(() => parseArgs(["--prs", "4"]), /Unknown or misplaced argument/);
  assert.throws(() => parseArgs(["--project"]), /needs a value/);
  assert.throws(() => parseArgs(["project", "shop"]), /Unknown or misplaced argument/);
});

test("an offline analysis selects the mapped grep and falls back for unmapped files", async () => {
  const productsDir = packsFolder();
  const mapped = await analyzePullRequest({ project: "shop", productsDir, files: [{ path: "api/orders.js" }] });
  assert.equal(mapped.verdict, "run");
  assert.equal(mapped.grep, "@api");
  assert.equal(mapped.fallback, false);

  const mixed = await analyzePullRequest({ project: "shop", productsDir, files: [{ path: "api/orders.js" }, { path: "README.md" }] });
  assert.equal(mixed.grep, "@api|@regression");
  assert.equal(mixed.fallback, true);
  assert.deepEqual(mixed.unmapped, ["README.md"]);

  const none = await analyzePullRequest({ project: "shop", productsDir, files: [] });
  assert.equal(none.verdict, "skip");
  assert.equal(none.changedFiles, 0);
});

test("the Markdown summary says when the fallback was chosen", async () => {
  const report = await analyzePullRequest({ project: "shop", productsDir: packsFolder(), files: [{ path: "README.md" }] });
  assert.match(summaryMarkdown(report), /no coverage rule \(1\)\. The fallback run was selected/);
});

test("playwright-grep writes the grep for a selection and an empty file when nothing is selected", () => {
  const dir = mkdtempSync(join(tmpdir(), "tn-grep-"));
  const report = join(dir, "report.json");
  const out = join(dir, "grep.txt");
  writeFileSync(report, JSON.stringify({ selectedTests: [{ grep: "@smoke" }], grep: "@smoke" }));
  assert.equal(grepMain([report, out]), 0);
  assert.equal(readFileSync(out, "utf8"), "@smoke");
  writeFileSync(report, JSON.stringify({ selectedTests: [], grep: "" }));
  assert.equal(grepMain([report, out]), 0);
  assert.equal(readFileSync(out, "utf8"), "");
  assert.equal(grepMain([]), 2);
});
