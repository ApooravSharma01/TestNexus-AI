// Captures the dashboard views for the README. Start the demo API pack first (see README), then run:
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
  ["changes-pull-requests", "#changes/pull-requests", async (page) => page.getByRole("button", { name: /main → feature/ }).first().click()],
  ["changes-tickets", "#changes/tickets", async (page) => page.getByRole("button", { name: /SHOP-101/ }).click()],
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
    await page.screenshot({ path: resolve(out, `${name}-${colorScheme}.png`) });
  }
  await page.close();
}
await browser.close();
console.log(`Saved ${views.length * 2} screenshots to ${out}`);
