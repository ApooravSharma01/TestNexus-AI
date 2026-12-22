// Hosted git provider: the files a GitHub pull request changes, read through the GitHub REST API.
// Read-only. The token is read from the environment by the caller and is never logged or stored.
const API = "https://api.github.com";
const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const MAX_PAGES = 30; // 3,000 files: far more than a pull request should change

/** Throws unless the repository is "owner/name" and the number is a positive whole number. */
export function checkPullRequest(repo, number) {
  if (typeof repo !== "string" || !REPO.test(repo)) throw new Error(`Repository must look like owner/name, not "${repo}".`);
  const n = Number(number);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`Pull request number must be a positive whole number, not "${number}".`);
  return { repo, number: n };
}

/** The changed files of a pull request: [{ path, added, removed, status }]. Pages through the whole list. */
export async function listPullRequestFiles({ repo, number, token = "", fetchImpl = fetch }) {
  const pr = checkPullRequest(repo, number);
  const headers = { Accept: "application/vnd.github+json", "User-Agent": "testnexus-ai" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const files = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const url = `${API}/repos/${pr.repo}/pulls/${pr.number}/files?per_page=100&page=${page}`;
    const response = await fetchImpl(url, { headers, signal: AbortSignal.timeout(20000) });
    if (response.status === 404) throw new Error(`Pull request ${pr.repo}#${pr.number} was not found (or the token cannot read it).`);
    if (!response.ok) throw new Error(`GitHub answered HTTP ${response.status} for ${pr.repo}#${pr.number}.`);
    const batch = await response.json();
    for (const file of batch) {
      files.push({ path: file.filename, added: file.additions ?? 0, removed: file.deletions ?? 0, status: file.status ?? "modified" });
    }
    if (batch.length < 100) return files;
  }
  throw new Error(`${pr.repo}#${pr.number} has more files than this tool reads (${MAX_PAGES * 100}).`);
}
