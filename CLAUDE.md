# TestNexus AI

A product-independent test runner and dashboard. The engine has no product knowledge. A product is a pack under `products/<id>/`, selected by `PRODUCT_PACK`.

## Rules
- Engine code (`src/`, `dashboard/src/`, `tests/unit/`) must not contain product names, hosts, endpoints, codes, or fixtures. Put them in a pack.
- Never commit secrets. Target credentials come from `.env` or CI secrets only.
- Never push without an explicit request.
- Suites run one at a time. The run history is local (`RUNS_DB`).

## Layout
- `src/app.js`: starts the API. `src/server/server.js`: HTTP routes.
- `src/suites/`: suite schema and the runner (`npm run <npmScript>`).
- `src/store/runs.js`: run history in SQLite.
- `src/products/`: pack loader.
- `dashboard/`: React app (Overview, Release, Runs, Changes, Coverage, Environment). `dashboard/src/demo/` is the read-only demo build.
- `products/`: packs. See `products/README.md`.

## Checks
- `npm test`: unit and integration tests, including every pack through the API and the independence check.
- `npm run pack -- check <id>`: loads a pack through the same validator the API uses.
- `npm run check`: syntax of `src/` and `tests/`.
- `npm run test:e2e`: browser tests of `demo-app/`.
- `npm run dashboard:build`: production build of the dashboard.
