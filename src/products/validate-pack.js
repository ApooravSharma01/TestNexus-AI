import { AppError } from "../utils/app-error.js";
import { validateSuites } from "../suites/validate-suites.js";

const PACK_ID = /^[a-z0-9][a-z0-9-]*$/;
const ENV_NAME = /^[A-Z][A-Z0-9_]*$/;
const ALLOWED_KEYS = ["id", "displayName", "targetLabel", "description", "features", "sources"];

/** Features a pack can switch on. Suites are always on. */
export const FEATURES = ["api-catalog", "performance", "pr-analysis", "ask", "ticket-qa"];

/** Which source each feature needs. The engine reads only the sources a pack declares. */
export const FEATURE_SOURCES = {
  "api-catalog": ["openapi"],
  performance: ["performance"],
  "pr-analysis": ["git"],
  ask: ["docs"],
  "ticket-qa": ["tracker"],
};

export const SOURCE_KEYS = ["openapi", "performance", "git", "docs", "tracker", "coverage"];
export const PROVIDERS = { git: ["local-git"], docs: ["markdown"], tracker: ["file"] };
export const LIMITS = { maxUsers: 20, maxSeconds: 60, maxDocs: 2000 };

function fail(packId, message) {
  throw new AppError(`Product pack "${packId}": ${message}`, 500, "PACK_INVALID");
}

function requireText(packId, profile, key, max) {
  const value = profile[key];
  if (typeof value !== "string" || value.trim() === "") fail(packId, `"${key}" must be a non-empty string`);
  if (value.length > max) fail(packId, `"${key}" must be at most ${max} characters`);
}

function object(packId, value, name) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) fail(packId, `${name} must be an object`);
  return value;
}

function checkPerformance(packId, performance) {
  object(packId, performance, "sources.performance");
  const endpoints = performance.endpoints;
  if (!Array.isArray(endpoints) || endpoints.length === 0) fail(packId, "sources.performance.endpoints must list at least one endpoint");
  if (performance.allowWrites !== undefined && typeof performance.allowWrites !== "boolean") {
    fail(packId, "sources.performance.allowWrites must be true or false");
  }
  for (const endpoint of endpoints) {
    if (typeof endpoint?.path !== "string" || !endpoint.path.startsWith("/") || endpoint.path.includes("://")) {
      fail(packId, `performance endpoint path "${endpoint?.path}" must start with "/" and be relative to the target`);
    }
    const method = (endpoint.method || "GET").toUpperCase();
    if (method !== "GET" && performance.allowWrites !== true) {
      fail(packId, `performance endpoint ${method} ${endpoint.path} writes data; set allowWrites to true to allow it`);
    }
  }
}

function checkSource(packId, key, source) {
  const sources = { git: ["provider", "path", "baseBranch"], docs: ["provider", "dir"], tracker: ["provider", "file"], coverage: ["file", "fallbackGrep"] };
  const allowed = sources[key];
  if (!allowed) return;
  object(packId, source, `sources.${key}`);
  for (const field of Object.keys(source)) {
    if (!allowed.includes(field)) fail(packId, `unknown field "${field}" in sources.${key}`);
  }
  if (key === "coverage" && source.fallbackGrep !== undefined && (typeof source.fallbackGrep !== "string" || source.fallbackGrep.trim() === "" || source.fallbackGrep.length > 200)) {
    fail(packId, "sources.coverage.fallbackGrep must be a non-empty string of up to 200 characters");
  }
  if (PROVIDERS[key] && !PROVIDERS[key].includes(source.provider)) {
    fail(packId, `sources.${key}.provider must be one of: ${PROVIDERS[key].join(", ")}`);
  }
  if (key === "git") {
    if (typeof source.path !== "string" || !ENV_NAME.test(source.path)) {
      fail(packId, "sources.git.path must be the name of an environment variable holding the repository folder");
    }
    if (source.baseBranch !== undefined && (typeof source.baseBranch !== "string" || !/^[A-Za-z0-9._\/-]+$/.test(source.baseBranch))) {
      fail(packId, "sources.git.baseBranch must be a branch name");
    }
  }
  if (key === "docs" && (typeof source.dir !== "string" || source.dir.includes(".."))) {
    fail(packId, "sources.docs.dir must be a folder inside the pack");
  }
  if ((key === "tracker" || key === "coverage") && (typeof source.file !== "string" || !source.file.endsWith(".json") || source.file.includes(".."))) {
    fail(packId, `sources.${key}.file must be a .json file inside the pack`);
  }
}

/**
 * Checks a pack's profile.json and suites.json before the engine uses them.
 * Unknown keys, unknown features, unknown sources and malformed settings are rejected at startup.
 */
export function validatePack(packId, profile, suites) {
  if (!PACK_ID.test(packId || "")) fail(packId, "the folder name must be lowercase letters, digits and dashes");
  object(packId, profile, "profile.json");
  for (const key of Object.keys(profile)) {
    if (!ALLOWED_KEYS.includes(key)) fail(packId, `unknown field "${key}" in profile.json`);
  }
  if (profile.id !== packId) fail(packId, `profile "id" must match the folder name (found "${profile.id}")`);
  requireText(packId, profile, "displayName", 80);
  requireText(packId, profile, "targetLabel", 40);
  if (profile.description !== undefined && typeof profile.description !== "string") fail(packId, '"description" must be a string');

  const features = profile.features ?? [];
  if (!Array.isArray(features)) fail(packId, '"features" must be a list');
  if (new Set(features).size !== features.length) fail(packId, '"features" must not repeat a feature');
  for (const feature of features) {
    if (!FEATURES.includes(feature)) fail(packId, `unknown feature "${feature}" (available: ${FEATURES.join(", ")})`);
  }

  const sources = profile.sources ?? {};
  object(packId, sources, '"sources"');
  for (const key of Object.keys(sources)) {
    if (!SOURCE_KEYS.includes(key)) fail(packId, `unknown source "${key}" (available: ${SOURCE_KEYS.join(", ")})`);
  }
  if (sources.openapi !== undefined && (typeof sources.openapi !== "string" || !sources.openapi.endsWith(".json") || sources.openapi.includes(".."))) {
    fail(packId, "sources.openapi must be the name of a .json file in the pack folder");
  }
  if (sources.performance !== undefined) checkPerformance(packId, sources.performance);
  for (const key of ["git", "docs", "tracker", "coverage"]) {
    if (sources[key] !== undefined) checkSource(packId, key, sources[key]);
  }

  for (const feature of features) {
    for (const needed of FEATURE_SOURCES[feature]) {
      if (sources[needed] === undefined) fail(packId, `feature "${feature}" needs sources.${needed}`);
    }
  }

  try {
    validateSuites(suites);
  } catch (error) {
    fail(packId, error.message);
  }
  return { profile, suites, features, sources };
}
