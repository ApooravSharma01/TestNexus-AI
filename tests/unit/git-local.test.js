import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { changedFiles, checkRef, newPathOf, parseNumstat } from "../../src/sources/git-local.js";

const git = (dir, ...args) => execFileSync("git", ["-C", dir, ...args], { stdio: ["ignore", "pipe", "pipe"] }).toString();

function repoWithBranch() {
  const dir = mkdtempSync(join(tmpdir(), "tn-git-"));
  git(dir, "init", "-q", "-b", "main");
  git(dir, "config", "user.email", "test@example.invalid");
  git(dir, "config", "user.name", "Test");
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "src", "a.js"), "one\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "base");
  git(dir, "checkout", "-q", "-b", "feature");
  writeFileSync(join(dir, "src", "a.js"), "one\ntwo\nthree\n");
  mkdirSync(join(dir, "docs"));
  writeFileSync(join(dir, "docs", "note.md"), "hello\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "feature");
  return dir;
}

test("ref names are checked before they reach git", () => {
  assert.equal(checkRef("feature/login-2"), "feature/login-2");
  assert.throws(() => checkRef("-rf"), /not a valid/);
  assert.throws(() => checkRef("main..evil"), /not a valid/);
  assert.throws(() => checkRef("a; rm -rf /"), /not a valid/);
});

test("numstat is parsed, binary files count as zero, and renames give the new path", () => {
  assert.deepEqual(parseNumstat("3\t1\tsrc/a.js\n-\t-\tlogo.png\n"), [
    { path: "src/a.js", added: 3, removed: 1 },
    { path: "logo.png", added: 0, removed: 0 },
  ]);
  assert.equal(newPathOf("old.js => new.js"), "new.js");
  assert.equal(newPathOf("src/{old => new}/x.js"), "src/new/x.js");
});

test("changed files between two branches of a real repository", async () => {
  const dir = repoWithBranch();
  const files = await changedFiles({ repo: dir, base: "main", head: "feature" });
  const byPath = Object.fromEntries(files.map((f) => [f.path, f]));
  assert.deepEqual(byPath["src/a.js"], { path: "src/a.js", added: 2, removed: 0 });
  assert.deepEqual(byPath["docs/note.md"], { path: "docs/note.md", added: 1, removed: 0 });
});

test("a missing repository or unknown branch is a clear error", async () => {
  await assert.rejects(changedFiles({ repo: "", base: "main", head: "x" }), /repository folder is not set/);
  await assert.rejects(changedFiles({ repo: "/no/such/folder", base: "main", head: "x" }), /does not exist/);
  const dir = repoWithBranch();
  await assert.rejects(changedFiles({ repo: dir, base: "main", head: "no-such-branch" }), /could not compare/);
});
