// Ticket to QA: one test case per acceptance criterion, recorded by a person, with a sign-off that follows from the records.

export const CASE_STATUSES = ["not-run", "pass", "fail", "blocked"];

/** Each criterion as a case, with the stored status and note (or "not-run" when none is stored). */
export function casesFor(ticket, stored = []) {
  const byPosition = new Map(stored.map((row) => [row.position, row]));
  return ticket.criteria.map((criterion, index) => {
    const row = byPosition.get(index);
    return {
      position: index,
      criterion,
      status: row ? row.status : "not-run",
      note: row ? row.note : "",
      updatedAt: row ? row.updatedAt : null,
    };
  });
}

/**
 * Sign-off from the records: "ready" when every case passed, "blocked" when any case failed or is blocked,
 * and "incomplete" while any case has not been run.
 */
export function signoffFor(cases) {
  if (cases.some((c) => c.status === "fail" || c.status === "blocked")) {
    return { state: "blocked", detail: `${cases.filter((c) => c.status === "fail" || c.status === "blocked").length} case(s) failed or are blocked.` };
  }
  if (cases.some((c) => c.status === "not-run")) {
    return { state: "incomplete", detail: `${cases.filter((c) => c.status === "not-run").length} case(s) have not been run.` };
  }
  return { state: "ready", detail: `All ${cases.length} cases passed.` };
}

export function validateCaseUpdate({ status, note = "" }) {
  if (!CASE_STATUSES.includes(status) || status === "not-run") {
    return { error: `status must be one of: pass, fail, blocked` };
  }
  if (typeof note !== "string" || note.length > 2000) return { error: "note must be text of at most 2000 characters" };
  return { status, note };
}
