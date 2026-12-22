import { pathToFileURL } from "node:url";

import { env } from "./config/environment.js";
import { loadPackProfile } from "./products/load-pack.js";
import { markInterruptedRuns, openRunsDb } from "./store/runs.js";
import { markInterruptedPerfRuns } from "./store/perf-runs.js";
import { createApiServer } from "./server/server.js";
import { checkLocalHost } from "./features/local-model.js";
import { logger } from "./utils/logger.js";

/**
 * Starts the API on 127.0.0.1. The pack is loaded and validated before anything listens,
 * so a broken pack stops the start rather than a later request.
 */
export function startApplication({ port = env.apiPort, host = env.apiHost, token = env.apiToken, runsDb = env.runsDb, packId = env.productPack, targetBaseUrl = env.targetBaseUrl } = {}) {
  const loopback = ["127.0.0.1", "localhost", "::1"].includes(host);
  if (!loopback && !token) {
    throw new Error(`SUITE_API_HOST is ${host}, which is reachable from the network. Set API_TOKEN before exposing the API.`);
  }
  const pack = loadPackProfile(packId);
  const localModel = env.localModel ? { model: env.localModel, host: env.localModelHost, timeoutMs: env.localModelTimeoutMs } : null;
  if (localModel) checkLocalHost(localModel.host); // fails the start if the host is not on this machine
  const db = openRunsDb(runsDb);
  const interrupted = markInterruptedRuns(db) + markInterruptedPerfRuns(db);
  if (interrupted > 0) logger.warn("Marked runs left by a previous process as interrupted", { count: interrupted });
  const server = createApiServer({ db, pack, targetBaseUrl, apiToken: token, timeoutMs: env.suiteTimeoutMs, localModel });
  server.listen(port, host, () => {
    logger.info("API is ready", { url: `http://${host}:${port}`, auth: token ? "token" : "none (loopback only)", pack: pack.id, features: pack.features.join(",") || "none" });
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startApplication();
}
