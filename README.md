# TestNexus AI

### A product-independent QA engine for test automation, change impact and release decisions

![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-Dashboard-61DAFB?logo=react)
![Playwright](https://img.shields.io/badge/Playwright-Browser%20tests-2EAD33)
![SQLite](https://img.shields.io/badge/SQLite-Run%20history-003B57?logo=sqlite)
![Tests](https://img.shields.io/badge/Automated%20tests-160-blue)

TestNexus AI helps a QA lead answer three questions with evidence:

1. **Which tests does this change need?**
2. **Did they pass, and is the evidence current?**
3. **Can we release?**

It runs a product's Playwright and API suites, records every run, selects tests for a pull request, tracks ticket sign-off and load-test results, and combines them into one release verdict: **ready**, **conditional** or **not ready**. The verdict is computed by rules from stored results. No AI model decides pass or fail.

The engine has no product knowledge. A product is added as a **pack**, a folder under `products/` that lists its suites, features and sources. The engine reads the pack and runs it.

> **Status: working prototype.** It runs end to end on a local machine. Its first real integration is an open-source order management system (OpenOMS), which is kept outside this repository. See [Limitations and known risks](#limitations-and-known-risks).

![Release view with a Not ready verdict](docs/screenshots/release-summary-light.png)

---

## Contents

- [Architecture](#architecture)
- [What a QA lead uses it for](#what-a-qa-lead-uses-it-for)
- [Core features](#core-features)
- [Screenshots](#screenshots)
- [Quick start](#quick-start)
- [Packs](#packs)
- [Configuration](#configuration)
- [Testing](#testing)
- [Project structure](#project-structure)
- [Limitations and known risks](#limitations-and-known-risks)

---

## Architecture

```mermaid
flowchart TD
    A[React dashboard] --> B[REST API]
    B --> C[QA engine]
    D[Product pack] --> C

    C --> E[Suite runner]
    C --> F[Pull request impact analysis]
    C --> G[Ask: document search]
    C --> H[Ticket to QA]
    C --> I[Performance probe]
    C --> J[API catalog]
    C --> K[Release verdict]

    E --> L[Product under test]
    I --> L
    C --> M[(SQLite run history)]
```

- **Dashboard.** Shows the release verdict, runs, changes, coverage and the environment. It only shows areas whose feature the pack turns on.
- **REST API.** Serves the dashboard and CI. It refuses to listen on a network address without `API_TOKEN`.
- **QA engine.** Runs suites, analyses changes, records results and computes the verdict. It contains no product names, hosts or fixtures.
- **Product pack.** Declares the suites, features, coverage rules and sources for one product.
- **Run history.** Every run, load test, review and ticket result is stored locally, so a verdict can be traced back to its evidence.

---

## What a QA lead uses it for

| Question | Where to look |
|---|---|
| Can we ship this release? | **Release**: gates for suites, ticket sign-off, performance and change coverage |
| What ran, and what broke? | **Runs**: suites, run history, failure output, load tests |
| Which tests does this pull request need? | **Changes → Pull requests** |
| Is this ticket covered, and is it signed off? | **Changes → Ticket to QA** |
| Which API operations exist? | **Coverage → API catalog** |
| What does the product documentation say? | **Coverage → Ask** |

Each area appears only when the pack turns on the feature behind it, so the dashboard never offers a view that cannot work.

---

## Core features

### 1. Release verdict

The verdict reads only stored results. Each gate exists only when its feature is turned on.

| Gate | Passes when | Fails when |
|---|---|---|
| Suites | Every suite's last run passed | A suite failed or was cancelled |
| Ticket sign-off | Every case of every ticket passed | A case failed or is blocked |
| Performance | The latest load test has no failed requests | Requests failed |
| Change coverage | Every changed file maps to a suite | A changed file has no covering suite |

- **Ready:** every applicable gate passes.
- **Conditional:** a suite has never run, a ticket is still open, or a change is only partly covered.
- **Not ready:** a gate fails.

A result older than 24 hours is not counted as proof of the current release. CI reads the same answer from `GET /api/release`, so the dashboard and the pipeline cannot disagree.

### 2. Suite runner

Suites are npm scripts or commands listed in the pack's `suites.json`.

- Suites run one at a time, so a shared test environment is never hit by two runs at once.
- Each run is stored when it starts and completed when it finishes, with its exit code and the last 20,000 characters of output.
- A cancelled suite is recorded as cancelled, not failed.
- A run left running by a crashed process is marked interrupted, so history never shows a run that is still going.

### 3. Pull request impact analysis

`npm run analyze` reads a pull request's changed files from GitHub (read-only, with `GITHUB_TOKEN`) and matches them to the pack's coverage rules. Rules use path globs: `**` crosses folders and `*` stays in one folder. Each matching rule names the suites that cover it.

A changed file that no rule maps never causes a silent skip. If the pack sets a `fallbackGrep`, that grep is selected. If it does not, the analysis reports an error. None of the bundled packs sets a fallback.

```bash
npm run analyze -- --project <pack> --repo <owner/name> --pr <number> --out reports/selection.json --markdown reports/selection.md
npm run playwright-grep -- reports/selection.json reports/grep.txt
```

Selection works at the level of tags (`@smoke`, `@regression`), not individual test titles.

### 4. Ticket to QA

A ticket's acceptance criteria become test cases, and each case starts as *not run*. A person records each result as pass, fail or blocked, with a short note.

Sign-off is ready only when every case has passed. Any failed or blocked case stops it. Sign-off is a human decision: the engine records it and does not make it.

### 5. Ask

Ask ranks the sections of the pack's documents against a question using BM25, and returns the best matches with their file and heading. Questions must be a few words to a sentence or two long.

An optional local model can write a short answer from those sections. It runs only on this machine and needs no API key. If the model is missing or fails, Ask still returns the sections and says why.

### 6. API catalog

Lists the operations in the pack's OpenAPI 3.x file, sorted by path and method, with their details, and can filter them. The catalog shows what exists. It does not show which operations are tested, so check coverage against the suites.

### 7. Performance probe

Runs a concurrent load test against the pack's target, with limits on users and duration. It records latency percentiles (nearest-rank) and error rates per endpoint. A load test and a suite share one lock, so they never run together, and a running load test can be cancelled.

### 8. Run history

Every run is kept in a local SQLite database (`RUNS_DB`), newest first, and can be filtered by suite.

---

## Screenshots

Captured from this repository's dashboard, running the showcase pack (`PRODUCT_PACK=showcase`), with `scripts/screenshots.mjs`. The data is sample data for Acme Store, a sample product. Light theme shown; dark versions are in [`docs/screenshots`](docs/screenshots).

### Release: can we ship?

![Release view with a Not ready verdict](docs/screenshots/release-summary-light.png)

The verdict is computed from stored results. One of six suites failed on its last run and two tickets are blocked, so the release is **Not ready**. Performance and change coverage pass. The sample data includes a failing suite on purpose, so the verdict is not green.

### Pull request analysis

![Pull request analysis](docs/screenshots/changes-pull-requests-light.png)

`main → feature/partial-refunds` is **Partly covered**: two changed files, +8 −0. The suites that cover the rest of the change are listed by name. `docs/refunds.md` has no covering suite, and the view says a passing run does not prove it.

### Ticket to QA

![Ticket to QA](docs/screenshots/changes-tickets-light.png)

Ticket `SHOP-202` is **Blocked**. Each acceptance criterion is a case with Pass, Fail and Blocked actions and the time it was recorded. One case failed, so sign-off is not possible. The ticket list shows each ticket's state, such as *Ready for sign-off*.

### Performance

![Performance](docs/screenshots/runs-performance-light.png)

A load test of 20 users for 12 seconds against the showcase endpoints passed: 0 errors, p95 of 1 ms. Each endpoint shows p50, p95, p99 and max latency. The form limits users to 20 and duration to 60 seconds, and warns to run only against an environment you are allowed to load.

### Ask

![Ask the docs](docs/screenshots/coverage-ask-light.png)

The question "how long does a refund take" searched 13 sections and returned the matches, each cited by file and heading (`refunds.md`, *Where to see a refund*, *Refunds*, *Limits*, *Partial refunds*). The view says **Retrieval only**, because no local model is set.

---

## Quick start

**Prerequisites:** Node.js 22 or newer, npm, Git.

```bash
git clone https://github.com/ApooravSharma01/TestNexus-AI.git
cd TestNexus-AI

npm ci
npm --prefix dashboard ci
npx playwright install chromium
```

Start the API and the dashboard with a pack:

```bash
PRODUCT_PACK=demo-shop npm run dev:all
```

- Dashboard: http://localhost:5173
- API: http://localhost:4000

### Add a product

```bash
npm run pack -- new my-product --features ask,ticket-qa   # creates products/my-product with only the files those features need
npm run pack -- check my-product                           # loads it through the same validator the API uses
PRODUCT_PACK=my-product npm run dev:all                    # the dashboard shows only the features the pack turns on
```

### Optional: a local model for Ask

Ask works without a model. To have a local model write short answers, install [Ollama](https://ollama.com), pull a model and set `LOCAL_MODEL`:

```bash
ollama pull qwen2.5:7b-instruct
LOCAL_MODEL=qwen2.5:7b-instruct PRODUCT_PACK=showcase npm run dev:all
```

The model host must be on this machine (`LOCAL_MODEL_HOST`, default `http://127.0.0.1:11434`). The API refuses to start if the host is anywhere else.

### Sample product: the showcase

Terminal 1:

```bash
npm run demo-api
```

Terminal 2:

```bash
bash scripts/make-showcase-repo.sh /tmp/acme-store

PRODUCT_PACK=showcase \
TARGET_BASE_URL=http://127.0.0.1:4500 \
SHOWCASE_REPO_PATH=/tmp/acme-store \
npm run dev:all
```

The showcase includes passing and intentionally failing suites, so failure reporting can be seen working.

---

## Packs

| Pack | What it is | Features |
|---|---|---|
| `showcase` | Acme Store, a sample product with passing and failing suites | Catalog, performance, pull requests, Ask, ticket QA |
| `demo-api` | Browser and API checks against the sample API | Catalog, performance, pull requests, Ask, ticket QA |
| `demo-shop` | Browser checks against the sample shop | Suites only |
| `handbook` | An employee handbook | Ask only |
| `example` | A template to copy | None |

---

## Configuration

| Setting | Purpose |
|---|---|
| `PRODUCT_PACK` | The pack to load, a folder name under `products/` |
| `RUNS_DB` | Where run history is stored (default `data/runs.db`) |
| `API_TOKEN` | Required before the API listens on a network address |
| `GITHUB_TOKEN` | Read-only token for pull-request analysis, sent only in the request header |
| `LOCAL_MODEL`, `LOCAL_MODEL_HOST` | Optional local model for Ask |
| `TARGET_BASE_URL` | The environment that suites and load tests run against |

Settings are documented in [`.env.example`](.env.example). Copy it to `.env` to change them. `.env` is git-ignored, and credentials must never be committed.

---

## Testing

```bash
npm run test:all
```

| Command | What it checks | Tests |
|---|---|---:|
| `npm test` | Unit and integration tests: the engine, every bundled pack through the API, the release verdict, test selection and the independence check | 138 |
| `npm run test:dashboard` | Browser tests of the dashboard with the API mocked, including an accessibility scan of every view | 18 |
| `npm run test:e2e` | Browser tests of the demo page | 4 |
| `npm run check` | Syntax check of `src/` and `tests/` | — |
| `npm run dashboard:build` | Production build of the dashboard | — |

**Independence check.** `tests/integration/independence.test.js` fails if any pack's name appears in engine code.

**CI.** `.github/workflows/ci.yml` runs the unit tests, the syntax check, the dashboard build and both browser suites on every push and pull request. The workflow has not yet run on GitHub. A `Jenkinsfile` is included for an offline pipeline.

---

## Project structure

```text
TestNexus-AI/
├── dashboard/        React dashboard
├── src/              QA engine
│   ├── server/       REST routes
│   ├── features/     release verdict, test selection, pull-request analysis, Ask
│   ├── suites/       suite schema and runner
│   ├── sources/      git, GitHub, OpenAPI and docs readers
│   ├── store/        run history (SQLite)
│   ├── catalog/      API catalog
│   ├── perf/         load-test engine
│   └── products/     pack loader and validator
├── products/         product packs
├── tests/            unit, integration, dashboard and end-to-end tests
├── demo-api/         sample API used by the packs
├── demo-app/         sample application used by the end-to-end tests
├── .claude/skills/   Claude Code skills: release verdict, add a pack, check a pack
├── scripts/          demo and screenshot utilities
└── docs/             architecture notes and screenshots
```

[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) describes how the pieces fit together.

---

## Limitations and known risks

A QA lead should know these before relying on the verdict.

- **Thin coverage on the real product.** The OpenOMS integration exercises about four of its 132 API operations directly. A ready verdict means "the suites that exist passed", not "the product is tested".
- **Tags, not tests.** Test selection works on tags. A change selects whole tagged groups.
- **Shared environment.** Suites run one at a time, because the test data is shared.
- **Login limits.** The integrated product limits login attempts, so its suites share one login per run.
- **Human sign-off.** Ticket sign-off is recorded by a person. The engine does not decide it.
- **CI not yet proven.** The GitHub workflow is defined but has not run on GitHub.
- **Ask is retrieval first.** Answers are only as good as the pack's documents. The local model is optional.
- **Not a load-testing tool.** The performance probe detects regressions on a small load. It does not measure capacity.
- **Prototype scope.** It has been run end to end locally, not in a production pipeline.

---

**Apoorav Sharma** · [GitHub](https://github.com/ApooravSharma01)

Developed with Claude Code as an AI-assisted development partner.
