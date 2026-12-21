import assert from "node:assert/strict";
import test from "node:test";

import { formatDuration, relativeTime } from "./format.js";

test("durations read naturally at each scale", () => {
  assert.equal(formatDuration(null), "—");
  assert.equal(formatDuration(420), "420 ms");
  assert.equal(formatDuration(3000), "3 s");
  assert.equal(formatDuration(125000), "2 min 5 s");
});

test("relative times step through seconds, minutes, hours and days", () => {
  const now = Date.parse("2026-01-10T12:00:00Z");
  assert.equal(relativeTime(null, now), "never");
  assert.equal(relativeTime("2026-01-10T11:59:55Z", now), "just now");
  assert.equal(relativeTime("2026-01-10T11:59:30Z", now), "30 s ago");
  assert.equal(relativeTime("2026-01-10T11:57:00Z", now), "3 min ago");
  assert.equal(relativeTime("2026-01-10T09:00:00Z", now), "3 h ago");
  assert.equal(relativeTime("2026-01-08T12:00:00Z", now), "2 days ago");
  assert.equal(relativeTime("2026-01-09T12:00:00Z", now), "1 day ago");
});
