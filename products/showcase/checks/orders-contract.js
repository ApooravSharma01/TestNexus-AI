// Checks the shape of GET /orders and GET /orders/:id. Exits 0 when both match the agreed fields.
const base = (process.env.TARGET_BASE_URL || "http://127.0.0.1:4500").replace(/\/$/, "");
const list = await getJson("/orders");
if (!Array.isArray(list.orders) || list.orders.length === 0) fail("GET /orders has no orders array");
for (const order of list.orders) {
  if (typeof order.id !== "string") fail("an order has no string id");
  if (typeof order.status !== "string") fail(`order ${order.id} has no status`);
  if (typeof order.total !== "number") fail(`order ${order.id} has no numeric total`);
  if (typeof order.refunded !== "number") fail(`order ${order.id} has no numeric refunded amount`);
}
const detail = await getJson(`/orders/${list.orders[0].id}`);
if (!Array.isArray(detail.items) || detail.items.length === 0) fail(`order ${detail.id} has no items array`);
for (const line of detail.items) {
  if (typeof line.sku !== "string" || typeof line.qty !== "number" || typeof line.price !== "number") {
    fail(`order ${detail.id} has a line without sku, qty or price`);
  }
}
console.log(`OK ${list.orders.length} orders and the detail of order ${detail.id}`);

async function getJson(path) {
  const response = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) fail(`GET ${path} answered HTTP ${response.status}`);
  return response.json();
}

function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}
