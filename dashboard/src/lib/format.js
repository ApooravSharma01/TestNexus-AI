/** "3 s", "2 min 5 s", "—" for a missing duration. */
export function formatDuration(ms) {
  if (ms == null || Number.isNaN(ms)) return "—";
  if (ms < 1000) return `${ms} ms`;
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}

/** "just now", "3 min ago", "2 days ago". `now` is injectable for tests. */
export function relativeTime(iso, now = Date.now()) {
  if (!iso) return "never";
  const diff = Math.max(0, now - new Date(iso).getTime());
  const seconds = Math.round(diff / 1000);
  if (seconds < 10) return "just now";
  if (seconds < 60) return `${seconds} s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export const STATUS_LABELS = {
  running: "Running",
  passed: "Passed",
  failed: "Failed",
  error: "Error",
  timeout: "Timed out",
  cancelled: "Cancelled",
  interrupted: "Interrupted",
};
