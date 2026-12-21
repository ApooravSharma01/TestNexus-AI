import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { casesFor, signoffFor, validateCaseUpdate } from "../../src/features/ticket-qa.js";
import { loadTickets } from "../../src/sources/tracker-file.js";

const ticket = { key: "SHOP-1", title: "Refunds", criteria: ["A refund is issued", "The customer is told"] };

function ticketFile(content) {
  const file = join(mkdtempSync(join(tmpdir(), "tn-tickets-")), "tickets.json");
  writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content));
  return file;
}

test("tickets load with trimmed criteria, and bad files fail with a clear message", () => {
  const tickets = loadTickets(ticketFile([{ key: "SHOP-1", title: "T", criteria: [" one "] }]));
  assert.deepEqual(tickets[0].criteria, ["one"]);
  assert.throws(() => loadTickets(ticketFile("{")), /could not be read/);
  assert.throws(() => loadTickets(ticketFile({})), /must be a list/);
  assert.throws(() => loadTickets(ticketFile([{ key: "A", title: "t", criteria: [] }])), /non-empty list of acceptance criteria/);
  assert.throws(() => loadTickets(ticketFile([{ key: "A", title: "t", criteria: ["x"] }, { key: "A", title: "t", criteria: ["x"] }])), /Duplicate ticket key/);
});

test("each criterion becomes a case, not-run until someone records it", () => {
  const cases = casesFor(ticket, [{ position: 1, status: "pass", note: "checked" }]);
  assert.equal(cases.length, 2);
  assert.equal(cases[0].status, "not-run");
  assert.equal(cases[1].status, "pass");
  assert.equal(cases[1].note, "checked");
});

test("sign-off is ready only when every case passed; any failure blocks it", () => {
  assert.equal(signoffFor(casesFor(ticket, [{ position: 0, status: "pass" }, { position: 1, status: "pass" }])).state, "ready");
  assert.equal(signoffFor(casesFor(ticket, [{ position: 0, status: "pass" }])).state, "incomplete");
  assert.equal(signoffFor(casesFor(ticket, [{ position: 0, status: "fail" }, { position: 1, status: "pass" }])).state, "blocked");
});

test("a case update accepts only pass, fail or blocked, with a short note", () => {
  assert.deepEqual(validateCaseUpdate({ status: "pass", note: "ok" }), { status: "pass", note: "ok" });
  assert.match(validateCaseUpdate({ status: "not-run" }).error, /pass, fail, blocked/);
  assert.match(validateCaseUpdate({ status: "pass", note: "x".repeat(2001) }).error, /at most 2000/);
});
