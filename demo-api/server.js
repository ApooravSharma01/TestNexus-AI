// A tiny demo target for the demo-api and showcase packs. Run it with `npm run demo-api`, then set TARGET_BASE_URL=http://127.0.0.1:4500.
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

const ITEMS = [
  { id: "1", name: "Notebook", price: 120 },
  { id: "2", name: "Pen", price: 15 },
  { id: "3", name: "Desk lamp", price: 780 },
];

// Orders hold their lines and the amount refunded so far. total must equal the sum of qty x price.
const ORDERS = [
  { id: "1001", status: "delivered", refunded: 0, lines: [{ sku: "1", qty: 2 }, { sku: "2", qty: 3 }] },
  { id: "1002", status: "shipped", refunded: 0, lines: [{ sku: "3", qty: 1 }, { sku: "1", qty: 1 }] },
  { id: "1003", status: "partly_refunded", refunded: 15, lines: [{ sku: "2", qty: 4 }] },
  { id: "1004", status: "cancelled", refunded: 0, lines: [{ sku: "3", qty: 1 }] },
];

const priceOf = (sku) => ITEMS.find((item) => item.id === sku)?.price ?? 0;

function orderSummary(order) {
  const total = order.lines.reduce((sum, line) => sum + line.qty * priceOf(line.sku), 0);
  return { id: order.id, status: order.status, total, refunded: order.refunded, itemCount: order.lines.length };
}

function orderDetail(order) {
  return {
    ...orderSummary(order),
    items: order.lines.map((line) => ({ sku: line.sku, name: ITEMS.find((item) => item.id === line.sku)?.name, qty: line.qty, price: priceOf(line.sku) })),
  };
}

export function createDemoApi() {
  return createServer((request, response) => {
    const url = new URL(request.url, "http://localhost");
    const send = (status, body) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(body));
    };
    if (request.method === "GET" && url.pathname === "/health") return send(200, { ok: true });
    if (request.method === "GET" && url.pathname === "/items") return send(200, { items: ITEMS });
    if (request.method === "GET" && url.pathname === "/orders") return send(200, { orders: ORDERS.map(orderSummary) });
    const itemMatch = url.pathname.match(/^\/items\/([^/]+)$/);
    if (request.method === "GET" && itemMatch) {
      const item = ITEMS.find((entry) => entry.id === itemMatch[1]);
      return item ? send(200, item) : send(404, { error: "Item not found" });
    }
    const orderMatch = url.pathname.match(/^\/orders\/([^/]+)$/);
    if (request.method === "GET" && orderMatch) {
      const order = ORDERS.find((entry) => entry.id === orderMatch[1]);
      return order ? send(200, orderDetail(order)) : send(404, { error: "Order not found" });
    }
    return send(404, { error: "Not found" });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.DEMO_API_PORT) || 4500;
  createDemoApi().listen(port, "127.0.0.1", () => console.log(`Demo API on http://127.0.0.1:${port}`));
}
