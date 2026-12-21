import { AppError } from "../../utils/app-error.js";
import { sendJson } from "../http.js";
import { finishRun, getRun, listRuns, startRun } from "../../store/runs.js";
import { describeSuite } from "../../suites/suite-registry.js";

function summarizeRun(run) {
  if (!run) return null;
  return { id: run.id, status: run.status, exitCode: run.exitCode, startedAt: run.startedAt, durationMs: run.durationMs };
}

/** Starts a suite run through the shared lock. The run is recorded as it starts and finished when it ends. */
export function startSuiteRun(ctx, suite) {
  const runId = startRun(ctx.db, suite.id);
  let handle;
  try {
    handle = ctx.runSuite(suite, ctx.timeoutMs ? { timeoutMs: ctx.timeoutMs } : {});
  } catch (error) {
    finishRun(ctx.db, runId, { status: "error", exitCode: null, durationMs: 0, output: error.message });
    throw error;
  }
  const release = ctx.lock.claim("suite", runId, handle.cancel, suite.id);
  handle.promise
    .then((result) => finishRun(ctx.db, runId, result))
    .catch((error) => finishRun(ctx.db, runId, { status: "error", exitCode: null, durationMs: 0, output: error.message }))
    .finally(release);
  return runId;
}

/** Suites, suite runs, the run history, and cancelling a suite run. */
export async function handleSuites(ctx, request, response, url) {
  const { db, lock } = ctx;
  const path = url.pathname;
  const method = request.method;

  if (method === "GET" && path === "/api/suites") {
    const suites = await ctx.loadSuiteList();
    sendJson(response, 200, {
      suites: suites.map((suite) => ({
        ...describeSuite(suite),
        running: lock.current?.kind === "suite" && lock.current.suiteId === suite.id,
        lastRun: summarizeRun(listRuns(db, { suiteId: suite.id, limit: 1 })[0]),
      })),
      activeRunId: lock.current?.kind === "suite" ? lock.current.runId : null,
    });
    return true;
  }

  if (method === "GET" && path === "/api/runs") {
    const limit = Math.min(Number(url.searchParams.get("limit")) || 50, 200);
    sendJson(response, 200, { runs: listRuns(db, { suiteId: url.searchParams.get("suite"), limit }) });
    return true;
  }

  const runMatch = path.match(/^\/api\/runs\/([^/]+)$/);
  if (method === "GET" && runMatch) {
    const run = getRun(db, decodeURIComponent(runMatch[1]));
    if (!run) throw new AppError("Run not found", 404, "RUN_NOT_FOUND");
    sendJson(response, 200, run);
    return true;
  }

  const cancelMatch = path.match(/^\/api\/runs\/([^/]+)\/cancel$/);
  if (method === "POST" && cancelMatch) {
    const runId = decodeURIComponent(cancelMatch[1]);
    if (!getRun(db, runId)) throw new AppError("Run not found", 404, "RUN_NOT_FOUND");
    if (!lock.current || lock.current.kind !== "suite" || lock.current.runId !== runId) {
      throw new AppError("That run is not in progress", 409, "RUN_NOT_ACTIVE");
    }
    lock.current.cancel();
    sendJson(response, 202, { runId, status: "cancelling" });
    return true;
  }

  const suiteRunMatch = path.match(/^\/api\/suites\/([^/]+)\/run$/);
  if (method === "POST" && suiteRunMatch) {
    const id = decodeURIComponent(suiteRunMatch[1]);
    const suite = (await ctx.loadSuiteList()).find((item) => item.id === id);
    if (!suite) throw new AppError("Suite not found", 404, "SUITE_NOT_FOUND");
    if (lock.current) throw new AppError("Another run is in progress. Wait for it to finish or cancel it.", 409, "RUN_IN_PROGRESS");
    const runId = startSuiteRun(ctx, suite);
    sendJson(response, 202, { runId, suiteId: id });
    return true;
  }
  return false;
}
