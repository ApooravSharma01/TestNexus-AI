# Adding a product under test

TestNexus AI tests a product without knowing anything about it. A product is a **pack**: a folder under `products/<id>/`. The engine reads the active pack from `PRODUCT_PACK` in `.env`. With no pack set, the engine runs with no suites.

## What you provide
- Tests you can run from the command line. Each suite is an npm script in this repository's `package.json`. The test code can be a Playwright spec, a script, or anything else `npm run` can start.
- Target settings, if the tests call a live environment: `TARGET_BASE_URL` and a login. Put them in `.env` or your CI secret store. Credentials never go in a pack.

## Pack files

| File | Required | Contents |
|---|---|---|
| `profile.json` | yes | `id` (must match the folder name), `displayName` (up to 80 characters), `targetLabel` (up to 40 characters), optional `description`, optional `features` and `sources` |
| `suites.json` | no | A list of suites. Each has `id`, `label`, `npmScript`, and optional `description` and `live` |

Features a pack can turn on: `api-catalog` (needs `sources.openapi`, a .json OpenAPI 3.x file in the pack folder) and `performance` (needs `sources.performance.endpoints`; `GET` only unless `allowWrites` is true). See `products/demo-api` for a complete example.

Any other key in `profile.json` is rejected, so an obsolete or misspelt field fails at startup. A pack is checked when the API starts. A broken pack stops the start and names the problem.

## Steps
1. Copy `products/example` to `products/<id>`.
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
