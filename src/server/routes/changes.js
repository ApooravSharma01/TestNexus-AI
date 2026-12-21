import { AppError } from "../../utils/app-error.js";
import { readJsonBody, sendJson } from "../http.js";
import { changedFiles, checkRef } from "../../sources/git-local.js";
import { analyzeChanges } from "../../features/pr-analysis.js";
import { getPrReview, listPrReviews, savePrReview } from "../../store/features.js";

/** Pull-request analysis (feature "pr-analysis"). Reads the pack's git repository; never writes to it. */
export async function handleChanges(ctx, request, response, url) {
  const path = url.pathname;
  const method = request.method;

  if (method === "GET" && path === "/api/pr/reviews") {
    ctx.requireFeature("pr-analysis");
    sendJson(response, 200, { reviews: listPrReviews(ctx.db) });
    return true;
  }

  if (method === "POST" && path === "/api/pr/reviews") {
    ctx.requireFeature("pr-analysis");
    const body = await readJsonBody(request);
    const base = checkRef(body.base || ctx.pack.sources.git.baseBranch || "main");
    const head = checkRef(body.head || "");
    const repo = process.env[ctx.pack.sources.git.path] || "";
    const files = await changedFiles({ repo, base, head });
    const result = analyzeChanges({ files, rules: ctx.loadCoverage(), knownSuiteIds: (await ctx.loadSuiteList()).map((suite) => suite.id) });
    const id = savePrReview(ctx.db, { base, head, result });
    sendJson(response, 201, { id, base, head, ...result });
    return true;
  }

  const reviewMatch = path.match(/^\/api\/pr\/reviews\/([^/]+)$/);
  if (method === "GET" && reviewMatch) {
    ctx.requireFeature("pr-analysis");
    const review = getPrReview(ctx.db, decodeURIComponent(reviewMatch[1]));
    if (!review) throw new AppError("Review not found", 404, "REVIEW_NOT_FOUND");
    sendJson(response, 200, review);
    return true;
  }
  return false;
}
