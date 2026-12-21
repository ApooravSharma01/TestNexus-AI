# Architecture

> **Status: built.** Suites, API catalog, performance, PR analysis (local git), Ask (markdown documents) and Ticket to QA (file tracker) are built and tested, each switched on by a pack. Not yet built: a hosted-git provider, a REST tracker provider, and a model-backed answer for Ask.

TestNexus AI is a set of core features that work for any product. The engine knows how to read a git history, a ticket tracker, a set of documents, an API description, and an HTTP service. It does not know which product those come from. A **product pack** says where each source is and which features are on. With no pack, the engine runs with its features off and has nothing to test.

## Principles
1. **The engine has no product knowledge.** No product names, hosts, endpoints, codes, status rules or field names live in `src/` or `dashboard/src/`.
2. **Every feature is a module with a declared input.** A feature names the source kind it needs, and the pack supplies it. A feature whose source is missing stays off and says so.
3. **A source has a provider.** Each source kind (git, tracker, docs, API spec, HTTP target) has one interface in the engine and one or more providers. The pack chooses the provider, for example `"provider": "local-git"` or `"provider": "file"`.
4. **Secrets never appear in a pack.** A pack names the environment variables a provider reads. The values stay in `.env` or CI secrets.
5. **Local first.** Every feature works offline, on local files. A network provider is optional.
6. **Safe by default.** Features that change data are off, and a pack must opt in.

## Layers

```
 +--------------------------------------------------------------+
 | Dashboard   tabs for enabled features only                   |
 +------------------------------+-------------------------------+
                                |  HTTP API (src/server)
 +------------------------------v-------------------------------+
 | Core features (src/features/*)                               |
 |  suites · api-catalog · performance · pr-analysis · ask ·    |
 |  ticket-qa                                                   |
 +------------------------------+-------------------------------+
                                |  source interfaces (src/sources/*)
 +------------------------------v-------------------------------+
 | Providers                                                    |
 |  git: local-git   tracker: file, rest   docs: markdown       |
 |  api spec: openapi   target: http                            |
 +------------------------------+-------------------------------+
                                |  reads
 +------------------------------v-------------------------------+
 | Product pack (products/<id>/)                                |
 |  profile.json · suites.json · openapi.json · docs/ · coverage|
 +--------------------------------------------------------------+
 Storage: one SQLite file (runs, load tests, ticket cases, PR reviews, index)
```

## Pack contract

```json
{
  "id": "acme",
  "displayName": "Acme shop",
  "targetLabel": "staging",
  "features": ["suites", "api-catalog", "performance", "pr-analysis", "ask", "ticket-qa"],
  "sources": {
    "openapi":     { "file": "openapi.json" },
    "performance": { "endpoints": [{ "method": "GET", "path": "/health" }], "allowWrites": false },
    "git":         { "provider": "local-git", "path": "GIT_REPO_PATH", "baseBranch": "main" },
    "tracker":     { "provider": "file", "file": "tickets.json" },
    "docs":        { "provider": "markdown", "dir": "docs" },
    "coverage":    { "file": "coverage.json" }
  }
}
```

- A pack names only what it uses. A string that looks like a secret is rejected; a value that must come from the environment is written as an env variable name, for example `"path": "GIT_REPO_PATH"` (read from `process.env`, with no default).
- `coverage.json` maps changed paths to suites: `[{"paths": ["src/checkout/**"], "suites": ["checkout-e2e"]}]`. Without it, PR analysis still reports changed files and the suites it can't map.

## Core features

### 1. Suites (always on)
Runs a suite's npm script, one at a time, records the result, and streams the output. Unchanged from today.

### 2. API catalog (`api-catalog`)
- **Needs:** `sources.openapi` (OpenAPI 3.x, a file in the pack folder).
- **Does:** lists operations, searches them, and shows which suites cover each one when `coverage` names them.
- **Independence:** the parser reads any OpenAPI 3.x file. Nothing about the operations is hard-coded.

### 3. Performance (`performance`)
- **Needs:** `sources.performance.endpoints` and the `TARGET_BASE_URL` setting.
- **Does:** runs 1–20 users for 1–60 seconds, reports per-endpoint percentiles and error rates, keeps history, cancels.
- **Safety:** `GET` only unless `allowWrites` is set. Shares the one-run lock with suites.

### 4. PR analysis (`pr-analysis`)
- **Needs:** `sources.git` (a local clone path from the environment, with a base branch).
- **Provider `local-git`:** reads the diff between the base branch and a ref, using `git` on that clone. No network needed.
- **Does:**
  1. Lists the changed files and the added lines.
  2. Maps changed paths to suites through `coverage`.
  3. Lists the changed API operations, if `api-catalog` is also on and the spec matches the diff.
  4. Recommends which suites to run and which changed paths have no suite.
