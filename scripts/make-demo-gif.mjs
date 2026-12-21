// Records a short GIF of one suite run from the dashboard: click Run, watch the result arrive.
// Start the showcase pack first (see README), then run:
//   node scripts/make-demo-gif.mjs http://127.0.0.1:5173
import { createWriteStream, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import GIFEncoder from "gif-encoder-2";
import { PNG } from "pngjs";

const base = process.argv[2] || "http://127.0.0.1:5173";
const out = resolve("docs/screenshots/run-demo.gif");
mkdirSync(resolve("docs/screenshots"), { recursive: true });

const WIDTH = 900;
const HEIGHT = 560;
const FRAME_MS = 250;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, colorScheme: "light", deviceScaleFactor: 1 });

const frames = [];
const snap = async () => frames.push(PNG.sync.read(await page.screenshot({ type: "png" })).data);

await page.goto(`${base}/#runs/suites`);
await page.waitForLoadState("networkidle");
await page.waitForTimeout(400);
await snap();
await snap();

await page.locator("tr", { hasText: "Checkout page: place an order" }).getByRole("button", { name: "Run" }).click();
for (let i = 0; i < 12; i += 1) {
  await page.waitForTimeout(FRAME_MS);
  await snap();
}
await page.waitForTimeout(600);
await snap();
await snap();
await browser.close();

const encoder = new GIFEncoder(WIDTH, HEIGHT, "neuquant", true, frames.length);
const stream = createWriteStream(out);
encoder.createReadStream().pipe(stream);
encoder.setDelay(FRAME_MS);
encoder.setRepeat(0);
encoder.start();
for (const frame of frames) encoder.addFrame(frame);
encoder.finish();
await new Promise((done) => stream.on("finish", done));
console.log(`Saved ${frames.length} frames to ${out}`);
