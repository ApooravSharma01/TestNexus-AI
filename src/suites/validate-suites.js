import { AppError } from "../utils/app-error.js";

const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
const ENV_NAME = /^[A-Z][A-Z0-9_]*$/;
const SCRIPT_NAME = /^[a-zA-Z0-9:_.-]+$/;

function fail(message) {
  throw new AppError(message, 500, "SUITE_REGISTRY_INVALID");
}

/**
 * Checks a list of suites. A suite is:
 *   { id, label, description?, live?, cwd?, npmScript }  or  { id, label, description?, live?, cwd?, command: [argv...] }
 * `npmScript` runs `npm run <script>` in the project root. `command` runs an argument list (no shell) in `cwd`.
 * `cwd` is the NAME of an environment variable holding the working folder, so no path is written in the pack.
 * An empty list is valid: an engine with no product has no suites.
 */
export function validateSuites(suites) {
  if (!Array.isArray(suites)) fail("Suite list must be an array");
  const seen = new Set();
  for (const suite of suites) {
    if (!suite || typeof suite !== "object") fail("Each suite must be an object");
    if (!suite.label) fail(`Suite "${suite.id}" is missing "label"`);
    if (!suite.id) fail('Suite is missing "id"');
    if (!ID_PATTERN.test(suite.id)) fail(`Suite id "${suite.id}" must be lowercase letters, digits and dashes`);
    if (seen.has(suite.id)) fail(`Duplicate suite id "${suite.id}"`);
    seen.add(suite.id);

    const hasScript = suite.npmScript !== undefined;
    const hasCommand = suite.command !== undefined;
    if (hasScript === hasCommand) fail(`Suite "${suite.id}" needs exactly one of "npmScript" or "command"`);
    if (hasScript && (typeof suite.npmScript !== "string" || !SCRIPT_NAME.test(suite.npmScript))) {
      fail(`Suite "${suite.id}" has an invalid npmScript`);
    }
    if (hasCommand) {
      if (!Array.isArray(suite.command) || suite.command.length === 0 || !suite.command.every((part) => typeof part === "string" && part.length > 0)) {
        fail(`Suite "${suite.id}" command must be a non-empty list of strings`);
      }
    }
    if (suite.cwd !== undefined && (typeof suite.cwd !== "string" || !ENV_NAME.test(suite.cwd))) {
      fail(`Suite "${suite.id}" cwd must be the name of an environment variable (uppercase letters, digits, underscores)`);
    }
    if (suite.live !== undefined && typeof suite.live !== "boolean") fail(`Suite "${suite.id}" field "live" must be true or false`);
  }
  return suites;
}
