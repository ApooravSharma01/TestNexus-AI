# Architecture

> **Status: as built.** This document describes what the code does today. Where something is planned but not built, it says so in [Not built](#not-built). Each statement here was checked against the source.

TestNexus AI runs the tests of a product, records every run, and answers a few questions about the product: is this release ready, what does this change touch, which suites cover it, what do the documents say, and does each ticket pass its acceptance criteria. The engine contains no product knowledge. A **product pack**, a folder under `products/<id>/`, says what the product is, which of the five core features are on, and where each feature reads its data.

## Principles, as implemented

1. **No product knowledge in the engine.** `src/` and `dashboard/src/` contain no pack's id or display name. `tests/integration/independence.test.js` fails if one does.
2. **A feature needs its source.** A pack that turns a feature on must declare the source it reads (`features` and `sources` in `profile.json`). Validation refuses a pack that does not.
3. **A source names its provider.** Each source has one or more providers the engine knows: `local-git`, `markdown`, `file`. A pack can only name one of these. Other sources (`openapi`, `performance`, `coverage`) are plain files or settings.
4. **Packs hold no secrets.** A pack names the environment variable that holds a value (for example `"path": "ACME_REPO_PATH"`). The value lives in `.env` or CI secrets, and the browser only ever sees whether a target setting is set.
5. **Local first.** Ask, PR analysis, the release verdict, the API catalog and Ticket to QA read local files or a local git clone. A load test and a suite need a target only if the suite calls one.
6. **Safe by default.** Load tests use `GET` unless the pack sets `allowWrites`. The git reader runs only read commands and rejects ref names that look like shell input. The API listens on loopback unless it has a token.

## Layers

```
 Dashboard (React)      Overview · Release · Runs · Changes · Coverage · Environment
        │                 shows only the views the pack's features enable
        ▼  HTTP JSON, /api
 API (src/server)       routes: system, release, suites, performance, catalog,
        │                 changes, ask, tickets · one shared run lock · optional token
        ▼
 Core features          suite runner · release gates · load tester · API catalog ·
 (src/features,         PR analysis · Ask (BM25) · Ticket to QA · local model (optional)
  src/perf, src/catalog)
        ▼
 Providers and files    local git (read-only) · markdown docs · ticket JSON file ·
 (src/sources)          OpenAPI file · coverage map · target over HTTP (performance)
        ▼
 Product pack           products/<id>/: profile.json · suites.json · docs/ · openapi.json ·
 (products/<id>)        tickets.json · coverage.json · checks/

 Storage: one SQLite file (RUNS_DB): runs, perf_runs, pr_reviews, ask_feedback, ticket_cases
```

## Pack contract

A pack is validated when the API starts. An invalid pack stops the start and names the problem. This is the complete example for a pack with every feature; it passes the validator as written.

```json
{
  "id": "acme",
  "displayName": "Acme shop",
  "targetLabel": "staging",
  "description": "An example pack.",
  "features": ["api-catalog", "performance", "pr-analysis", "ask", "ticket-qa"],
  "sources": {
    "openapi": "openapi.json",
    "performance": { "endpoints": [{ "name": "Health", "method": "GET", "path": "/health" }] },
    "git": { "provider": "local-git", "path": "ACME_REPO_PATH", "baseBranch": "main" },
    "docs": { "provider": "markdown", "dir": "docs" },
    "tracker": { "provider": "file", "file": "tickets.json" },
    "coverage": { "file": "coverage.json" }
  }
}
```

Rules the validator enforces:
- `profile.json` accepts only `id`, `displayName`, `targetLabel`, `description`, `features` and `sources`. Any other key is an error.
- `id` is lowercase letters, digits and dashes, and matches the folder name.
- `displayName` (up to 80 characters) and `targetLabel` (up to 40) are required.
- `features` are chosen from `api-catalog`, `performance`, `pr-analysis`, `ask` and `ticket-qa`. Suites are always on and are not a feature.
- Each feature needs its source: `api-catalog` needs `openapi`, `performance` needs `performance`, `pr-analysis` needs `git`, `ask` needs `docs`, `ticket-qa` needs `tracker`.
- `git.provider` must be `local-git`, `docs.provider` must be `markdown`, `tracker.provider` must be `file`.
- `git.path` must be the name of an environment variable (uppercase letters, digits and underscores), not a path.
- A source file must exist inside the pack folder. A missing file stops the start.
- `sources.coverage.fallbackGrep` (optional, up to 200 characters) is the Playwright grep a changed file with no rule selects, so a gap in the rules never skips tests. A coverage rule may carry `grep`, its own Playwright grep expression.
- `performance.endpoints` are relative paths. Methods are `GET` unless `allowWrites` is true.
- `suites.json` (optional): each suite has `id`, `label`, exactly one of `npmScript` or `command`, and optional `description`, `live` and `cwd` (the name of an environment variable holding a folder).

`npm run pack -- new <id> --features …` creates a pack with only the files its features need. `npm run pack -- check <id>` runs the same validator.

## Core features

### Suites (always on)
- **Runs** `npm run <npmScript>` or a `command` (an argument list, no shell) in the project root, or in the folder named by `cwd`.
- **One at a time.** A shared lock covers suites and load tests. A second run is refused with `RUN_IN_PROGRESS`.
- **Records** the status (`passed`, `failed`, `error`, `timeout`, `cancelled`, `interrupted`), the exit code, the duration, and the last 20,000 characters of output.
- **Cancels** by stopping the whole process group, so the tests a suite started also stop.
- **Timeout** from `SUITE_TIMEOUT_MINUTES`.
- A run left `running` by a crash is marked `interrupted` the next time the API starts.

### Release gates (always on)
`GET /api/release` returns one verdict and its gates. It reads stored results only; it never starts a suite, a load test or a repository diff.

| Gate | Present when | Passes when | Fails when | Not proven when |
|---|---|---|---|---|
| Suites | always | every suite's last run passed | any last run failed, errored, timed out or was interrupted | a suite has no passing run yet, or the pack has no suites |
| Ticket sign-off | `ticket-qa` | every ticket is signed off | a case is failed or blocked | a ticket is incomplete, or there are no tickets |
| Performance | `performance` | the latest load test finished with no failed requests | the latest run errored, or had failed requests | no load test yet, or the latest was cancelled |
| Change coverage | `pr-analysis` | the latest analysis is `covered` or `no-changes` | the latest analysis is `uncovered` | no analysis yet, or it is `partly` covered |

Overall: any gate failing makes the verdict `not-ready`; otherwise any gate not proven makes it `conditional`; otherwise `ready`.

The Release screen shows these gates, and its suite table beneath shows the suites only. The suite table is computed in the browser from the same suite results.

### Performance (`performance`)
- **Needs** `sources.performance.endpoints` and `TARGET_BASE_URL`.
- **Does** runs 1 to 20 concurrent users for 1 to 60 seconds, against the listed endpoints in turn. It reports, per endpoint and overall, the request count, errors, p50, p95, p99 and the maximum.
- **Keeps** every run's result in `perf_runs`. The latest run feeds the performance gate.
- **Cancels** through the same lock as suites.

### API catalog (`api-catalog`)
- **Needs** `sources.openapi`, an OpenAPI 3.x JSON file inside the pack folder. Other versions are refused.
- **Does** lists the operations (method, path, summary, tags, deprecated) and searches them by text.
- **Caches** the parsed catalog in memory for the life of the process.

### Pull request analysis (`pr-analysis`)
- **Needs** `sources.git` (`local-git`), with the environment variable named in `path` pointing at a clone, and a `baseBranch`. Optionally `sources.coverage`.
- **Does** compares the base branch with a ref (a branch, tag or commit name). It lists the changed files and line counts, maps each changed path to suites through the coverage map, and reports the unmapped files.
- **Verdicts** are `covered` (every changed file maps to a suite), `partly` (some do not), `uncovered` (none do), and `no-changes`.
- **Reads only.** It runs read-only git commands through a process without a shell. Ref names are checked first, and a ref that looks like a shell argument is refused with `REF_INVALID`.
- **Saves** each analysis in `pr_reviews`.

### Ask the docs (`ask`)
- **Needs** `sources.docs`: a folder of `.md` or `.txt` files inside the pack folder (up to 2,000 files, 1 MB each).
- **Does** splits each document into sections by heading, ranks the sections for a question with BM25, and returns the best five with their file, heading and a short snippet.
- **Always returns the sections.** That is the answer the feature gives on its own. Each answer can be checked against its source.
- **Optional local model.** When `LOCAL_MODEL` is set, a model running on this machine (Ollama, by default at `http://127.0.0.1:11434`) writes a short answer from those sections. No API key is used. The model host must be on this machine; the API refuses to start otherwise. If the model fails, the answer falls back to the sections and says why.
- **Feedback.** `POST /api/ask/feedback` records whether an answer helped, in `ask_feedback`. The question is stored; the chunks are not.

### Ticket to QA (`ticket-qa`)
- **Needs** `sources.tracker`: a JSON file of tickets (`key`, `title`, `criteria`) inside the pack folder.
- **Does** creates one test case per acceptance criterion. A person records each case as `pass`, `fail` or `blocked`, with a note. Cases are stored in `ticket_cases`.
- **Sign-off** is `ready` when every case passed, `blocked` when any case failed or is blocked, and `incomplete` otherwise.
- **Writes nothing back** to any tracker.
- **Not built:** a REST tracker provider; linking a suite to a case.

## API

Every route returns JSON. Errors have the form `{"success": false, "error": {"code", "message"}}`. When `API_TOKEN` is set, every route except `/api/health` needs `Authorization: Bearer <token>`.

| Area | Routes |
|---|---|
| System | `GET /api/health`, `GET /api/pack`, `GET /api/packs`, `GET /api/env` |
| Release | `GET /api/release` |
| Suites | `GET /api/suites`, `GET /api/runs`, `GET /api/runs/:id`, `POST /api/suites/:id/run`, `POST /api/runs/:id/cancel` |
| Performance | `POST /api/performance/runs`, `GET /api/performance/runs`, `GET /api/performance/runs/:id`, `POST /api/performance/runs/:id/cancel` |
| Catalog | `GET /api/catalog?q=` |
| Changes | `GET /api/pr/reviews`, `POST /api/pr/reviews`, `GET /api/pr/reviews/:id` |
| Ask | `POST /api/ask`, `POST /api/ask/feedback`, `GET /api/ask/feedback` |
| Tickets | `GET /api/tickets`, `GET /api/tickets/:key`, `POST /api/tickets/:key/cases/:position` |

A feature's route answers `404 FEATURE_DISABLED` when the pack does not turn the feature on. The full list of error codes is in the README.

## Storage

One SQLite file (`RUNS_DB`, default `data/runs.db`), opened with WAL journaling. The schema version is stored in `PRAGMA user_version`; a file written by a newer version is refused.

| Table | Holds |
|---|---|
| `runs` | suite runs: suite, status, exit code, timestamps, duration, output |
| `perf_runs` | load tests: status, users, seconds, timestamps, the per-endpoint result, error |
| `pr_reviews` | change analyses: base, head, creation time, the full result |
| `ask_feedback` | question, helpful flag, creation time |
| `ticket_cases` | ticket key, criterion position, status, note, update time |

The document index used by Ask and the API catalog live in memory and are rebuilt when a file in the pack changes. Tickets are read from the pack's file each time they are needed.

## Settings

| Variable | Purpose |
|---|---|
| `PRODUCT_PACK` | the pack to load; empty runs the engine with no features and no suites |
| `PRODUCT_PACKS_DIR` | where packs are found (default `products/`) |
| `SUITE_API_PORT`, `SUITE_API_HOST`, `API_TOKEN` | API address and token |
| `DASHBOARD_PORT` | dashboard port |
| `RUNS_DB`, `SUITE_TIMEOUT_MINUTES` | history file, and the per-run timeout |
| `TARGET_BASE_URL`, `TARGET_USER`, `TARGET_PASSWORD`, `TARGET_OAUTH_CLIENT_ID` | the target under test; the browser sees only whether each is set |
| `LOCAL_MODEL`, `LOCAL_MODEL_HOST`, `LOCAL_MODEL_TIMEOUT_SECONDS` | the optional local model for Ask |

A pack names its own variables (for example a repository path). Those are read from the environment at the moment they are used.

## Test selection (`analyze`, `playwright-grep`)
- `npm run analyze -- --project <pack> --repo <owner/name> --pr <n> --out <json>` reads the pull request's changed files from GitHub (token from `GITHUB_TOKEN`, read-only), matches them against the pack's `coverage.json` rules, and writes the tests to run.
- Each rule may carry `grep`, a Playwright grep expression. The selection's grep is the union of the matching rules' expressions.
- Safety: a changed file that no rule maps never causes a skip. The pack's `sources.coverage.fallbackGrep` is selected instead.
- `npm run playwright-grep -- <json> <out.txt>` writes the grep expression for `playwright test --grep`. An empty file means nothing was selected.

## Dashboard

Five areas, each showing only the views its features enable:

| Area | Question | Views | Needs |
|---|---|---|---|
| Release | Can we ship? | Release gates, suite results | always |
| Runs | What ran, and what broke? | Suites, History, Performance | Performance needs `performance` |
| Changes | What changed, and is it tested? | Pull requests, Ticket to QA | `pr-analysis`, `ticket-qa` |
| Coverage | Where are the gaps? | API catalog, Ask the docs | `api-catalog`, `ask` |
| Overview | What is this? | About | always |

Environment is a utility link in the header. If the active pack has no suites, the Suites view lists the other packs the engine found, with the command that starts each. A link to a view whose feature is off falls back to the first view that exists, normally the Release summary.

A read-only demo build (`npm run demo:build`) answers the same API calls from a recorded snapshot. It refuses every write.

## Validation and failures

- **Startup:** the pack is validated and its source files are checked before the API listens. A bad pack stops the start with `PACK_INVALID`.
- **Requests:** bodies are limited to 64 KB (`BODY_TOO_LARGE`). Invalid JSON is `BAD_JSON`. Parameters are checked before use (for example `PERF_INVALID_PARAMS`, `QUESTION_INVALID`, `CASE_INVALID`).
- **Refs:** git ref names are checked before they reach git (`REF_INVALID`).
- **Missing data:** a missing report or run is a 404 with a named code, not a crash.

## Not built

These are not in the code. Do not describe them as available.
- A hosted git provider for the dashboard's pull request view. The `analyze` command reads GitHub pull requests for CI selection only (see Test selection). GitLab is not built.
- A REST ticket tracker provider.
- Shared contract tests for providers. Each feature has its own tests.
- A check that stops secret-looking values in a pack. Packs are checked for shape, not content.
- A chat view for Ask. Ask answers one question at a time.
- Linking a suite to a ticket case.
- A model-written answer by a hosted service. Only a local model is supported.
- Visual builder for API chains. A chain is written as code in a suite.
- Reading test reports (JUnit, Playwright JSON). Results are exit codes and output.
- Multiple users, accounts or permissions. One shared token is the only access control.

## Trust model

A pack's suites run commands the pack lists, on the machine that runs the engine. The engine treats packs as trusted code, which is correct for a local tool and wrong for a shared server. Do not point the engine at packs from people you do not trust.
