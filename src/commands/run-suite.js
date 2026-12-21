import { pathToFileURL } from "node:url";

import { env } from "../config/environment.js";
import { openRunsDb, finishRun, startRun } from "../store/runs.js";
import { loadSuites } from "../suites/suite-registry.js";
import { runSuite } from "../suites/runner.js";
import { handleError } from "../utils/error-handler.js";

/** npm run suite -- <suite-id>: runs one suite from the active pack and records it. */
export async function main(argv = process.argv.slice(2)) {
  const suiteId = argv[0];
  if (!suiteId) {
    console.error("Usage: npm run suite -- <suite-id>");
    return 2;
  }
  const suite = (await loadSuites()).find((item) => item.id === suiteId);
  if (!suite) {
    console.error(`No suite "${suiteId}" in the active pack (PRODUCT_PACK=${env.productPack || "none"}).`);
    return 2;
  }
  const db = openRunsDb(env.runsDb);
  const runId = startRun(db, suite.id);
  const result = await runSuite(suite, { timeoutMs: env.suiteTimeoutMs }).promise;
  finishRun(db, runId, result);
  console.log(`${suite.label}: ${result.status} (exit ${result.exitCode ?? "n/a"}, ${Math.round(result.durationMs / 1000)} s)`);
  return result.status === "passed" ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then((code) => {
    process.exitCode = code;
  }, (error) => {
    handleError(error);
    process.exitCode = 1;
  });
}
