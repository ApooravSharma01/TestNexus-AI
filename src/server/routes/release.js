import { sendJson } from "../http.js";
import { releaseVerdict } from "../../features/release.js";
import { loadTickets } from "../../sources/tracker-file.js";
import { casesFor, signoffFor } from "../../features/ticket-qa.js";
import { casesOf } from "../../store/features.js";
import { getPrReview, listPrReviews } from "../../store/features.js";
import { getPerfRun, listPerfRuns } from "../../store/perf-runs.js";
import { listRuns } from "../../store/runs.js";

/**
 * GET /api/release: the release verdict as JSON, for people and for CI. It reads stored results only: it never starts
 * a suite, a load test or a repository diff. The same gates as the Release view, with the same states.
 */
export async function handleRelease(ctx, request, response, url) {
  if (!(request.method === "GET" && url.pathname === "/api/release")) return false;
  const suites = await ctx.loadSuiteList();
  const withRuns = suites.map((suite) => ({ id: suite.id, label: suite.label, lastRun: listRuns(ctx.db, { suiteId: suite.id, limit: 1 })[0] ?? null }));

  const tickets = ctx.features.has("ticket-qa")
    ? loadTickets(ctx.pack.sourceFiles.tracker).map((ticket) => ({ key: ticket.key, signoff: signoffFor(casesFor(ticket, casesOf(ctx.db, ticket.key))) }))
    : [];

  const latestPerf = ctx.features.has("performance") ? listPerfRuns(ctx.db, { limit: 1 })[0] : null;
  const performance = latestPerf ? getPerfRun(ctx.db, latestPerf.id) : null;

  const latestReview = ctx.features.has("pr-analysis") ? listPrReviews(ctx.db, { limit: 1 })[0] : null;
  const change = latestReview ? getPrReview(ctx.db, latestReview.id) : null;

  const verdict = releaseVerdict({ enabled: [...ctx.features], suites: withRuns, tickets, performance, change });
  sendJson(response, 200, { ...verdict, checkedAt: new Date().toISOString(), pack: ctx.pack.id });
  return true;
}
