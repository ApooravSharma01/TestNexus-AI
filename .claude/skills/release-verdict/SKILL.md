---
name: release-verdict
description: Read TestNexus AI's release verdict (ready, conditional or not-ready) and explain each gate. Use when asked whether a build or release is ready, or why a gate fails.
---

# Release verdict

TestNexus AI computes one verdict from stored results. It never starts a suite, a load test or a repository diff.

1. Make sure the API is running: `npm run dev:all` (or `npm start`). Set `API_TOKEN` and send `Authorization: Bearer <token>` if the API is not on loopback.
2. Read the verdict: `curl -s http://127.0.0.1:4000/api/release` (use the port in `SUITE_API_PORT`).
3. Report `state`, then `summary`, then each gate's `label`, `status` and `detail`.
   - `pass`: the gate is satisfied by its latest result.
   - `check`: not proven yet (no run, no sign-off, or a partly covered change). Say what is missing.
   - `fail`: a result says the release is blocked. Say which suite, ticket or request.
4. Do not mark a release ready unless `state` is `ready`. If a gate is `check` because a result is missing, run that check first (for example `npm run suite -- <suite-id>`), then read the verdict again.

Gates depend on the pack's features: `suites` always; `tickets` with `ticket-qa`; `performance` with `performance`; `changes` with `pr-analysis`.
