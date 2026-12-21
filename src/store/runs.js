import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { projectRoot } from "../utils/project-root.js";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  suite_id TEXT NOT NULL,
  status TEXT NOT NULL,
  exit_code INTEGER,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  duration_ms INTEGER,
  output TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS runs_by_suite ON runs (suite_id, started_at);
CREATE TABLE IF NOT EXISTS pr_reviews (
  id TEXT PRIMARY KEY,
  base TEXT NOT NULL,
  head TEXT NOT NULL,
  created_at TEXT NOT NULL,
  result TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ask_feedback (
  id TEXT PRIMARY KEY,
  question TEXT NOT NULL,
  helpful INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ticket_cases (
  ticket_key TEXT NOT NULL,
  position INTEGER NOT NULL,
  status TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (ticket_key, position)
);
CREATE TABLE IF NOT EXISTS perf_runs (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  users INTEGER NOT NULL,
  seconds INTEGER NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  result TEXT,
  error TEXT
);
`;

/** Opens (and creates) the run history database. The path is relative to the project root unless absolute. */
// Bump when SCHEMA changes, and add the step that moves an older database forward.
export const SCHEMA_VERSION = 1;

export function openRunsDb(file) {
  const path = file.startsWith("/") ? file : resolve(projectRoot, file);
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec(SCHEMA);
  const version = db.prepare("PRAGMA user_version").get().user_version;
  if (version > SCHEMA_VERSION) throw new Error(`${path} was written by a newer version (schema ${version}); this version understands ${SCHEMA_VERSION}`);
  if (version < SCHEMA_VERSION) db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  return db;
}

export function startRun(db, suiteId, now = new Date()) {
  const id = randomUUID();
  db.prepare("INSERT INTO runs (id, suite_id, status, started_at) VALUES (?, ?, 'running', ?)").run(id, suiteId, now.toISOString());
  return id;
}

export function finishRun(db, id, { status, exitCode, durationMs, output = "", now = new Date() }) {
  db.prepare("UPDATE runs SET status = ?, exit_code = ?, finished_at = ?, duration_ms = ?, output = ? WHERE id = ?").run(
    status,
    exitCode ?? null,
    now.toISOString(),
    durationMs,
    String(output).slice(-20000),
    id
  );
}

export function listRuns(db, { suiteId = null, limit = 50 } = {}) {
  const rows = suiteId
    ? db.prepare("SELECT id, suite_id, status, exit_code, started_at, finished_at, duration_ms FROM runs WHERE suite_id = ? ORDER BY started_at DESC LIMIT ?").all(suiteId, limit)
    : db.prepare("SELECT id, suite_id, status, exit_code, started_at, finished_at, duration_ms FROM runs ORDER BY started_at DESC LIMIT ?").all(limit);
  return rows.map(toRun);
}

export function getRun(db, id) {
  const row = db.prepare("SELECT * FROM runs WHERE id = ?").get(id);
  return row ? { ...toRun(row), output: row.output } : null;
}

function toRun(row) {
  return {
    id: row.id,
    suiteId: row.suite_id,
    status: row.status,
    exitCode: row.exit_code,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    durationMs: row.duration_ms,
  };
}

/**
 * Runs left in "running" by a previous process are finished as "interrupted".
 * Called once when the API starts, before it accepts new runs.
 */
export function markInterruptedRuns(db, now = new Date()) {
  const result = db.prepare("UPDATE runs SET status = 'interrupted', finished_at = ? WHERE status = 'running'").run(now.toISOString());
  return Number(result.changes);
}
