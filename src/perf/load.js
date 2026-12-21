import { AppError } from "../utils/app-error.js";
import { LIMITS } from "../products/validate-pack.js";

export const REQUEST_TIMEOUT_MS = 10000;

/** Nearest-rank percentile of an ascending list. Null for an empty list. */
export function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  const index = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.min(sorted.length - 1, Math.max(0, index))];
}

/** Latency and error numbers for a list of samples: { ms, ok }. */
export function summarize(samples) {
  const times = samples.map((sample) => sample.ms).sort((a, b) => a - b);
  const errors = samples.filter((sample) => !sample.ok).length;
  const total = times.reduce((sum, ms) => sum + ms, 0);
  return {
    requests: samples.length,
    errors,
    errorRate: samples.length ? Number((errors / samples.length).toFixed(4)) : 0,
    meanMs: times.length ? Math.round(total / times.length) : null,
    p50Ms: percentile(times, 50),
    p95Ms: percentile(times, 95),
    p99Ms: percentile(times, 99),
    maxMs: times.length ? times[times.length - 1] : null,
  };
}

/** Checks a load request before any request is sent. */
export function checkLoadParams({ users, seconds }) {
  if (!Number.isInteger(users) || users < 1 || users > LIMITS.maxUsers) {
    throw new AppError(`users must be a whole number from 1 to ${LIMITS.maxUsers}`, 400, "PERF_INVALID_PARAMS");
  }
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > LIMITS.maxSeconds) {
    throw new AppError(`seconds must be a whole number from 1 to ${LIMITS.maxSeconds}`, 400, "PERF_INVALID_PARAMS");
  }
}

/**
 * Sends requests to each endpoint with `users` concurrent workers for `seconds` seconds.
 * A status of 400 or more, or a network error, counts as an error. `shouldStop` ends the run early.
 * `fetchImpl` can be replaced in tests.
 */
export async function runLoad({ baseUrl, endpoints, users, seconds, fetchImpl = fetch, shouldStop = () => false, requestTimeoutMs = REQUEST_TIMEOUT_MS }) {
  checkLoadParams({ users, seconds });
  if (!baseUrl) throw new AppError("TARGET_BASE_URL is not set", 400, "TARGET_NOT_SET");
  const base = baseUrl.replace(/\/$/, "");
  const started = Date.now();
  const deadline = started + seconds * 1000;
  const samples = endpoints.map(() => []);

  async function worker(index) {
    let turn = index;
    while (Date.now() < deadline && !shouldStop()) {
      const slot = turn % endpoints.length;
      turn += 1;
      const endpoint = endpoints[slot];
      const begin = Date.now();
      let ok = false;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), requestTimeoutMs);
      try {
        const response = await fetchImpl(base + endpoint.path, { method: endpoint.method, signal: controller.signal });
        ok = response.status < 400;
        await response.arrayBuffer().catch(() => {});
      } catch {
        ok = false;
      } finally {
        clearTimeout(timer);
      }
      samples[slot].push({ ms: Date.now() - begin, ok });
    }
  }

  await Promise.all(Array.from({ length: users }, (_, index) => worker(index)));

  const perEndpoint = endpoints.map((endpoint, index) => ({
    name: endpoint.name || `${endpoint.method} ${endpoint.path}`,
    method: endpoint.method,
    path: endpoint.path,
    ...summarize(samples[index]),
  }));
  return {
    stopped: shouldStop(),
    durationMs: Date.now() - started,
    users,
    seconds,
    perEndpoint,
    overall: summarize(samples.flat()),
  };
}