- **Output:** a stored review per ref, with the recommendation and the unmapped paths. It never writes to the repository.
- **Later provider:** a hosted-git provider (for example GitHub) reads pull requests through its API. Same output.

### 5. Ask (`ask`)
- **Needs:** `sources.docs` (a directory of markdown or text files).
- **Provider `markdown`:** splits documents into sections, builds a local index (BM25 over terms), and returns the best sections with their file and heading.
- **Does:** answers a question by returning the matching sections with citations. Feedback (helpful or not) is stored per answer, so the index can be checked later.
- **Model is optional.** With an LLM key set (`ASK_LLM_PROVIDER`, `ASK_LLM_API_KEY`), the answer is written by the model from the retrieved sections, and the sections are still shown. Without it, the answer is the sections. The engine never requires a model.
- **Chat view:** the same retrieval with the last few turns kept in the session.

### 6. Ticket to QA (`ticket-qa`)
- **Needs:** `sources.tracker`.
- **Providers:**
  - `file`: tickets in a JSON file in the pack folder. Works offline and in tests.
  - `rest`: a tracker reached through its REST API. The pack names the base URL variable and the credential variables. The engine asks for a ticket by key and reads its title, description and acceptance criteria.
- **Does:**
  1. Reads a ticket.
  2. Turns its acceptance criteria into test cases, one per criterion, with a placeholder for steps.
  3. Lets a person record each case as pass, fail or blocked, and link a suite to a case.
  4. Keeps a sign-off checklist. Sign-off needs every case recorded.
- **Output:** a stored record per ticket. The engine writes nothing back to the tracker.

## Shared contracts

| Source kind | Interface (engine) | Providers | Pack section |
|---|---|---|---|
| git | `listChangedFiles(base, ref)`, `diff(base, ref)` | local-git | `sources.git` |
| tracker | `getTicket(key)`, `listTickets()` | file, rest | `sources.tracker` |
| docs | `index(dir)`, `search(query)` | markdown | `sources.docs` |
| api spec | `operations()` | openapi | `sources.openapi` |
| target | `request(method, path)` | http | `TARGET_BASE_URL` |

Every provider is tested against the same contract tests, so a new provider is accepted only when it passes them.

## Validation and startup
- The pack is validated before anything listens. Unknown features, unknown providers, missing sources, and malformed paths stop the start with a message that names the problem.
- A feature whose source file is missing is off, and the dashboard says why.
- The API reports each feature's state at `GET /api/pack`, so the dashboard shows only enabled tabs.

## Storage
One SQLite file, with one table group per feature:
- `runs`: suite runs (exists).
- `perf_runs`: load tests (exists).
- `pr_reviews`: ref, base, changed files, recommendation, unmapped paths, created time.
- `docs_index`: chunk id, file, heading, terms, and a content hash (rebuilt when a file changes).
- `ask_feedback`: question, answer chunk ids, helpful flag.
- `tickets`: key, source, criteria, created time.
- `ticket_cases`: ticket key, criterion, title, status, linked suite, note.

## What the redesign removes
- Anything that names a product, its services, its tracker keys, its branches, its status codes or its fixtures.
- Features that need a specific product's data to make sense (the earlier Ask and Ticket to QA were built on one product's knowledge base and rules).
- The old per-product dashboard tabs. Each feature has a generic view.

## Acceptance for each feature
1. It works with the demo pack, which uses local providers and needs no account.
2. It works with a second, different demo pack that uses another provider (for example a REST tracker against a local fake server).
3. It is off, with a clear reason, when its source is missing.
4. A grep for product names in `src/` and `dashboard/src/` returns nothing.
5. Unit tests cover the provider contract, the feature logic, and the server route.

## Build order
1. Source interfaces and the `file` and `local-git` providers, with contract tests.
2. PR analysis (uses git and coverage), with a demo git repository created by the test.
3. Docs index and Ask, with the `markdown` provider and feedback.
4. Ticket to QA with the `file` provider, then the `rest` provider against a fake server.
5. Dashboard views for each feature, and browser checks for each.

Each step ends with tests, a browser check where there is a view, and a commit.

## Dashboard areas
The dashboard has four areas, each answering one question. An area shows only the views its features provide.

| Area | Question | Views | Feature needed |
|---|---|---|---|
| Release | Can we ship? | Summary: verdict from each suite's last run | always |
| Runs | What ran, and what broke? | Suites, History, Performance | Performance view needs `performance` |
| Changes | What changed, and is it tested? | PR analysis, Ticket to QA | `pr-analysis`, `ticket-qa` (not built yet) |
| Coverage | Where are the gaps? | API catalog, Ask | `api-catalog`; Ask needs `ask` (not built yet) |

Environment is a utility link in the header, separate from the areas. The verdict is a pure function of the suites' last results (`dashboard/src/lib/release.js`), so it never depends on a product.
