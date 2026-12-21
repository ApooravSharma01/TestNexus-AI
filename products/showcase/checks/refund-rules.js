// Checks the refund rules on every order: refunds never exceed the total, and line items add up to the total.
const base = (process.env.TARGET_BASE_URL || "http://127.0.0.1:4500").replace(/\/$/, "");
const list = await getJson("/orders");
for (const summary of list.orders) {
  const order = await getJson(`/orders/${summary.id}`);
  const lineTotal = order.items.reduce((sum, line) => sum + line.qty * line.price, 0);
  if (lineTotal !== order.total) fail(`order ${order.id}: line items add up to ${lineTotal}, total says ${order.total}`);
  if (order.refunded > order.total) fail(`order ${order.id}: refunded ${order.refunded} is more than the total ${order.total}`);
}
console.log(`OK refund rules hold for ${list.orders.length} orders`);

async function getJson(path) {
  const response = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) fail(`GET ${path} answered HTTP ${response.status}`);
  return response.json();
}

function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}
