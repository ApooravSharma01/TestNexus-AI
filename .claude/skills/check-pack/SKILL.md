---
name: check-pack
description: Check that a TestNexus AI pack loads, its suites run, and its features answer. Use after changing a pack, or when a pack fails to start.
---

# Check a pack

1. `npm run pack -- check <id>`. Fix the first problem it names. Common ones: an unknown key in `profile.json`, a source file that is missing or outside the pack folder, a suite with both `npmScript` and `command`.
2. Run each suite once: `PRODUCT_PACK=<id> npm run suite -- <suite-id>`. Exit code 0 means passed. The run is recorded in the same history as the dashboard.
3. Confirm the features the pack turns on answer, and the ones it does not turn on say `FEATURE_DISABLED`:
   - `curl -s -X POST http://127.0.0.1:4000/api/ask -H 'content-type: application/json' -d '{"question":"<a real question>"}'`
   - `curl -s http://127.0.0.1:4000/api/release`
4. Before saying the pack is ready, all three must succeed: the check, the suites, and the features it turns on.
