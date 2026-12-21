// A tiny demo target for the demo-api pack. Run it with `npm run demo-api`, then set TARGET_BASE_URL=http://127.0.0.1:4500.
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

const ITEMS = [
  { id: "1", name: "Notebook", price: 120 },
  { id: "2", name: "Pen", price: 15 },
  { id: "3", name: "Desk lamp", price: 780 },
];

export function createDemoApi() {
  return createServer((request, response) => {
    const url = new URL(request.url, "http://localhost");
    const send = (status, body) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(body));
    };
    if (request.method === "GET" && url.pathname === "/health") return send(200, { ok: true });
    if (request.method === "GET" && url.pathname === "/items") return send(200, { items: ITEMS });
    const match = url.pathname.match(/^\/items\/([^/]+)$/);
    if (request.method === "GET" && match) {
      const item = ITEMS.find((entry) => entry.id === match[1]);
      return item ? send(200, item) : send(404, { error: "Item not found" });
    }
    return send(404, { error: "Not found" });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.DEMO_API_PORT) || 4500;
  createDemoApi().listen(port, "127.0.0.1", () => console.log(`Demo API on http://127.0.0.1:${port}`));
}
