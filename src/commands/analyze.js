// npm run analyze -- --project <pack> --repo <owner/name> --pr <number> --out <json> [--markdown <md>]
// Reads a pull request's changed files from GitHub (token from GITHUB_TOKEN, read-only), selects the tests they need
// from the pack's coverage rules, and writes a JSON report and an optional Markdown summary. Exit 0 when the report is written.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { loadPackProfile } from "../products/load-pack.js";
import { checkCoverage } from "../features/pr-analysis.js";
import { selectTests } from "../features/selection.js";
import { listPullRequestFiles } from "../sources/github-pr.js";

const FLAGS = ["project", "repo", "pr", "out", "markdown", "files"];

/** Reads --flag value pairs. Unknown flags are an error, so a typo cannot silently change the selection. */
export function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i];
    if (!flag.startsWith("--") || !FLAGS.includes(flag.slice(2))) throw new Error(`Unknown or misplaced argument "${flag}". Allowed: ${FLAGS.map((f) => `--${f}`).join(", ")}.`);
    if (argv[i + 1] === undefined) throw new Error(`${flag} needs a value.`);
    args[flag.slice(2)] = argv[i + 1];
  }
  return args;
}

/**
 * The selection for one pull request. `files` may be given directly (for offline runs and tests); otherwise they are
 * read from GitHub. Returns the report the CI workflow reads: selectedTests, grep, fallback, unmapped and a verdict.
 */
export async function analyzePullRequest({ project, repo, pr, files, token = "", fetchImpl, productsDir }) {
  const pack = loadPackProfile(project, productsDir ? { productsDir } : undefined);
  const rules = pack.sourceFiles.coverage ? checkCoverage(JSON.parse(readFileSync(pack.sourceFiles.coverage, "utf8"))) : [];
  const fallbackGrep = pack.sources.coverage?.fallbackGrep || "";
  const changed = files ?? (await listPullRequestFiles({ repo, number: pr, token, fetchImpl }));
  const selection = selectTests({ files: changed, rules, fallbackGrep });
  return {
    project: pack.id,
    repo: repo ?? null,
    pr: pr === undefined ? null : Number(pr),
    changedFiles: changed.length,
    verdict: selection.selectedTests.length > 0 ? "run" : "skip",
    ...selection,
    createdAt: new Date().toISOString(),
  };
}

/** The Markdown summary written to the job summary. */
export function summaryMarkdown(report) {
  const lines = [`## TestNexus AI selection: ${report.project}`, "", `Changed files: ${report.changedFiles}. Verdict: **${report.verdict}**.`];
  if (report.fallback) lines.push("", `Some changed files have no coverage rule (${report.unmapped.length}). The fallback run was selected so nothing is skipped by mistake.`);
  if (report.selectedTests.length) {
    lines.push("", "| Grep | Because of |", "|---|---|");
    for (const entry of report.selectedTests) lines.push(`| \`${entry.grep}\` | ${entry.because.slice(0, 5).map((p) => `\`${p}\``).join(", ")}${entry.because.length > 5 ? " …" : ""} |`);
  }
  return `${lines.join("\n")}\n`;
}

export async function main(argv = process.argv.slice(2)) {
  let args;
  try {
    args = parseArgs(argv);
  } catch (error) {
    console.error(error.message);
    return 2;
  }
  if (!args.project || !args.out) {
    console.error("Usage: npm run analyze -- --project <pack> --repo <owner/name> --pr <number> --out <json> [--markdown <md>] [--files <json>]");
    return 2;
  }
  try {
    const files = args.files ? JSON.parse(readFileSync(resolve(args.files), "utf8")) : undefined;
    const token = process.env.GITHUB_TOKEN || "";
    if (!files && !args.repo) throw new Error("--repo owner/name is needed to read the pull request.");
    const report = await analyzePullRequest({ project: args.project, repo: args.repo, pr: args.pr, files, token });
    mkdirSync(dirname(resolve(args.out)), { recursive: true });
    writeFileSync(resolve(args.out), `${JSON.stringify(report, null, 2)}\n`);
    if (args.markdown) {
      mkdirSync(dirname(resolve(args.markdown)), { recursive: true });
      writeFileSync(resolve(args.markdown), summaryMarkdown(report));
    }
    console.log(`${report.verdict}: ${report.changedFiles} changed file(s), grep "${report.grep}"${report.fallback ? " (fallback)" : ""}`);
    return 0;
  } catch (error) {
    console.error(error.message);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main();
}
