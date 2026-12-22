# Adding a product under test

TestNexus AI tests a product without knowing anything about it. A product is a **pack**: a folder under `products/<id>/`. The engine reads the active pack from `PRODUCT_PACK` in `.env`. With no pack set, the engine runs with no suites.

## What you provide
- Tests you can run from the command line. Each suite is an npm script in this repository's `package.json`. The test code can be a Playwright spec, a script, or anything else `npm run` can start.
- Target settings, if the tests call a live environment: `TARGET_BASE_URL` and a login. Put them in `.env` or your CI secret store. Credentials never go in a pack.

## Pack files

| File | Required | Contents |
|---|---|---|
| `profile.json` | yes | `id` (must match the folder name), `displayName` (up to 80 characters), `targetLabel` (up to 40 characters), optional `description`, optional `features` and `sources` |
| `suites.json` | no | A list of suites. Each has `id`, `label`, exactly one of `npmScript` or `command`, and optional `description`, `live` and `cwd` |

Features a pack can turn on, each in `features` with the source it needs in `sources`:
- `api-catalog`: `sources.openapi`, a .json OpenAPI 3.x file in the pack folder.
- `performance`: `sources.performance.endpoints`, relative paths. `GET` only unless `allowWrites` is true.
- `pr-analysis`: `sources.git`, with `provider: local-git` and `path` set to the name of an environment variable that holds the repository folder. Optional `sources.coverage` maps files to suites.
- `ask`: `sources.docs`, with `provider: markdown` and `dir` set to a folder in the pack.
- `ticket-qa`: `sources.tracker`, with `provider: file` and `file` set to a JSON list of tickets with acceptance criteria.

See `products/demo-api` for a complete example that turns on all five.

Any other key in `profile.json` is rejected, so an obsolete or misspelt field fails at startup. A pack is checked when the API starts. A broken pack stops the start and names the problem.

## Steps
1. Scaffold it: `npm run pack -- new <id> --features <features>`. It creates only the files those features need. Or copy `products/example` by hand.
2. Edit `profile.json`.
3. Add your tests as npm scripts in `package.json`, then list each one in `suites.json`. Suite ids are lowercase letters, digits and dashes, and unique.
4. Set the pack and target in `.env`:
   ```
   PRODUCT_PACK=<id>
   TARGET_BASE_URL=https://...
   ```
5. Check it:
   ```bash
   PRODUCT_PACK=<id> npm test
   PRODUCT_PACK=<id> npm run suite -- <suite-id>
   PRODUCT_PACK=<id> npm run dev:all
   ```

## Acceptance
- `npm test` passes with and without the pack loaded.
- Each suite runs with its `npmScript` and records a result in the Runs tab.
- Engine code under `src/` and `dashboard/src/` contains no product names, hosts or values.

## Packs in this repository
- `example`: template with one suite. Copy it to start a new pack.
- `demo-shop`: two browser suites on the bundled `demo-app/` page. No live target needed.
- `demo-api`: every feature on, against the bundled demo target (`npm run demo-api`).
- `showcase`: a fictional store with every feature on and realistic data (six suites, tickets, pull requests, load tests). See the README's showcase section.
