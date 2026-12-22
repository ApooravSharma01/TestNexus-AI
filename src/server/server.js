import { createServer as createHttpServer } from "node:http";
import { timingSafeEqual } from "node:crypto";

import { AppError } from "../utils/app-error.js";
import { logger } from "../utils/logger.js";
import { loadSuites } from "../suites/suite-registry.js";
import { runSuite as defaultRunSuite } from "../suites/runner.js";
import { checkCoverage } from "../features/pr-analysis.js";
import { sendJson } from "./http.js";
import { handleSystem } from "./routes/system.js";
import { handleSuites } from "./routes/suites.js";
import { handlePerformance } from "./routes/performance.js";
import { handleCatalog } from "./routes/catalog.js";
import { handleChanges } from "./routes/changes.js";
import { handleAsk } from "./routes/ask.js";
import { handleTickets } from "./routes/tickets.js";
import { handleRelease } from "./routes/release.js";
import { readFileSync } from "node:fs";

const ROUTES = [handleSystem, handleRelease, handleSuites, handleCatalog, handlePerformance, handleChanges, handleAsk, handleTickets];

/** The one run in progress, shared by suites and load tests, because both use the same target. */
function createLock() {
  const lock = {
    current: null,
    /** Marks a run as in progress. Returns the function that releases it. */
    claim(kind, runId, cancel, suiteId = null) {
      lock.current = { kind, runId, suiteId, cancel };
      return () => {
        if (lock.current?.runId === runId) lock.current = null;
      };
    },
  };
  return lock;
}

function tokenMatches(given, expected) {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * The engine's HTTP API. Each feature has its own route module; this file wires them together.
 * Options: `pack` (validated), `targetBaseUrl`, `apiToken` (when set, every /api route except health needs it),
 * `runSuite`, `loadSuiteList`, `fetchImpl` and `timeoutMs` (replaceable in tests).
 */
export function createApiServer({ db, pack, targetBaseUrl = "", apiToken = "", runSuite = defaultRunSuite, loadSuiteList = loadSuites, timeoutMs, fetchImpl, localModel = null } = {}) {
  if (!db || !pack) throw new Error("createApiServer needs db and pack");

  const ctx = {
    db,
    pack,
    targetBaseUrl,
    timeoutMs,
    fetchImpl,
    localModel,
    runSuite,
    loadSuiteList,
    features: new Set(pack.features || []),
    lock: createLock(),
    catalogCache: null,
    requireFeature(name) {
      if (!ctx.features.has(name)) throw new AppError(`The "${name}" feature is not enabled for this product pack`, 404, "FEATURE_DISABLED");
    },
    loadCoverage() {
      if (!pack.sourceFiles.coverage) return [];
      try {
        return checkCoverage(JSON.parse(readFileSync(pack.sourceFiles.coverage, "utf8")));
      } catch (error) {
        throw new AppError(`coverage.json is not valid: ${error.message}`, 500, "COVERAGE_INVALID");
      }
    },
  };

  function authorised(request, url) {
    if (!apiToken || !url.pathname.startsWith("/api/") || url.pathname === "/api/health") return true;
    const header = request.headers.authorization || "";
    return header.startsWith("Bearer ") && tokenMatches(header.slice(7), apiToken);
  }

  return createHttpServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://localhost");
      if (!authorised(request, url)) throw new AppError("Sign in with the API token (Authorization: Bearer …)", 401, "UNAUTHORIZED");
      for (const route of ROUTES) {
        if (await route(ctx, request, response, url)) return;
      }
      throw new AppError("Not found", 404, "NOT_FOUND");
    } catch (error) {
      const known = error instanceof AppError;
      if (!known) logger.error("Request failed", { message: error.message });
      sendJson(response, known ? error.statusCode : 500, {
        success: false,
        error: { code: known ? error.code : "INTERNAL_ERROR", message: known ? error.message : "Unexpected error" },
      });
    }
  });
}
