import dotenv from "dotenv";

dotenv.config({ quiet: true });

const number = (value, fallback) => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

/** Engine settings from the environment. Product settings are read by the active pack, not here. */
export const env = Object.freeze({
  appEnv: process.env.APP_ENV || "development",
  apiPort: number(process.env.SUITE_API_PORT, 4000),
  apiHost: process.env.SUITE_API_HOST || "127.0.0.1",
  apiToken: process.env.API_TOKEN || "",
  runsDb: process.env.RUNS_DB || "data/runs.db",
  productPack: process.env.PRODUCT_PACK || "",
  productPacksDir: process.env.PRODUCT_PACKS_DIR || "",
  targetBaseUrl: process.env.TARGET_BASE_URL || "",
  suiteTimeoutMs: number(process.env.SUITE_TIMEOUT_MINUTES, 30) * 60 * 1000,
  // Optional local model for Ask (no API key). Empty LOCAL_MODEL keeps Ask retrieval-only.
  localModel: process.env.LOCAL_MODEL || "",
  localModelHost: process.env.LOCAL_MODEL_HOST || "http://127.0.0.1:11434",
  localModelTimeoutMs: number(process.env.LOCAL_MODEL_TIMEOUT_SECONDS, 60) * 1000,
});
