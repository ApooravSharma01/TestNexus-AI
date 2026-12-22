# TestNexus AI

### Unified QA Automation & Release Intelligence Platform

![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-Frontend-61DAFB?logo=react)
![Playwright](https://img.shields.io/badge/Playwright-Automation-2EAD33)
![SQLite](https://img.shields.io/badge/SQLite-Database-003B57?logo=sqlite)
![Tests](https://img.shields.io/badge/Automated%20Tests-158-blue)

## Overview

TestNexus AI is a functional prototype of a unified QA automation and release intelligence platform designed to simplify and centralize software testing workflows.

The platform brings automated test execution, regression impact analysis, API discovery, performance testing, product knowledge retrieval, and release readiness into a single workspace.

Its modular, product-independent architecture enables the integration of different Products Under Test (PUTs) without modifying the core automation engine.

## Dashboard Preview

![TestNexus AI Dashboard](docs/screenshots/overview-readme.png)

## Key Highlights

- Centralized QA automation and release management.
- Product-independent and reusable architecture.
- Change-based regression test recommendations.
- Integrated API and functional testing workflows.
- Product-specific knowledge retrieval.
- Performance analysis and monitoring.
- Persistent test execution history.
- Configuration-driven product integration.

## Core Features

| Feature | Description |
|---|---|
| Release Intelligence | Release gates from stored results: suite runs, ticket sign-off, load tests and change coverage. The verdict is ready, conditional or not ready, and CI reads the same answer from `GET /api/release`. |
| Automation Suite Runner | Execute, monitor, cancel, and manage registered automation suites. |
| PR Impact Analysis | Analyze Git changes, identify impacted files, recommend mapped regression suites, and highlight coverage gaps. |
| Ticket to QA | Transform acceptance criteria into structured test cases and manage validation and QA sign-off. |
| Product Knowledge Assistant | Retrieves the document sections that answer a question, ranked with BM25 and cited by file and heading. An optional local model, with no API key and running on this machine, writes a short answer from those sections. |
| API Catalog | Explore and search product API endpoints using OpenAPI specifications. |
| API Chaining | Multi-step API checks written as scripts in a pack, where each step uses the previous answer. There is no visual chain builder yet. |
| Performance Testing | Execute concurrent load tests and analyze response times, latency percentiles, and error rates. |
| Execution History | Track historical test runs, execution duration, outcomes, and failure logs. |
| Product Integration | Integrate different Products Under Test through configurable product packs. |

## Product Under Test Integration

TestNexus AI separates product-specific configurations from its core automation engine.

Each product pack defines its own:

- Automated test suites
- API specifications and contracts
- Product documentation
- Tickets and acceptance criteria
- Regression coverage mappings
- Performance testing endpoints
- Target environment configurations

The bundled Acme Store showcase demonstrates the platform's capabilities through an integrated sample product. Four more packs ship with the repository: `demo-shop` and `demo-api` (browser and API checks), `handbook` (an employee handbook with only the Ask feature), and `example` (a template).

### Add a product in three commands

```bash
npm run pack -- new my-product --features ask,ticket-qa   # creates products/my-product with only the files those features need
npm run pack -- check my-product                           # loads it through the same validator the API uses
PRODUCT_PACK=my-product npm run dev:all                    # the dashboard shows only the features the pack turns on
```

The engine is tested for independence. `tests/integration/independence.test.js` fails if any pack's name appears in engine code, and `tests/integration/packs.test.js` checks that every pack's features answer exactly when the pack turns them on.

### Test selection for pull requests (CI)

`npm run analyze` reads a GitHub pull request's changed files (read-only, with `GITHUB_TOKEN`), matches them to the pack's coverage rules, and writes the Playwright grep expression to run. `npm run playwright-grep` turns that report into the grep string. A changed file that no rule maps selects the pack's `fallbackGrep` instead of skipping, so a gap in the rules can never skip tests silently.

```bash
npm run analyze -- --project <pack> --repo <owner/name> --pr <number> --out reports/selection.json --markdown reports/selection.md
npm run playwright-grep -- reports/selection.json reports/grep.txt
```

An external order-management project's CI workflow uses these two commands. Its pack is kept outside this repository. Limits: the selection works at the level of tags (`@smoke`, `@regression`), not single test titles; and the pack must be readable by the CI job, which means it has to live in a repository the job checks out.

## System Architecture

```mermaid
flowchart TD
    A[React Dashboard] --> B[REST API Layer]
    B --> C[Core QA Automation Engine]
    D[Product Integration Pack] --> C

    C --> E[Automation Suite Runner]
    C --> F[PR Impact Analysis]
    C --> G[Product Knowledge Assistant]
    C --> H[Ticket to QA]
    C --> I[Performance Testing]
    C --> J[API Catalog]

    E --> K[Product Under Test]
    I --> K
    C --> L[(SQLite Database)]
```

The architecture ensures clear separation between the user interface, core automation services, product configurations, and persistent storage.

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, CSS |
| Backend | Node.js, REST APIs |
| Database | SQLite |
| Test Automation | Playwright |
| Unit Testing | Node.js Test Runner |
| API Contracts | OpenAPI 3.x |
| Source Code Analysis | Git |
| Knowledge Retrieval | BM25 |
| CI/CD | GitHub Actions, Jenkins |
| Architecture | Modular Product-Pack Architecture |

## Testing & Validation

| Test Category | Automated Tests |
|---|---:|
| Unit & API Tests | 108 |
| End-to-End Tests | 4 |
| Dashboard & Accessibility Tests | 16 |
| **Total** | **128** |

- Unit and API testing verified.
- Browser end-to-end testing verified.
- Production dashboard build verified.
- Read-only demo build verified.
- Source-code syntax validation completed.

## Getting Started

### Prerequisites

- Node.js 22+
- npm
- Git

### Installation

```bash
git clone https://github.com/ApooravSharma01/TestNexus-AI.git
cd TestNexus-AI

npm ci
npm --prefix dashboard ci
npx playwright install chromium
```

### Launch the Platform

```bash
PRODUCT_PACK=demo-shop npm run dev:all
```

Dashboard: http://localhost:5173

Backend API: http://localhost:4000

### Optional: a local model for Ask

Ask works without any model. To have a local model write a short answer from the matching sections, install [Ollama](https://ollama.com), pull a model, and set `LOCAL_MODEL`:

```bash
ollama pull qwen2.5:7b-instruct
LOCAL_MODEL=qwen2.5:7b-instruct PRODUCT_PACK=showcase npm run dev:all
```

No API key is used. The model host must be on this machine (`LOCAL_MODEL_HOST`, default `http://127.0.0.1:11434`). The API refuses to start if the host is anywhere else. If the model is missing or fails, Ask still returns the sections and says why.

### Launch the Integrated Product Showcase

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

The showcase includes passing and intentionally failing suites to demonstrate execution monitoring and failure reporting.

### Run Automated Tests

```bash
npm run test:all
```

| Command | What it checks |
|---|---|
| `npm test` | 138 unit and integration tests: the engine, every bundled pack through the API, the release verdict, and independence |
| `npm run test:dashboard` | 16 browser tests of the dashboard with the API mocked, including an accessibility scan of every view |
| `npm run test:e2e` | Browser tests of the demo page |

## Project Structure

```text
TestNexus-AI/
├── dashboard/       # React dashboard
├── src/             # Core QA automation engine
│   ├── server/      # REST API layer
│   ├── features/    # QA intelligence features
│   ├── suites/      # Automation execution
│   ├── sources/     # Product data sources
│   ├── store/       # Persistent storage
│   ├── catalog/     # API catalog
│   └── perf/        # Performance testing
├── .claude/skills/  # Claude Code skills: release verdict, add a product pack, check a pack
├── products/        # Product integration packs
├── tests/           # Automated test coverage
├── demo-api/        # Sample product API
├── demo-app/        # Sample product application
├── scripts/         # Development utilities
└── docs/            # Technical documentation
```

## Developer

**Apoorav Sharma**

[GitHub Profile](https://github.com/ApooravSharma01)

Developed with Claude Code as an AI-assisted development partner.

---

**TestNexus AI — Unified Automation. Intelligent Testing Workflows. Release Confidence.**