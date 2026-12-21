import { readFileSync } from "node:fs";

import { AppError } from "../utils/app-error.js";

const METHODS = ["get", "put", "post", "delete", "patch", "head", "options"];

/**
 * Reads an OpenAPI 3.x document into a flat list of operations, sorted by path and method.
 * Only the fields the catalog shows are kept. Parameters that are $ref links are listed without details.
 */
export function parseOpenApi(doc) {
  if (typeof doc !== "object" || doc === null || Array.isArray(doc)) {
    throw new AppError("The OpenAPI file must contain a JSON object", 500, "CATALOG_INVALID");
  }
  const version = doc.openapi;
  if (typeof version !== "string" || !/^3\.\d+/.test(version)) {
    throw new AppError(`Only OpenAPI 3.x documents are supported (found "${version ?? "none"}")`, 500, "CATALOG_INVALID");
  }
  if (typeof doc.paths !== "object" || doc.paths === null) {
    throw new AppError("The OpenAPI file has no paths", 500, "CATALOG_INVALID");
  }

  const operations = [];
  for (const [path, item] of Object.entries(doc.paths)) {
    if (!path.startsWith("/")) throw new AppError(`OpenAPI path "${path}" must start with "/"`, 500, "CATALOG_INVALID");
    for (const method of METHODS) {
      const op = item?.[method];
      if (!op) continue;
      operations.push({
        id: `${method.toUpperCase()} ${path}`,
        method: method.toUpperCase(),
        path,
        operationId: op.operationId || null,
        summary: op.summary || "",
        description: op.description || "",
        tags: Array.isArray(op.tags) ? op.tags : [],
        parameters: (op.parameters || []).map((param) => ({
          name: param.name || param.$ref || "",
          in: param.in || "",
          required: Boolean(param.required),
        })),
        hasBody: Boolean(op.requestBody),
        deprecated: Boolean(op.deprecated),
      });
    }
  }
  operations.sort((a, b) => (a.path === b.path ? a.method.localeCompare(b.method) : a.path.localeCompare(b.path)));

  return {
    title: doc.info?.title || "",
    version: doc.info?.version || "",
    operationCount: operations.length,
    operations,
  };
}

/** Reads and parses the pack's OpenAPI file. */
export function loadCatalog(file) {
  let doc;
  try {
    doc = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new AppError(`The OpenAPI file could not be read: ${error.message}`, 500, "CATALOG_INVALID");
  }
  return parseOpenApi(doc);
}
