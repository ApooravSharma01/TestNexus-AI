import { env } from "../config/environment.js";
import { loadPackProfile } from "./load-pack.js";

let cached = null;

/** The active pack, loaded and validated once per process. */
export function activePack() {
  if (!cached) cached = loadPackProfile(env.productPack);
  return cached;
}

/** Suites of the active pack ([] when the pack has none). */
export function activeSuites() {
  return activePack().suites;
}
