import { sendJson } from "../http.js";
import { loadCatalog } from "../../catalog/openapi.js";

/** The API catalog (feature "api-catalog"). The OpenAPI file is read once and then kept. */
export async function handleCatalog(ctx, request, response, url) {
  if (request.method !== "GET" || url.pathname !== "/api/catalog") return false;
  ctx.requireFeature("api-catalog");
  if (!ctx.catalogCache) ctx.catalogCache = loadCatalog(ctx.pack.sourceFiles.openapi);
  const catalog = ctx.catalogCache;
  const query = (url.searchParams.get("q") || "").toLowerCase();
  const operations = query
    ? catalog.operations.filter((op) => `${op.method} ${op.path} ${op.summary} ${op.tags.join(" ")}`.toLowerCase().includes(query))
    : catalog.operations;
  sendJson(response, 200, { title: catalog.title, version: catalog.version, operationCount: catalog.operationCount, operations });
  return true;
}
