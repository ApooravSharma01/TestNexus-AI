# TestNexus AI

### A product-independent QA engine for test automation, change impact and release decisions

![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-Dashboard-61DAFB?logo=react)
![Playwright](https://img.shields.io/badge/Playwright-Browser%20tests-2EAD33)
![SQLite](https://img.shields.io/badge/SQLite-Run%20history-003B57?logo=sqlite)
![Tests](https://img.shields.io/badge/Automated%20tests-160-blue)

## The problem, as a QA manager sees it

Three questions come up before every release, and most teams answer them from memory:

1. **Which tests does this change need?** Running everything takes hours. Running a guess lets bugs escape.
2. **Did the tests really prove something?** A green run does not show that the data is right, or that the run is recent.
3. **Can we release?** The answer depends on who is asked, and on results that may be days old.

TestNexus AI answers all three from stored evidence. It runs a product's Playwright and API suites, records every run, selects tests for a pull request, tracks ticket sign-off and load-test results, and combines them into one verdict: **ready**, **conditional** or **not ready**. The verdict is computed by rules, not by an AI model.

The engine has no product knowledge. A product is added as a **pack**: a folder under `products/` that lists its suites, features and sources.

![Core features on the overview page: what each one does, its status and the tests that cover it](docs/screenshots/overview-core-features.png)

*The overview page of the dashboard. Each core feature shows whether the pack turns it on, the API route it works through, and the tests that cover it.*

> **Status: working prototype.** It runs end to end on a local machine. Its first real integration is an open-source order management system (OpenOMS), which is kept outside this repository. See [Limitations and known risks](#limitations-and-known-risks).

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

- **Dashboard.** Shows the release verdict, runs, changes, coverage and the environment. It only shows an area when the pack turns on its feature.
- **REST API.** Serves the dashboard and CI. It refuses to listen on a network address without `API_TOKEN`.
- **QA engine.** Runs suites, analyses changes, records results and computes the verdict. It contains no product names, hosts or fixtures.
- **Product pack.** Declares the suites, features, coverage rules and sources for one product.
- **Run history.** Every run, load test, review and ticket result is stored locally, so each verdict can be traced to its evidence.

---

## Core features

Each feature lists the problem it solves, what it does, the decision it supports, and where it is tested.

### 1. Release verdict

- **Problem it solves:** the release decision depends on who is asked, and on stale results.
- **What it does:** combines four gates from stored results: suites, ticket sign-off, load tests and change coverage. A gate exists only when its feature is on.
- **Decision it supports:** *ready* when every applicable gate passes; *conditional* when a suite has never run, a ticket is open, or a change is only partly covered; *not ready* when a gate fails.
- **Freshness rule:** a result older than 24 hours is not counted as proof of the current release.
- **CI:** `GET /api/release` returns the same verdict as JSON, so the dashboard and the pipeline cannot disagree.
- **Tested in:** `tests/unit/release-verdict.test.js`, `tests/integration/packs.test.js`.

### 2. Suite runs

- **Problem it solves:** a shared test environment gets hit by overlapping runs, and failures get lost in terminal output.
- **What it does:** runs any suite listed in the pack's `suites.json`, one at a time. Each run is stored when it starts and completed when it finishes, with its exit code and the last 20,000 characters of output. A run can be cancelled, and it is recorded as cancelled, not failed. A run left running by a crashed process is marked interrupted.
- **Decision it supports:** whether the last run of each suite passed, and why it failed.
- **Works through:** `POST /api/suites/:id/run`.
- **Tested in:** `tests/unit/suite-runner.test.js`, `tests/unit/runs-store.test.js`.

### 3. Pull request analysis

- **Problem it solves:** a pull request changes files that no one checked against the test suites.
- **What it does:** compares two branches of the product's repository, read-only, and matches each changed file to the pack's coverage rules by glob (`**` crosses folders, `*` stays in one folder). The verdict is *covered*, *partly covered* or *uncovered*.
- **Decision it supports:** which suites to run for this change, and which changed files no suite proves.
- **Safety rule:** a changed file that no rule maps never causes a silent skip. If the pack sets a `fallbackGrep`, that grep is selected. If it does not, the analysis reports an error. None of the bundled packs sets a fallback.
- **Works through:** `POST /api/pr/reviews`.
- **Tested in:** `tests/unit/pr-analysis.test.js`, `tests/unit/git-local.test.js`, `tests/unit/features-api.test.js`.

### 4. Ticket to QA

- **Problem it solves:** acceptance criteria turn into test cases late, and sign-off is decided by memory.
- **What it does:** turns each acceptance criterion into a test case. Each case starts as *not run*. A person records pass, fail or blocked for each case, with a note.
- **Decision it supports:** a ticket is ready for sign-off only when every one of its cases has passed. Sign-off itself is a human decision: the engine records it and does not make it.
- **Works through:** `POST /api/tickets/:key/cases/:position`.
- **Tested in:** `tests/unit/ticket-qa.test.js`, `tests/integration/packs.test.js`.

### 5. Ask the docs

- **Problem it solves:** answers about a product's behaviour are buried in long documents, and the answer's source is hard to check.
- **What it does:** ranks the sections of the pack's documents against a question using BM25, and returns the best matches, each cited by file and heading. An optional local model on this machine (no API key) can write a short answer from those sections. If the model is missing or fails, the sections are still returned, and the view says why.
- **Decision it supports:** whether the documented behaviour matches what a test checks. Answers are only as good as the documents in the pack.
- **Works through:** `POST /api/ask`.
- **Tested in:** `tests/unit/docs-ask.test.js`, `tests/unit/local-model.test.js`.

### 6. API catalog

- **Problem it solves:** nobody can say which API operations exist, or which of them are tested.
- **What it does:** lists the operations in the pack's OpenAPI 3.x file, sorted by path and method, with their details, and can filter them.
- **Decision it supports:** which endpoints need a test. The catalog shows what exists, not what is tested, so check it against the suites.
- **Tested in:** `tests/unit/api-features.test.js`.

### 7. Performance testing

- **Problem it solves:** a slowdown ships unnoticed, because no one keeps a baseline.
- **What it does:** sends concurrent requests to the endpoints the pack lists, with 1 to 20 users for 1 to 60 seconds, and reports p50, p95 and p99 latency with the error rate per endpoint. Read-only endpoints are used unless the pack allows writes. A load test and a suite share one lock, so they never run together.
- **Decision it supports:** whether the latest load test has failed requests, which feeds the release verdict.
- **Works through:** `POST /api/performance/runs`.
- **Tested in:** `tests/unit/perf-load.test.js`, `tests/unit/api-features.test.js`.

### 8. Run history

- **Problem it solves:** a verdict cannot be defended if the evidence behind it is gone.
- **What it does:** keeps every run in a local SQLite database (`RUNS_DB`), newest first, filterable by suite.
- **Decision it supports:** an audit trail for every release decision.

---

## The four screenshots: a real product under test

The screenshots below come from the OpenOMS integration. They show the agent working against a real open-source order management system, running on a staging environment. Values that identify the environment or its data are masked with `*****`.

Some labels in them, such as **Live proofs**, **Order journey**, **Stuck orders** and the **Jira linked** status, belong to that integration build. They are not in the bundled sample packs in this repository.

### Pull request analysis

![Pull request analysis against the integration](docs/readme-assets/1-PR-analysis.png)

The **Changes → Pull request** view for a closed pull request, with masked number, title and file count.

- **Verdict:** "Not proven yet" in red. It states how many changed APIs are proven on staging and what the next step is.
- **Changed APIs:** each changed endpoint with its method and masked path, tagged "Proof before change".
- **Actions:** copy a go/no-go summary, or download the decision as a Word document.
- **Analyse another PR:** takes a pull request number.

### Ticket to QA

![Ticket to QA against the integration](docs/readme-assets/2-Ticket-to-QA.png)

The **Changes → Ticket to QA** view, with a masked ticket list.

- **Ticket input:** accepts a Jira key or link, a GitHub pull request link, or the ticket text.
- **Open tickets:** a row of masked ticket keys.
- **Live activity:** a streaming feed of ticket updates.
- **Local model badge:** shows whether the optional local model is ready.

### Ask

![Ask against the integration](docs/readme-assets/3-Ask-OMS.png)

The **Coverage → Ask** view.

- **Question box:** a single question, with a shortcut to ask from any tab.
- **Example questions:** grouped into learning a flow, checking a risk and looking up a record.
- **Knowledge base panel:** the number of sources and passages, and the search accuracy.

In this integration, Ask answers over a knowledge base of tickets and product areas. The bundled packs answer from their own documents only.

### Performance probe

![Performance probe against the integration](docs/readme-assets/4-Performance-probe.png)

The **Runs → Performance** view for the OMS API.

- **Summary tiles:** need action, no working input, within budget and runs kept. Values are masked.
- **"Not counted as slow"** note: a run with no working input is not judged slow. The input has to be fixed first.
- **OMS API health table:** each API with its status, budget, change against baseline, error count, last run and next step. Filters show only the APIs that need action.
- **Run button:** starts the OMS read suite.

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
PRODUCT_PACK=showcase npm run dev:all
```

- Dashboard: http://localhost:5173
- API: http://localhost:4000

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
