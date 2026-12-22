import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { env } from "../config/environment.js";
import { AppError } from "../utils/app-error.js";
import { validatePack } from "./validate-pack.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/** Every pack folder the engine can see, each with its name and whether it validates. Read-only. */
export function listPacks(productsDir = env.productPacksDir || resolve(root, "products")) {
  if (!existsSync(productsDir)) return [];
  return readdirSync(productsDir)
    .filter((name) => statSync(resolve(productsDir, name)).isDirectory() && existsSync(resolve(productsDir, name, "profile.json")))
    .sort()
    .map((id) => {
      try {
        const pack = loadPackProfile(id, { productsDir });
        return { id, displayName: pack.displayName, features: pack.features, suites: pack.suites.length, valid: true };
      } catch (error) {
        return { id, displayName: id, features: [], suites: 0, valid: false, error: error.message };
      }
    });
}

/** The pack used when PRODUCT_PACK is empty: no suites and no features. The engine still runs. */
export function neutralPack() {
  return { id: "none", displayName: "Product under test", targetLabel: "test environment", description: "", features: [], sources: {}, sourceFiles: {}, suites: [] };
}

function readJsonFile(file, packId, name) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new AppError(`Product pack "${packId}": ${name} is not valid JSON (${error.message})`, 500, "PACK_INVALID");
  }
}

function insidePack(dir, relative, packId, name) {
  const file = resolve(dir, relative);
  if (!file.startsWith(dir + "/") || !existsSync(file)) {
    throw new AppError(`Product pack "${packId}": ${name} "${relative}" must exist inside the pack folder`, 500, "PACK_INVALID");
  }
  return file;
}

/**
 * Loads and validates a product pack from `productsDir/<packId>/` (default: products/, or PRODUCT_PACKS_DIR).
 * profile.json is required; suites.json is optional. `sourceFiles` holds absolute paths of the files and folders
 * the pack's sources name, each checked to exist inside the pack.
 */
export function loadPackProfile(packId = env.productPack, { productsDir = env.productPacksDir || resolve(root, "products") } = {}) {
  if (!packId) return neutralPack();
  const dir = resolve(productsDir, packId);
  const profileFile = resolve(dir, "profile.json");
  if (!/^[a-z0-9][a-z0-9-]*$/.test(packId) || !existsSync(profileFile)) {
    throw new AppError(`PRODUCT_PACK "${packId}" is not a pack: ${profileFile} is missing or the name is invalid`, 500, "PACK_INVALID");
  }
  const profile = readJsonFile(profileFile, packId, "profile.json");
  const suitesFile = resolve(dir, "suites.json");
  const suites = existsSync(suitesFile) ? readJsonFile(suitesFile, packId, "suites.json") : [];
  const checked = validatePack(packId, profile, suites);

  const sourceFiles = {};
  const { sources } = checked;
  if (sources.openapi) sourceFiles.openapi = insidePack(dir, sources.openapi, packId, "sources.openapi");
  if (sources.docs) {
    const folder = insidePack(dir, sources.docs.dir, packId, "sources.docs.dir");
    if (!statSync(folder).isDirectory()) throw new AppError(`Product pack "${packId}": sources.docs.dir must be a folder`, 500, "PACK_INVALID");
    sourceFiles.docs = folder;
  }
  if (sources.tracker) sourceFiles.tracker = insidePack(dir, sources.tracker.file, packId, "sources.tracker.file");
  if (sources.coverage) sourceFiles.coverage = insidePack(dir, sources.coverage.file, packId, "sources.coverage.file");

  return {
    id: checked.profile.id,
    displayName: checked.profile.displayName,
    targetLabel: checked.profile.targetLabel,
    description: checked.profile.description || "",
    features: checked.features,
    sources,
    sourceFiles,
    suites: checked.suites,
  };
}
