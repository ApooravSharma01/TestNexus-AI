---
name: add-product-pack
description: Add a new product under test to TestNexus AI as a pack, without changing the engine. Use when the user wants to connect a product, API or document set to the engine.
---

# Add a product pack

A product is a folder under `products/<id>/`. The engine stays the same.

1. Choose an id: lowercase letters, digits and dashes.
2. Choose the features the product needs: `api-catalog`, `performance`, `pr-analysis`, `ask`, `ticket-qa`. Each feature needs its source (see `products/README.md`).
3. Scaffold it: `npm run pack -- new <id> --features <comma-separated features>`. This creates only the files those features need, and refuses to overwrite an existing folder.
4. Replace the starter files with the product's own: its suites (an npm script or a command), its documents, its OpenAPI file, its tickets, its coverage map.
5. Check it: `npm run pack -- check <id>`. It loads the pack through the same validator the API uses.
6. Run its suites: `PRODUCT_PACK=<id> npm run suite -- <suite-id>`, or start the dashboard with `PRODUCT_PACK=<id> npm run dev:all`.

Never put credentials in a pack. Target settings go in `.env` or CI secrets, and a pack names only the environment variable that holds a value.
