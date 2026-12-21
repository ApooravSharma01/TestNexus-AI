// Read-only demo: answers the dashboard's API calls from a recorded snapshot, so the static build works on any static host.
// Loaded only by the demo build (VITE_DEMO=true, see `npm run demo:build`). Every write is refused.
import snapshot from "./snapshot.json";

const READ_ONLY = {
  success: false,
  error: {
    code: "DEMO_READ_ONLY",
    message: "This is a read-only demo with recorded data. Clone the repository and run the dashboard locally to start runs.",
  },
};
const NOT_RECORDED = {
  success: false,
  error: { code: "NOT_RECORDED", message: "This answer is not in the recorded demo data." },
};

/** Pure lookup, so the behaviour can be checked without a browser. Returns { status, body }. */
export function answerRequest(method, path, search, rawBody) {
  const entries = snapshot.entries;
  const params = new URLSearchParams(search);

  if (method === "POST" && path === "/api/ask") {
    const question = JSON.parse(rawBody || "{}").question;
    const recorded = entries[`POST /api/ask ${question}`];
    return recorded ? { status: 200, body: recorded } : { status: 400, body: { success: false, error: { code: "DEMO_QUESTION", message: "In this read-only demo, Ask answers only the sample questions." } } };
  }
  if (method !== "GET") return { status: 403, body: READ_ONLY };

  let body = entries[`GET ${path}`];
  if (!body) return { status: 404, body: NOT_RECORDED };
  if (path === "/api/runs" && params.get("suite")) {
    body = { runs: body.runs.filter((run) => run.suiteId === params.get("suite")) };
  }
  if (path === "/api/catalog" && params.get("q")) {
    const q = params.get("q").toLowerCase();
    body = Object.fromEntries(Object.entries(body).map(([key, value]) => [
      key,
      Array.isArray(value) ? value.filter((item) => JSON.stringify(item).toLowerCase().includes(q)) : value,
    ]));
  }
  return { status: 200, body };
}

const realFetch = window.fetch.bind(window);

window.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === "string" ? input : input.url, window.location.href);
  if (!url.pathname.startsWith("/api/")) return realFetch(input, init);
  const method = (init.method || "GET").toUpperCase();
  const { status, body } = answerRequest(method, url.pathname, url.search, init.body);
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
};
