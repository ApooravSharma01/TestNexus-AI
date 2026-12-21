# TestNexus AI

A product-independent test runner with a web dashboard. It runs the test suites of any product you connect, records every run with its output, and shows the results in the browser. The engine contains no product knowledge: a product is added as a **pack**, a folder under `products/` that describes the product and lists its suites.

## Screenshots

The images show the `showcase` pack, a fictional online store with every core feature switched on. Each image is generated from the running dashboard, so it matches what you will see.

**Release readiness.** One verdict from every suite's last run, with sign-off from the tickets.

<picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/release-summary-dark.png">
    <img src="docs/screenshots/release-summary-light.png" alt="Release readiness: ready, with suite and ticket stats" width="100%">
  </picture>

**Pull request analysis.** Compares two refs in a git repository and shows which suites cover each changed file.

<picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/changes-pull-requests-dark.png">
    <img src="docs/screenshots/changes-pull-requests-light.png" alt="Pull request analysis showing a covered change and the suite to run" width="100%">
  </picture>

**Ticket to QA.** One test case per acceptance criterion, recorded by a person, with a sign-off.

<picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/changes-tickets-dark.png">
    <img src="docs/screenshots/changes-tickets-light.png" alt="Ticket to QA with acceptance criteria and sign-off status" width="100%">
  </picture>

**Ask the docs.** Finds the document sections that answer a question, with their source.

<picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/coverage-ask-dark.png">
    <img src="docs/screenshots/coverage-ask-light.png" alt="Ask the docs answering a question with its source sections" width="100%">
  </picture>

**Runs.** Suites run one at a time, with a history of every run and its output.

<picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/runs-suites-dark.png">
    <img src="docs/screenshots/runs-suites-light.png" alt="Suites table with last results and run buttons" width="100%">
  </picture>

**A suite run, end to end.** Click Run on the Suites tab and watch the result arrive.

![Clicking Run on a suite and watching its result arrive](docs/screenshots/run-demo.gif)

The set also includes the failure drill-down (the Runs history with the real output of a failing suite), the Performance tab with a finished load test, and the Environment page, which shows whether each target setting is present without showing its value.

