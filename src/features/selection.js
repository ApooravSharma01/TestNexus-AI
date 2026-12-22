// Test selection for a change: which tests a pull request needs, from the pack's coverage rules.
// Safety rule: a changed file that no rule maps never leads to skipping. It selects the pack's fallback run instead.
import { globToRegex } from "./pr-analysis.js";

/**
 * `files` are the changed files ({ path }). `rules` are the coverage rules; a rule may carry `grep`, a Playwright
 * grep expression, which is what a selection needs. Returns the selected tests, the combined grep, and the fallback.
 * No changed files selects nothing. An unmapped changed file adds the fallback grep.
 */
export function selectTests({ files, rules = [], fallbackGrep = "" }) {
  if (files.length === 0) return { selectedTests: [], grep: "", fallback: false, unmapped: [], mapped: 0 };
  const selected = new Map();
  const unmapped = [];
  let mapped = 0;
  for (const file of files) {
    const matching = rules.filter((rule) => rule.paths.some((glob) => globToRegex(glob).test(file.path)));
    const usable = matching.filter((rule) => typeof rule.grep === "string" && rule.grep.trim() !== "");
    if (usable.length === 0) {
      unmapped.push(file.path);
      continue;
    }
    mapped += 1;
    for (const rule of usable) {
      const key = rule.grep;
      if (!selected.has(key)) selected.set(key, { grep: key, suites: [], because: [] });
      const entry = selected.get(key);
      entry.because.push(file.path);
      for (const suite of rule.suites ?? []) if (!entry.suites.includes(suite)) entry.suites.push(suite);
    }
  }
  const fallback = unmapped.length > 0;
  if (fallback) {
    if (!fallbackGrep) throw new Error("A changed file has no coverage rule and the pack names no fallbackGrep.");
    if (!selected.has(fallbackGrep)) selected.set(fallbackGrep, { grep: fallbackGrep, suites: [], because: [] });
    selected.get(fallbackGrep).because.push(...unmapped);
  }
  const selectedTests = [...selected.values()];
  return { selectedTests, grep: selectedTests.map((entry) => entry.grep).join("|"), fallback, unmapped, mapped };
}
