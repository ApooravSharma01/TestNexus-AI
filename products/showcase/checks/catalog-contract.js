// Checks the shape of GET /items. Exits 0 when every item has an id, a name and a positive price.
const base = (process.env.TARGET_BASE_URL || "http://127.0.0.1:4500").replace(/\/$/, "");
const response = await fetch(`${base}/items`, { signal: AbortSignal.timeout(5000) });
if (!response.ok) fail(`GET /items answered HTTP ${response.status}`);
const body = await response.json();
if (!Array.isArray(body.items) || body.items.length === 0) fail("GET /items has no items array");
body.items.forEach((item, index) => {
  if (typeof item.id !== "string") fail(`item ${index} has no string id`);
  if (typeof item.name !== "string" || item.name === "") fail(`item ${item.id} has no name`);
  if (typeof item.price !== "number" || item.price <= 0) fail(`item ${item.id} has no positive price`);
});
console.log(`OK ${body.items.length} items have id, name and price`);

function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}
