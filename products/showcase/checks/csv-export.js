// Checks GET /exports/orders.csv. The export is not built yet, so this check fails on purpose and shows how a failing suite looks.
const base = (process.env.TARGET_BASE_URL || "http://127.0.0.1:4500").replace(/\/$/, "");
const response = await fetch(`${base}/exports/orders.csv`, { signal: AbortSignal.timeout(5000) });
if (response.status !== 200) {
  console.error(`Expected HTTP 200 from /exports/orders.csv, got ${response.status}. The export is not built yet.`);
  process.exit(1);
}
const lines = (await response.text()).trim().split("\n");
console.log(`OK export has ${lines.length - 1} rows`);
