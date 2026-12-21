// Pull-request analysis: which suites a change needs, and which changed files no suite covers.
// Coverage rules come from the pack (coverage.json): [{ "paths": ["src/checkout/**"], "suites": ["checkout-e2e"] }].

/** A glob with ** (any folders), * (within one folder) and ? (one character), anchored to the whole path. */
export function globToRegex(glob) {
  let pattern = "";
  for (let i = 0; i < glob.length; i += 1) {
    const char = glob[i];
    if (char === "*" && glob[i + 1] === "*") {
      const slash = glob[i + 2] === "/";
      pattern += slash ? "(?:.*/)?" : ".*";
      i += slash ? 2 : 1;
    } else if (char === "*") {
      pattern += "[^/]*";
    } else if (char === "?") {
      pattern += "[^/]";
    } else {
      pattern += char.replace(/[.+^${}()|[\]\\]/g, "\\$&");
    }
  }
  return new RegExp(`^${pattern}$`);
}

/** Validates coverage rules, so a bad file fails when the analysis runs, with a clear message. */
export function checkCoverage(rules) {
  if (!Array.isArray(rules)) throw new Error("coverage.json must be a list of rules");
  for (const rule of rules) {
    if (!rule || !Array.isArray(rule.paths) || rule.paths.length === 0 || !rule.paths.every((p) => typeof p === "string")) {
      throw new Error('every coverage rule needs a non-empty "paths" list');
    }
    if (!Array.isArray(rule.suites) || !rule.suites.every((s) => typeof s === "string")) {
      throw new Error('every coverage rule needs a "suites" list of suite ids');
    }
  }
  return rules;
}

/** The suites a changed path needs, from the rules that match it. */
export function suitesFor(path, rules) {
  const suites = new Set();
  for (const rule of rules) {
    if (rule.paths.some((glob) => globToRegex(glob).test(path))) rule.suites.forEach((suite) => suites.add(suite));
  }
  return [...suites].sort();
}

/**
 * Builds the review: each changed file with its suites, the files no rule covers, the suites to run,
 * and a verdict: "no-changes", "covered" (every file is mapped), "partly" or "uncovered".
 */
export function analyzeChanges({ files, rules = [], knownSuiteIds = null }) {
  const mapped = files.map((file) => ({ ...file, suites: suitesFor(file.path, rules) }));
  const unmapped = mapped.filter((file) => file.suites.length === 0).map((file) => file.path);
  const suggested = [...new Set(mapped.flatMap((file) => file.suites))].sort();
  const unknown = knownSuiteIds ? suggested.filter((id) => !knownSuiteIds.includes(id)) : [];
  let verdict = "covered";
  if (files.length === 0) verdict = "no-changes";
  else if (unmapped.length === files.length) verdict = "uncovered";
  else if (unmapped.length > 0) verdict = "partly";
  return {
    verdict,
    summary: {
      files: files.length,
      added: files.reduce((sum, file) => sum + file.added, 0),
      removed: files.reduce((sum, file) => sum + file.removed, 0),
    },
    files: mapped,
    unmapped,
    suggestedSuites: suggested.filter((id) => !unknown.includes(id)),
    unknownSuites: unknown,
  };
}
