// Accessibility scan of every dashboard view (WCAG 2.0/2.1 A and AA rules), using the recorded showcase data.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const { entries } = JSON.parse(readFileSync(resolve("dashboard/src/demo/snapshot.json"), "utf8"));

const VIEWS = [
  { hash: "#release/summary" },
  { hash: "#runs/suites" },
  { hash: "#runs/history" },
  { hash: "#runs/performance" },
  { hash: "#changes/pull-requests" },
  { hash: "#changes/tickets" },
  { hash: "#coverage/catalog" },
  { hash: "#coverage/ask", before: async (page) => {
    await page.getByLabel("Question").fill("how long does a refund take");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await page.getByLabel("Answers").waitFor();
  } },
  { hash: "#environment" },
  { hash: "#overview/about" },
  { hash: "#overview/how" },
];

test.beforeEach(async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const json = (status, body) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (request.method() === "POST" && url.pathname === "/api/ask") {
      const question = JSON.parse(request.postData() || "{}").question;
      const recorded = entries[`POST /api/ask ${question}`];
      return recorded ? json(200, recorded) : json(400, { success: false, error: { code: "DEMO_QUESTION", message: "Not recorded" } });
    }
    const recorded = request.method() === "GET" ? entries[`GET ${url.pathname}`] : undefined;
    return recorded ? json(200, recorded) : json(404, { success: false, error: { code: "NOT_RECORDED", message: "Not recorded" } });
  });
});

for (const view of VIEWS) {
  test(`no accessibility violations on ${view.hash}`, async ({ page }) => {
    await page.goto(`/${view.hash}`);
    await page.waitForLoadState("networkidle");
    if (view.before) await view.before(page);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    // Each finding names the rule and the first few elements it fails on, so a failure says where to look.
    const findings = results.violations.flatMap((violation) => violation.nodes.slice(0, 3).map((node) => (
      `${violation.id} at ${node.target.join(" ")}: ${node.failureSummary?.split("\n").slice(-1)[0] ?? violation.help}`
    )));
    expect(findings).toEqual([]);
  });
}
