// npm run playwright-grep -- <report.json> <out.txt>
// Writes the grep expression from an analysis report. An empty file means nothing was selected.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function main(argv = process.argv.slice(2)) {
  const [reportPath, outPath] = argv;
  if (!reportPath || !outPath) {
    console.error("Usage: npm run playwright-grep -- <report.json> <out.txt>");
    return 2;
  }
  try {
    const report = JSON.parse(readFileSync(resolve(reportPath), "utf8"));
    const grep = report.selectedTests.length ? report.grep : "";
    writeFileSync(resolve(outPath), grep);
    return 0;
  } catch (error) {
    console.error(error.message);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main();
}
