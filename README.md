# TestNexus AI

### Unified QA Automation & Release Intelligence Platform

![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-Frontend-61DAFB?logo=react)
![Playwright](https://img.shields.io/badge/Playwright-Automation-2EAD33)
![SQLite](https://img.shields.io/badge/SQLite-Database-003B57?logo=sqlite)
![Tests](https://img.shields.io/badge/Automated%20Tests-128-blue)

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
| Release Intelligence | Assess release readiness using test suite results and QA sign-off information. |
| Automation Suite Runner | Execute, monitor, cancel, and manage registered automation suites. |
| PR Impact Analysis | Analyze Git changes, identify impacted files, recommend mapped regression suites, and highlight coverage gaps. |
| Ticket to QA | Transform acceptance criteria into structured test cases and manage validation and QA sign-off. |
| Product Knowledge Assistant | Retrieve relevant product information from integrated documentation using BM25 ranking and source references. |
| API Catalog | Explore and search product API endpoints using OpenAPI specifications. |
| API Chaining | Execute multi-step API testing workflows through scripted automation suites. |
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

The bundled Acme Store showcase demonstrates the platform's capabilities through an integrated sample product.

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