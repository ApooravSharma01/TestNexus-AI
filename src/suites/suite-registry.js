import { activeSuites } from "../products/pack.js";
import { validateSuites } from "./validate-suites.js";

/** The active pack's suites, validated. */
export function loadSuites() {
  return validateSuites(activeSuites());
}

/** What the dashboard may see of a suite. */
export function describeSuite(suite) {
  return {
    id: suite.id,
    label: suite.label,
    description: suite.description || "",
    live: Boolean(suite.live),
    // What the suite runs, shown to the user. A command is shown as its words; a pack never shows its folder path.
    run: suite.npmScript ? `npm run ${suite.npmScript}` : suite.command.join(" "),
  };
}
