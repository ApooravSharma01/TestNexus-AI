// Dashboard behaviour that needs no backend: the API is mocked per test.
import { expect, test } from "@playwright/test";

const PACK = { id: "demo", displayName: "Demo", targetLabel: "demo", features: ["ask"] };
const SUITE = { id: "smoke", label: "Smoke", description: "", live: false, run: "npm run test:smoke", running: false, lastRun: null };
const RUNNING = { id: "run-1", suiteId: "smoke", status: "running", startedAt: new Date().toISOString(), durationMs: null };

function mockApi(page, { suites = [SUITE], runs = [], onRequest } = {}) {
  return page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (onRequest) onRequest(request);
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/api/pack") return json(PACK);
    if (path === "/api/env") return json({ packId: "demo", targetVariables: {}, nodeVersion: "v22" });
    if (path === "/api/suites") return json({ suites, activeRunId: runs.find((r) => r.status === "running")?.id ?? null });
    if (path === "/api/runs") return json({ runs });
    if (path === "/api/tickets") return json({ tickets: [] });
    if (path.endsWith("/cancel")) return json({ runId: "run-1", status: "cancelling" }, 202);
    if (path.endsWith("/run")) return json({ success: false, error: { code: "RUN_IN_PROGRESS", message: "Another run is in progress. Wait for it to finish or cancel it." } }, 409);
    return json({ success: false, error: { code: "NOT_FOUND", message: "Not found" } }, 404);
  });
}

test("a running suite shows a banner and can be cancelled", async ({ page }) => {
  let cancelled = false;
  await mockApi(page, {
    suites: [{ ...SUITE, running: true }],
    runs: [RUNNING],
    onRequest: (request) => {
      if (request.method() === "POST" && request.url().includes("/cancel")) cancelled = true;
    },
  });
  await page.goto("/#runs/suites");
  await expect(page.getByRole("status").filter({ hasText: "Running" }).first()).toBeVisible();
  await page.getByRole("button", { name: "Cancel run" }).click();
  await expect.poll(() => cancelled).toBe(true);
});

test("a refused run shows the reason as an alert", async ({ page }) => {
  await mockApi(page);
  await page.goto("/#runs/suites");
  await page.getByRole("button", { name: "Run Smoke" }).click();
  await expect(page.getByRole("alert")).toContainText("Another run is in progress");
});

test("when the API is down the dashboard says so", async ({ page }) => {
  await page.route("**/api/**", (route) => route.abort());
  await page.goto("/#runs/suites");
  await expect(page.getByText("API not reachable").first()).toBeVisible();
});

test("the Ask view is only offered when the pack enables it", async ({ page }) => {
  await mockApi(page);
  await page.goto("/#coverage/ask");
  await expect(page.getByRole("heading", { name: "Ask the docs" })).toBeVisible();
});
