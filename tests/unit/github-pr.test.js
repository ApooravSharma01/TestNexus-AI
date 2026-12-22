import assert from "node:assert/strict";
import test from "node:test";

import { checkPullRequest, listPullRequestFiles } from "../../src/sources/github-pr.js";

function fakeGitHub(pages, { status = 200 } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), headers: init.headers });
    const page = Number(new URL(url).searchParams.get("page"));
    if (status !== 200) return { ok: false, status, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => pages[page - 1] || [] };
  };
  return { calls, fetchImpl };
}

test("the repository and the number are checked before anything is sent", () => {
  assert.deepEqual(checkPullRequest("owner/repo", "12"), { repo: "owner/repo", number: 12 });
  assert.throws(() => checkPullRequest("owner/repo; rm", 1), /owner\/name/);
  assert.throws(() => checkPullRequest("owner/repo", "0"), /positive whole number/);
  assert.throws(() => checkPullRequest("owner/repo", "1.5"), /positive whole number/);
});

test("the changed files are read from the GitHub API, page by page, with the token only in the header", async () => {
  const first = Array.from({ length: 100 }, (_, i) => ({ filename: `src/f${i}.js`, additions: 1, deletions: 0, status: "added" }));
  const second = [{ filename: "apps/api-server/order.go", additions: 4, deletions: 2 }];
  const github = fakeGitHub([first, second]);
  const files = await listPullRequestFiles({ repo: "owner/repo", number: 3, token: "secret-token", fetchImpl: github.fetchImpl });
  assert.equal(files.length, 101);
  assert.deepEqual(files.at(-1), { path: "apps/api-server/order.go", added: 4, removed: 2, status: "modified" });
  assert.equal(github.calls.length, 2);
  assert.ok(github.calls[0].url.startsWith("https://api.github.com/repos/owner/repo/pulls/3/files"));
  assert.equal(github.calls[0].headers.Authorization, "Bearer secret-token");
  assert.ok(!github.calls[0].url.includes("secret-token"), "the token never appears in the URL");
});

test("a missing pull request, or a refused request, is a clear error", async () => {
  await assert.rejects(listPullRequestFiles({ repo: "owner/repo", number: 9, fetchImpl: fakeGitHub([], { status: 404 }).fetchImpl }), /was not found/);
  await assert.rejects(listPullRequestFiles({ repo: "owner/repo", number: 9, fetchImpl: fakeGitHub([], { status: 403 }).fetchImpl }), /HTTP 403/);
});
