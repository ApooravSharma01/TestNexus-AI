// Records what the dashboard shows for the showcase pack into dashboard/src/demo/snapshot.json.
// The read-only demo build answers its API calls from this file. Start the showcase API first, then run:
//   node scripts/export-demo-snapshot.mjs http://127.0.0.1:4000
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, resolve } from "node:path";

const base = (process.argv[2] || "http://127.0.0.1:4000").replace(/\/$/, "");
const out = resolve("dashboard/src/demo/snapshot.json");
const ASK_QUESTIONS = ["how long does a refund take", "can a customer return an item", "when does a parcel ship"];

const store = {};

async function get(path, key = path) {
  const res = await fetch(`${base}${path}`);
  if (!res.ok) throw new Error(`GET ${path} answered ${res.status}. Is the showcase API running?`);
  const body = await res.json();
  store[`GET ${key}`] = body;
  return body;
}

await get("/api/pack");
await get("/api/env");
await get("/api/health");
await get("/api/suites");
const runs = await get("/api/runs?limit=200", "/api/runs");
for (const run of runs.runs) await get(`/api/runs/${run.id}`);
const perf = await get("/api/performance/runs?limit=50", "/api/performance/runs");
for (const run of perf.runs) await get(`/api/performance/runs/${run.id}`);
const reviews = await get("/api/pr/reviews", "/api/pr/reviews");
for (const review of reviews.reviews) await get(`/api/pr/reviews/${review.id}`);
const tickets = await get("/api/tickets", "/api/tickets");
for (const ticket of tickets.tickets) await get(`/api/tickets/${ticket.key}`);
await get("/api/catalog", "/api/catalog");
await get("/api/release", "/api/release");
await get("/api/packs", "/api/packs");

for (const question of ASK_QUESTIONS) {
  const res = await fetch(`${base}/api/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });
  if (!res.ok) throw new Error(`Ask "${question}" answered ${res.status}`);
  store[`POST /api/ask ${question}`] = await res.json();
}

// Keep the recording free of this machine's paths before it is written.
const home = homedir();
const text = JSON.stringify({ generatedFrom: "showcase pack", entries: store }, null, 2)
  .split(home).join("~")
  .split(tmpdir()).join("<tmp>");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${text}\n`);
console.log(`Wrote ${Object.keys(store).length} recorded responses to ${out}`);
