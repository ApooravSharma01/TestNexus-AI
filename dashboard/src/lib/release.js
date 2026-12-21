// The release verdict is computed from the suites' last results. It never reads a tracker or a repository.
const FAILED = ["failed", "error", "timeout"];

export function releaseVerdict(suites) {
  if (suites.length === 0) {
    return { state: "none", title: "No suites", detail: "Add suites to the product pack to get a release verdict." };
  }
  const failing = suites.filter((suite) => suite.lastRun && FAILED.includes(suite.lastRun.status));
  if (failing.length > 0) {
    return {
      state: "blocked",
      title: "Not ready",
      detail: `${failing.length} of ${suites.length} suites failed on their last run.`,
      suites: failing,
    };
  }
  const notPassed = suites.filter((suite) => !suite.lastRun || suite.lastRun.status !== "passed");
  if (notPassed.length > 0) {
    return {
      state: "incomplete",
      title: "Incomplete",
      detail: `${notPassed.length} of ${suites.length} suites have not passed yet.`,
      suites: notPassed,
    };
  }
  return { state: "ready", title: "Ready", detail: `All ${suites.length} suites passed on their last run.`, suites: [] };
}
