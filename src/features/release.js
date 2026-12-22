// Release verdict: one answer for CI and for people. It reads the last results of the pack's checks and nothing else.
// Each gate is pass, check (not proven yet) or fail. Any fail means not ready; any check means conditional; otherwise ready.
// A gate only exists when its feature is on, so a pack without performance testing is not blocked by a missing load test.

const FAILED = new Set(["failed", "error", "timeout", "interrupted"]);

const FRESH_HOURS = 24;

function suitesGate(suites, now, freshHours) {
  if (suites.length === 0) return { id: "suites", label: "Suites", status: "check", detail: "This pack has no suites yet." };
  const failing = suites.filter((suite) => suite.lastRun && FAILED.has(suite.lastRun.status));
  if (failing.length) {
    return { id: "suites", label: "Suites", status: "fail", detail: `${failing.length} of ${suites.length} failed on their last run.` };
  }
  const notPassed = suites.filter((suite) => !suite.lastRun || suite.lastRun.status !== "passed");
  if (notPassed.length) {
    return { id: "suites", label: "Suites", status: "check", detail: `${notPassed.length} of ${suites.length} have no passing run yet.` };
  }
  const detail = suites.length === 1 ? "The suite passed on its last run." : `All ${suites.length} passed on their last run.`;
  // A pass only counts while it is recent. An older pass is not proof of this release.
  const cutoff = now.getTime() - freshHours * 60 * 60 * 1000;
  const stale = suites.filter((suite) => new Date(suite.lastRun.startedAt).getTime() < cutoff);
  if (stale.length) {
    return {
      id: "suites",
      label: "Suites",
      status: "check",
      detail: `${stale.length} of ${suites.length} passed more than ${freshHours} hours ago. Run ${stale.length === 1 ? "it" : "them"} again.`,
    };
  }
  return { id: "suites", label: "Suites", status: "pass", detail };
}

function ticketsGate(tickets) {
  if (tickets.length === 0) return { id: "tickets", label: "Ticket sign-off", status: "check", detail: "No tickets to sign off." };
  const blocked = tickets.filter((ticket) => ticket.signoff.state === "blocked");
  if (blocked.length) {
    return { id: "tickets", label: "Ticket sign-off", status: "fail", detail: `${blocked.length} of ${tickets.length} blocked by a failed or blocked case.` };
  }
  const open = tickets.filter((ticket) => ticket.signoff.state !== "ready");
  if (open.length) {
    return { id: "tickets", label: "Ticket sign-off", status: "check", detail: `${open.length} of ${tickets.length} not signed off yet.` };
  }
  return { id: "tickets", label: "Ticket sign-off", status: "pass", detail: `All ${tickets.length} signed off.` };
}

function performanceGate(latest) {
  if (!latest) return { id: "performance", label: "Performance", status: "check", detail: "No load test has run yet." };
  if (latest.status === "cancelled") {
    return { id: "performance", label: "Performance", status: "check", detail: "The latest load test was cancelled before it finished." };
  }
  if (latest.status !== "passed") {
    return { id: "performance", label: "Performance", status: "fail", detail: `The latest load test ended as ${latest.status}.` };
  }
  const endpoints = latest.result?.perEndpoint ?? [];
  const errors = endpoints.reduce((sum, endpoint) => sum + (endpoint.errors || 0), 0);
  if (errors > 0) {
    return { id: "performance", label: "Performance", status: "fail", detail: `${errors} failed requests in the latest load test.` };
  }
  return { id: "performance", label: "Performance", status: "pass", detail: `No failed requests in the latest load test (${latest.users} users, ${latest.seconds} s).` };
}

function changeGate(latest) {
  if (!latest) return { id: "changes", label: "Change coverage", status: "check", detail: "No change has been analysed yet." };
  const verdict = latest.verdict;
  if (verdict === "uncovered") {
    return { id: "changes", label: "Change coverage", status: "fail", detail: "The latest change is covered by no suite." };
  }
  if (verdict === "partly") {
    return { id: "changes", label: "Change coverage", status: "check", detail: "Some changed files have no suite." };
  }
  return { id: "changes", label: "Change coverage", status: "pass", detail: verdict === "no-changes" ? "No changed files." : "Every changed file is covered by a suite." };
}

/**
 * The release verdict. `enabled` lists the features the pack turns on. `suites` have `lastRun`; `tickets` have `signoff`;
 * `performance` is the latest load test (with `result.perEndpoint`); `change` is the latest pull-request analysis.
 */
export function releaseVerdict({ enabled = [], suites = [], tickets = [], performance = null, change = null, now = new Date(), freshHours = FRESH_HOURS }) {
  const gates = [suitesGate(suites, now, freshHours)];
  if (enabled.includes("ticket-qa")) gates.push(ticketsGate(tickets));
  if (enabled.includes("performance")) gates.push(performanceGate(performance));
  if (enabled.includes("pr-analysis")) gates.push(changeGate(change));

  const state = gates.some((gate) => gate.status === "fail") ? "not-ready" : gates.some((gate) => gate.status === "check") ? "conditional" : "ready";
  const failed = gates.filter((gate) => gate.status === "fail").length;
  const open = gates.filter((gate) => gate.status === "check").length;
  const summary = {
    "not-ready": `${failed} gate${failed === 1 ? "" : "s"} failing. Fix ${failed === 1 ? "it" : "them"} before release.`,
    conditional: `${open} gate${open === 1 ? "" : "s"} not proven yet. Run what is missing before release.`,
    ready: "Every gate passed on its latest result.",
  }[state];
  return { state, summary, gates };
}
