import { AppError } from "../../utils/app-error.js";
import { readJsonBody, sendJson } from "../http.js";
import { checkLoadParams, runLoad } from "../../perf/load.js";
import { finishPerfRun, getPerfRun, listPerfRuns, startPerfRun } from "../../store/perf-runs.js";

/** Starts a load test through the shared lock. Its result is saved when it ends. */
function startLoadRun(ctx, params) {
  if (!ctx.targetBaseUrl) throw new AppError("TARGET_BASE_URL is not set, so there is nothing to load-test", 400, "TARGET_NOT_SET");
  const endpoints = ctx.pack.sources.performance.endpoints.map((endpoint) => ({
    name: endpoint.name,
    method: (endpoint.method || "GET").toUpperCase(),
    path: endpoint.path,
  }));
  const runId = startPerfRun(ctx.db, params);
  let stop = false;
  const release = ctx.lock.claim("performance", runId, () => {
    stop = true;
  });
  runLoad({ baseUrl: ctx.targetBaseUrl, endpoints, users: params.users, seconds: params.seconds, fetchImpl: ctx.fetchImpl, shouldStop: () => stop })
    .then((result) => finishPerfRun(ctx.db, runId, { status: result.stopped ? "cancelled" : "passed", result }))
    .catch((error) => finishPerfRun(ctx.db, runId, { status: "error", error: error.message }))
    .finally(release);
  return runId;
}

/** Load tests (feature "performance"). */
export async function handlePerformance(ctx, request, response, url) {
  const path = url.pathname;
  const method = request.method;

  if (method === "POST" && path === "/api/performance/runs") {
    ctx.requireFeature("performance");
    const body = await readJsonBody(request);
    const params = { users: body.users ?? 5, seconds: body.seconds ?? 10 };
    checkLoadParams(params);
    if (ctx.lock.current) throw new AppError("Another run is in progress. Wait for it to finish or cancel it.", 409, "RUN_IN_PROGRESS");
    const runId = startLoadRun(ctx, params);
    sendJson(response, 202, { runId, users: params.users, seconds: params.seconds });
    return true;
  }

  if (method === "GET" && path === "/api/performance/runs") {
    ctx.requireFeature("performance");
    const limit = Math.min(Number(url.searchParams.get("limit")) || 50, 200);
    sendJson(response, 200, { runs: listPerfRuns(ctx.db, { limit }), activeRunId: ctx.lock.current?.kind === "performance" ? ctx.lock.current.runId : null });
    return true;
  }

  const runMatch = path.match(/^\/api\/performance\/runs\/([^/]+)$/);
  if (method === "GET" && runMatch) {
    ctx.requireFeature("performance");
    const run = getPerfRun(ctx.db, decodeURIComponent(runMatch[1]));
    if (!run) throw new AppError("Load test not found", 404, "PERF_RUN_NOT_FOUND");
    sendJson(response, 200, run);
    return true;
  }

  const cancelMatch = path.match(/^\/api\/performance\/runs\/([^/]+)\/cancel$/);
  if (method === "POST" && cancelMatch) {
    ctx.requireFeature("performance");
    const runId = decodeURIComponent(cancelMatch[1]);
    const current = ctx.lock.current;
    if (!current || current.kind !== "performance" || current.runId !== runId) throw new AppError("That load test is not in progress", 409, "PERF_NOT_ACTIVE");
    current.cancel();
    sendJson(response, 202, { runId, status: "cancelling" });
    return true;
  }
  return false;
}
