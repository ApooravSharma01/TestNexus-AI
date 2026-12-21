// The demo-api suite: checks that the demo target answers its health endpoint. Exits 0 when it does.
const base = (process.env.TARGET_BASE_URL || "http://127.0.0.1:4500").replace(/\/$/, "");
const response = await fetch(`${base}/health`, { signal: AbortSignal.timeout(5000) }).catch((error) => {
  console.error(`No answer from ${base}/health: ${error.message}`);
  process.exit(1);
});
const body = await response.json().catch(() => null);
if (!response.ok || !body?.ok) {
  console.error(`Unexpected answer: HTTP ${response.status}`);
  process.exit(1);
}
console.log(`OK ${base}/health`);
