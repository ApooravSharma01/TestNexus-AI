import { randomUUID } from "node:crypto";

// Storage for the core features that keep a record: pull-request reviews, Ask feedback, and ticket cases.

export function savePrReview(db, { base, head, result }, now = new Date()) {
  const id = randomUUID();
  db.prepare("INSERT INTO pr_reviews (id, base, head, created_at, result) VALUES (?, ?, ?, ?, ?)").run(id, base, head, now.toISOString(), JSON.stringify(result));
  return id;
}

export function listPrReviews(db, { limit = 20 } = {}) {
  return db
    .prepare("SELECT id, base, head, created_at, result FROM pr_reviews ORDER BY created_at DESC LIMIT ?")
    .all(limit)
    .map((row) => ({ id: row.id, base: row.base, head: row.head, createdAt: row.created_at, verdict: JSON.parse(row.result).verdict, summary: JSON.parse(row.result).summary }));
}

export function getPrReview(db, id) {
  const row = db.prepare("SELECT * FROM pr_reviews WHERE id = ?").get(id);
  return row ? { id: row.id, base: row.base, head: row.head, createdAt: row.created_at, ...JSON.parse(row.result) } : null;
}

export function saveFeedback(db, { question, helpful }, now = new Date()) {
  const id = randomUUID();
  db.prepare("INSERT INTO ask_feedback (id, question, helpful, created_at) VALUES (?, ?, ?, ?)").run(id, question, helpful ? 1 : 0, now.toISOString());
  return id;
}

export function feedbackSummary(db) {
  const row = db.prepare("SELECT COUNT(*) AS total, SUM(helpful) AS helpful FROM ask_feedback").get();
  return { total: Number(row.total), helpful: Number(row.helpful || 0) };
}

export function casesOf(db, ticketKey) {
  return db
    .prepare("SELECT position, status, note, updated_at FROM ticket_cases WHERE ticket_key = ? ORDER BY position")
    .all(ticketKey)
    .map((row) => ({ position: row.position, status: row.status, note: row.note, updatedAt: row.updated_at }));
}

export function setCase(db, ticketKey, position, { status, note }, now = new Date()) {
  db.prepare(
    `INSERT INTO ticket_cases (ticket_key, position, status, note, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(ticket_key, position) DO UPDATE SET status = excluded.status, note = excluded.note, updated_at = excluded.updated_at`
  ).run(ticketKey, position, status, note, now.toISOString());
}
