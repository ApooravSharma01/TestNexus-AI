import { randomUUID } from "node:crypto";

/** Stores load-test runs. The result is kept as JSON so the history can show every endpoint's numbers. */
export function startPerfRun(db, { users, seconds }, now = new Date()) {
  const id = randomUUID();
  db.prepare("INSERT INTO perf_runs (id, status, users, seconds, started_at) VALUES (?, 'running', ?, ?, ?)").run(id, users, seconds, now.toISOString());
  return id;
}

export function finishPerfRun(db, id, { status, result = null, error = null }, now = new Date()) {
  db.prepare("UPDATE perf_runs SET status = ?, finished_at = ?, result = ?, error = ? WHERE id = ?").run(
    status,
    now.toISOString(),
    result ? JSON.stringify(result) : null,
    error,
    id
  );
}

function toSummary(row) {
  return { id: row.id, status: row.status, users: row.users, seconds: row.seconds, startedAt: row.started_at, finishedAt: row.finished_at };
}

export function listPerfRuns(db, { limit = 50 } = {}) {
  return db.prepare("SELECT id, status, users, seconds, started_at, finished_at FROM perf_runs ORDER BY started_at DESC LIMIT ?").all(limit).map(toSummary);
}

export function getPerfRun(db, id) {
  const row = db.prepare("SELECT * FROM perf_runs WHERE id = ?").get(id);
  if (!row) return null;
  return { ...toSummary(row), error: row.error, result: row.result ? JSON.parse(row.result) : null };
}

/** Runs left in "running" by a previous process are finished as "interrupted". */
export function markInterruptedPerfRuns(db, now = new Date()) {
  const result = db.prepare("UPDATE perf_runs SET status = 'interrupted', finished_at = ? WHERE status = 'running'").run(now.toISOString());
  return Number(result.changes);
}
