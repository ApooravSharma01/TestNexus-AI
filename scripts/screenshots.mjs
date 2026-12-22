// Captures the dashboard views for the README. Start the showcase pack first (see README), then run:
//   node scripts/screenshots.mjs http://127.0.0.1:5173
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";

const base = process.argv[2] || "http://127.0.0.1:5173";
const out = resolve("docs/screenshots");
mkdirSync(out, { recursive: true });

// Each view may act on the page first (for example to show an answer), so the screenshot shows real content.
const views = [
  ["release-summary", "#release/summary"],
  ["runs-suites", "#runs/suites"],
  ["runs-history", "#runs/history", async (page) => page.getByRole("tab", { name: "History" }).click()],
  ["runs-failure-output", "#runs/history", async (page) => page.getByRole("button", { name: "Orders export as CSV" }).first().click()],
  ["runs-performance", "#runs/performance", async (page) => page.getByRole("button", { name: /Show load test/ }).first().click()],
  ["environment", "#environment"],
  ["overview", "#overview/about"],
  ["overview-how", "#overview/how"],
  ["changes-pull-requests", "#changes/pull-requests", async (page) => page.getByRole("button", { name: /feature\/partial-refunds/ }).first().click()],
  ["changes-tickets", "#changes/tickets", async (page) => page.getByRole("button", { name: /SHOP-202/ }).click()],
  ["coverage-catalog", "#coverage/catalog"],
  ["coverage-ask", "#coverage/ask", async (page) => {
    await page.getByLabel("Question").fill("how long does a refund take");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await page.getByLabel("Answers").waitFor();
  }],
];

const browser = await chromium.launch();
for (const colorScheme of ["light", "dark"]) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 }, colorScheme, deviceScaleFactor: 1 });
  for (const [name, hash, act] of views) {
    await page.goto(`${base}/${hash}`);
    await page.waitForLoadState("networkidle");
    if (act) await act(page);
    await page.waitForTimeout(400);
    // The overview is long, so it is captured whole. Other views fit one screen.
    await page.screenshot({ path: resolve(out, `${name}-${colorScheme}.png`), fullPage: name === "overview" });
  }
  await page.close();
}
// A phone-width capture of the release view, to show that the layout adapts.
const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, colorScheme: "light", deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await mobile.goto(`${base}/#release/summary`);
await mobile.waitForLoadState("networkidle");
await mobile.waitForTimeout(400);
await mobile.screenshot({ path: resolve(out, "release-summary-mobile.png") });
await mobile.close();

await browser.close();
console.log(`Saved ${views.length * 2 + 1} screenshots to ${out}`);