To regenerate these images, start the showcase pack (see [Realistic demo](#realistic-demo-the-showcase-pack)) and run `node scripts/screenshots.mjs http://127.0.0.1:5173`, then `node scripts/make-demo-gif.mjs http://127.0.0.1:5173`.

### Read-only demo

`npm run demo:build` builds the dashboard with its API calls answered from `dashboard/src/demo/snapshot.json`. It runs on any static host, and every write is refused with a clear message. Refresh the snapshot from a running showcase API with `npm run demo:snapshot`. The build goes to `dashboard/dist-demo/`, which is git-ignored.

## Contents
- [What it does](#what-it-does)
- [What you need](#what-you-need)
- [Quick start](#quick-start)
- [Architecture](#architecture)
- [How it works](#how-it-works)
- [Configuration](#configuration)
- [Product packs](#product-packs)
- [API reference](#api-reference)
- [Command line](#command-line)
- [Project layout](#project-layout)
- [Testing](#testing)
- [Limits and next steps](#limits-and-next-steps)
- [How this was built](#how-this-was-built)

## What it does
- Lists the suites of the active pack, with their labels, descriptions and last result.
- Runs one suite at a time, from the dashboard or the command line. Each suite is an npm script or a command. A running suite can be cancelled.
- Turns on features a product pack asks for: an **API catalog** (from the pack's OpenAPI file) and a **performance** load test (against the endpoints the pack lists, with run history).
- **Pull-request analysis:** compares two refs in the product's git repository (read-only) and shows which suites cover the change.
- **Ask:** finds the sections of the product's documents that answer a question, with their source. No model is needed.
- **Ticket to QA:** one test case per acceptance criterion, recorded pass, fail or blocked, with a sign-off.
- Records every run in a local SQLite database: status, exit code, duration and the last part of its output.
- Marks runs left unfinished by a crash as `interrupted` when the server next starts.
- Shows whether each target setting is present, without showing its value.

## What you need
- **Node.js 22 or newer** (the project declares `engines.node >= 22`).
- **npm**, for the root project and the dashboard.
- **Playwright browsers**, only for the browser tests: `npx playwright install chromium`.
- **Your product's tests as npm scripts**, once you add a pack. The engine runs them; it doesn't write them for you.
- **Target settings** (`TARGET_*`), only if your suites call a live environment. They go in `.env`, never in a pack.

## Quick start

```bash
npm install
(cd dashboard && npm install)

npm test                 # unit tests (no product needed)
npm run test:e2e         # browser tests of the bundled demo page
npm run test:dashboard   # dashboard behaviour, with the API mocked
npm run test:all         # all of the above

npm run dev:all          # API on 127.0.0.1:4000, dashboard on http://127.0.0.1:5173
```

Open http://127.0.0.1:5173. With no pack loaded, the Suites tab says there are no suites. To see a working pack, stop the server and start it with the demo pack:

```bash
PRODUCT_PACK=demo-shop npm run dev:all
```

Then open the Suites tab, click **Run** on "Demo shop: user can place an order", and watch the result appear on the Runs tab.

### Realistic demo: the showcase pack

The `showcase` pack is a fictional store with six suites (two of them fail on purpose), a load-test target, four pull requests and six tickets. Use it to see every tab with data:

```bash
npm run demo-api                                                  # terminal 1: demo target on 127.0.0.1:4500
bash scripts/make-showcase-repo.sh /tmp/acme-store                # once: sample git repository for the Changes tab
PRODUCT_PACK=showcase TARGET_BASE_URL=http://127.0.0.1:4500 SHOWCASE_REPO_PATH=/tmp/acme-store npm run dev:all   # terminal 2
```

Open the dashboard, run the suites from the Suites tab, start a load test from the Performance tab, and set the ticket cases in Ticket to QA. The data then fills every tab. `SHOWCASE_REPO_PATH` names the sample repository; without it the pull request analysis reports that the path is not set.

## Architecture

A product is a pack. The engine reads the pack and does the work; the dashboard shows the results. The engine never contains product details.

```mermaid
flowchart TB
  subgraph PACK["Product pack (products/id)"]
    profile["profile.json<br/>features and sources"]
    suites["suites.json<br/>npm scripts or commands"]
    files["docs, OpenAPI, tickets,<br/>coverage map"]
  end

  subgraph ENGINE["Engine (Node.js, no product knowledge)"]
    api["HTTP API<br/>127.0.0.1 by default"]
    runner["Suite runner<br/>one run at a time"]
    perf["Load tester<br/>GET unless writes are allowed"]
    feats["PR analysis · Ask · Ticket QA · API catalog"]
    db[("SQLite run history")]
  end

  ui["Dashboard (React + Vite)<br/>Overview · Release · Runs · Changes · Coverage"]
  target(["Target under test<br/>TARGET_BASE_URL"])
  repo(["Git repository<br/>read-only diff"])

  PACK --> ENGINE
  ui -- "/api" --> api
  api --> runner
  api --> perf
  api --> feats
  runner --> db
  runner -- "npm run or command" --> target
  perf --> target
  feats --> repo
```

| Layer | Where | Job |
|---|---|---|
| Pack | `products/<id>/` | The only place product details live: suites, docs, API description, tickets, coverage map. |
| API | `src/app.js`, `src/server/` | Routes, validation, and one lock shared by suites and load tests. |
| Suite runner | `src/suites/` | Runs each command in its own process group, with a timeout and cancel. |
| Run history | `src/store/` | SQLite database with a schema version. |
| Features | `src/features/`, `src/sources/`, `src/perf/`, `src/catalog/` | Each one turns on only when its pack lists it. |
| Dashboard | `dashboard/src/` | Hash routes, polling, one view per feature. |
| Read-only demo | `dashboard/src/demo/` | The same dashboard, answering from recorded data. Writes are refused. |

A suite run goes from the dashboard to the API, then to the runner, which starts the command, and records the result in the database. The dashboard polls and shows the result.

## How it works

### Startup
`npm run dev:all` starts two processes:
1. **The API** (`src/app.js`). It loads and validates the pack named by `PRODUCT_PACK`, opens the run database, marks any leftover `running` rows as `interrupted`, and listens on `127.0.0.1`. A broken pack stops the start with a message that names the problem.
2. **The dashboard** (Vite dev server). It serves the React app and forwards `/api` requests to the API.

### Running a suite
1. The dashboard sends `POST /api/suites/<id>/run`.
2. The API checks that the suite exists in the pack, and that no other run is active. If another run is active it returns `409`.
3. It writes a `running` row to the database and returns `202` with the run id.
4. In the background, it runs the suite's npm script (`npm run <npmScript>`) or its command, in its own process group, with the timeout from `SUITE_TIMEOUT_MINUTES`.
5. When the command exits, the run is recorded as `passed` (exit code 0), `failed` (any other exit code), `error` (the command could not start), `timeout` (it ran past the limit), or `cancelled` (someone cancelled it). The last 20,000 characters of output are kept.
6. The dashboard polls every 1.5 seconds while a run is active, then shows the result on the Runs tab and in the suite's last-result column.

Cancelling stops the whole process group, so the tests a suite started are stopped too.

### Startup checks on a pack
The pack is checked before the API listens, so mistakes surface at once:
- The folder name must be lowercase letters, digits and dashes.
- `profile.json` must be an object with an `id` that matches the folder name.
- Only the keys `id`, `displayName`, `targetLabel`, `description`, `features` and `sources` are allowed. Any other key is an error, so an obsolete field can't go unnoticed.
- `displayName` is required and up to 80 characters; `targetLabel` is required and up to 40 characters.
- `suites.json` (optional) is a list. Each suite needs `id`, `label`, and exactly one of `npmScript` (a script in `package.json`) or `command` (an argument list, run without a shell). Its id must be unique, and `live` must be true or false if given.

### Target settings
The engine doesn't use the `TARGET_*` variables itself. The Environment tab reports, for each of them, whether it is set. Suites read them through their own scripts. Values never leave the server.

## Features

A pack turns features on in `profile.json` with a `features` list and a `sources` section. Only the features a pack lists are active; the others answer `404 FEATURE_DISABLED`.

| Feature | Needs in the pack | What it does |
|---|---|---|
| `api-catalog` | `sources.openapi`: a `.json` OpenAPI 3.x file in the pack folder | Lists every operation (method, path, summary, tags, deprecated). Searchable. |
| `pr-analysis` | `sources.git` (`provider: local-git`, `path` = name of the environment variable holding the repository folder), optional `sources.coverage` | Diffs two refs with git (no writes), maps each changed file to suites, and reports files no suite covers. |
| `ask` | `sources.docs` (`provider: markdown`, `dir` = a folder in the pack) | Finds the best-matching sections of the documents, with file and heading. Records helpful or not. |
| `ticket-qa` | `sources.tracker` (`provider: file`, `file` = a JSON list of tickets with acceptance criteria) | One case per criterion, recorded by a person. Sign-off is ready only when every case passes. |
| `performance` | `sources.performance.endpoints`: relative paths, `GET` unless `allowWrites` is true | Runs 1–20 concurrent users for 1–60 seconds against `TARGET_BASE_URL`. Reports requests, errors, p50, p95, p99 and max per endpoint, and keeps the history. |

Suites and load tests share one lock, so only one of them runs at a time against the target.

Try both with the bundled demo target:

```bash
npm run demo-api                                  # terminal 1: demo target on 127.0.0.1:4500
PRODUCT_PACK=demo-api TARGET_BASE_URL=http://127.0.0.1:4500 npm run dev:all   # terminal 2
```

## Configuration

Copy `.env.example` to `.env`. Every setting has a default.

| Variable | Default | Meaning |
|---|---|---|
| `APP_ENV` | `development` | Label only |
| `SUITE_API_PORT` | `4000` | Port of the API |
| `DASHBOARD_PORT` | `5173` | Port of the dashboard |
| `RUNS_DB` | `data/runs.db` | Run history file (relative to the project root unless absolute) |
| `PRODUCT_PACK` | empty | Folder name under `products/`. Empty means no suites |
| `SUITE_TIMEOUT_MINUTES` | `30` | Timeout per run |
| `SUITE_API_HOST` | `127.0.0.1` | Address the API listens on. Anything other than loopback needs `API_TOKEN` |
| `API_TOKEN` | empty | When set, every API route except `/api/health` needs `Authorization: Bearer <token>` |
| `TARGET_BASE_URL` | empty | Address of the target environment, if a suite uses one |
| `TARGET_USER` | empty | Login for the target, if a suite uses one |
| `TARGET_PASSWORD` | empty | Password for the target |
| `TARGET_OAUTH_CLIENT_ID` | empty | OAuth client id, if a suite uses one |

Never commit `.env`. Keep credentials in `.env` or your CI secret store.

## Product packs

A pack is a folder under `products/<id>/`. The repo ships four:
- `products/example`: a template with one suite, to copy when starting a new pack.
- `products/demo-shop`: two browser suites on the bundled `demo-app/` page. It needs no live target.
- `products/showcase`: a fictional store with every feature on and realistic data, used for the screenshots.

To add a product:

```
products/acme/
  profile.json     {"id": "acme", "displayName": "Acme shop", "targetLabel": "staging"}
  suites.json      [{"id": "acme-checkout", "label": "Checkout", "npmScript": "test:acme-checkout"}]
```

Then add the matching script to `package.json`, and set `PRODUCT_PACK=acme` in `.env`. The full steps are in [products/README.md](products/README.md).

## API reference

All responses are JSON. Errors have the form `{"success": false, "error": {"code": "...", "message": "..."}}`. Server errors return a generic message.

| Method and path | Returns |
|---|---|
| `GET /api/health` | `{ "ok": true }` |
| `GET /api/pack` | The pack's `id`, `displayName` and `targetLabel` |
| `GET /api/env` | The pack id (or `null`), which target settings are set (booleans), and the Node version |
| `GET /api/suites` | The pack's suites (`id`, `label`, `description`, `live`, `npmScript`, `running`, and `lastRun`), and `activeRunId` |
| `GET /api/runs?suite=<id>&limit=<n>` | Recent runs, newest first. `limit` is capped at 200 |
| `GET /api/runs/<id>` | One run, including its `output` |
| `GET /api/catalog?q=<text>` | The pack's OpenAPI operations, optionally filtered (`api-catalog` feature) |
| `POST /api/performance/runs` | Body `{ "users": 1-20, "seconds": 1-60 }`. `202` with `{ runId }`. Needs `performance` and `TARGET_BASE_URL` |
| `GET /api/performance/runs` | Load-test history, newest first, and `activeRunId` |
| `GET /api/performance/runs/<id>` | One load test with its per-endpoint results |
| `POST /api/performance/runs/<id>/cancel` | Stops a running load test |
| `POST /api/suites/<id>/run` | `202` with `{ runId, suiteId }`. `404` if the suite is unknown, `409` if another run is active |
| `POST /api/runs/<id>/cancel` | `202` with `{ runId, status: "cancelling" }`. `404` if the run is unknown, `409` if it is not in progress |
| `GET /api/pr/reviews` | Saved pull-request analyses, newest first (`pr-analysis`) |
| `POST /api/pr/reviews` | Body `{ "base": "main", "head": "feature/x" }`. Compares the two refs, read-only. `201` with the analysis. Needs `pr-analysis` and the repository folder named in the pack |
| `GET /api/pr/reviews/<id>` | One saved analysis, with its files and the suites that cover them |
| `GET /api/tickets` | The pack's tickets with their sign-off state (`ticket-qa`) |
| `GET /api/tickets/<key>` | One ticket with its cases and sign-off |
| `POST /api/tickets/<key>/cases/<position>` | Body `{ "status": "pass", "note": "..." }`. Status is pass, fail or blocked. `200` with the updated ticket |
| `POST /api/ask` | Body `{ "question": "..." }`, 3 to 500 characters. Returns the matching document sections (`ask`) |
| `POST /api/ask/feedback` | Body `{ "question": "...", "helpful": true }`. `201` |
| `GET /api/ask/feedback` | Counts of helpful and not-helpful answers |

Error codes: `BAD_JSON`, `BODY_TOO_LARGE` (request bodies over 64 KB), `CASE_INVALID`, `CASE_NOT_FOUND`, `CATALOG_INVALID`, `COVERAGE_INVALID`, `FEATURE_DISABLED`, `FEEDBACK_INVALID`, `GIT_DIFF_FAILED`, `INTERNAL_ERROR`, `NOT_FOUND`, `PACK_INVALID` (a bad pack), `PERF_INVALID_PARAMS`, `PERF_NOT_ACTIVE`, `PERF_RUN_NOT_FOUND`, `QUESTION_INVALID`, `REF_INVALID`, `REPO_NOT_FOUND`, `REPO_NOT_SET`, `REVIEW_NOT_FOUND`, `RUN_IN_PROGRESS`, `RUN_NOT_ACTIVE`, `RUN_NOT_FOUND`, `SUITE_CWD_NOT_SET`, `SUITE_NOT_FOUND`, `SUITE_REGISTRY_INVALID`, `SUITE_SCRIPT_INVALID`, `TARGET_NOT_SET`, `TICKET_NOT_FOUND`, `TRACKER_INVALID`, `UNAUTHORIZED`.

Run statuses: `running`, `passed`, `failed`, `error`, `timeout`, `cancelled`, `interrupted`.

## Command line

```bash
PRODUCT_PACK=demo-shop npm run suite -- demo-shop-checkout
```

The command runs one suite from the active pack and records it in the same run history as the dashboard. It exits `0` if the suite passed, `1` if it failed or errored, and `2` for a usage error or an unknown suite.

## Project layout

```
src/
  app.js                    API entry point: load pack, open database, start server
  server/server.js          HTTP server: wiring, token check, the one-run-at-a-time rule
  server/routes/            one module per area: system, suites, catalog, performance, changes, ask, tickets
  server/http.js            JSON replies and body limits
  features/                 PR analysis, Ask and Ticket to QA. Each reads only what the pack names
  sources/                  read-only git, the docs index, the ticket file
  suites/runner.js          runs an npm script with timeout, cancel and output capture
  catalog/openapi.js        reads an OpenAPI 3.x file into operations
  perf/load.js              concurrent load engine and percentiles
  store/perf-runs.js        load-test history
  suites/suite-registry.js  the active pack's suites, described for the dashboard
  suites/validate-suites.js suite checks
  store/runs.js             run history in SQLite (node:sqlite)
  products/load-pack.js     reads a pack folder
  products/validate-pack.js profile checks
  products/pack.js          caches the active pack for the process
  config/environment.js     engine settings from .env
  commands/dev-all.js       starts the API and the dashboard together
  commands/run-suite.js     runs one suite from the command line
  utils/                    logger, error type, error handler, project root
dashboard/src/
  App.jsx                   tabs and polling
  components/Suites.jsx     suite list and Run buttons
  components/Runs.jsx       run history and output
  components/EnvStatus.jsx  pack and target-setting status
  pack.js                   loads /api/pack before the first render
  nav.js                    areas and views, shown only when the pack enables them
  components/Overview.jsx   the Overview tab
  demo/                     read-only demo: answers from recorded data
products/                   product packs (example, demo-shop, demo-api, showcase) and products/README.md
demo-app/                   static page tested by the demo-shop and showcase packs
demo-api/                   small demo target for the demo-api and showcase packs (npm run demo-api)
scripts/                    screenshot capture and the sample repository for the showcase pack
tests/unit/                 engine unit tests (node:test)
tests/e2e/                  browser tests of demo-app (Playwright)
tests/dashboard/            dashboard browser tests with the API mocked, and the accessibility scan
```

## Testing

| Command | What it checks |
|---|---|
| `npm test` | Unit tests of the pack loader and validator, suite validation, the run store, the runner (timeout and cancel included), the API, the navigation model, the dashboard's formatting helpers and the Ask snippets (108 tests) |
| `npm run check` | Syntax of every file under `src/` and `tests/` |
| `npm run test:e2e` | Browser tests of the demo page (4 tests) |
| `npm run test:dashboard` | Dashboard behaviour with the API mocked: cancel, refused run, API down, feature gating, the Overview tab, the empty state, and an accessibility scan of every view (16 tests) |
| `npm run dashboard:build` | Production build of the dashboard |
| `npm run demo:build` | The read-only demo build, answered from recorded data |

The unit tests don't need a product or a network connection.

## Limits and next steps

These are known limits, stated plainly:
- **Results are exit codes and output only.** The engine doesn't read test reports, so it can't show per-test results.
- **Hosted git and REST trackers are not built.** Pull-request analysis reads a local repository, and Ticket to QA reads a JSON file.
- **Ask doesn't generate answers.** It ranks and shows matching document sections. No language model is used.
- **The API listens on loopback by default.** A network address requires `API_TOKEN`, and the server refuses to start without it. The token is one shared secret, not user accounts.
- **One run at a time, one local database.** This keeps state simple, but it doesn't scale to parallel runs.
- **Packs are data only.** A pack can't contain code. Product logic has to fit the suite contract: an npm script or a command.
- **API chains are code, not a builder.** A multi-step API test is a script in the pack.

Likely next steps, in order: read JUnit or Playwright JSON reports into per-test results, and add a hosted git provider for pull-request analysis.

## How this was built
Built by Apoorav Sharma with Claude Code as a development partner. The architecture, the scope decisions (what to keep in the core and what to remove), the pack contract, and the security choices were made by me. Claude Code helped write and test the code. Each change was checked with the unit tests, the browser tests, and a live suite run through the API before it was committed.
