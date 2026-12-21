import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { promisify } from "node:util";

import { AppError } from "../utils/app-error.js";

const run = promisify(execFile);
const REF_PATTERN = /^[A-Za-z0-9._/-]{1,200}$/;

/** A branch, tag or commit name. Checked before it reaches git, and never passed through a shell. */
export function checkRef(ref) {
  if (typeof ref !== "string" || !REF_PATTERN.test(ref) || ref.includes("..") || ref.startsWith("-")) {
    throw new AppError(`"${ref}" is not a valid branch, tag or commit name`, 400, "REF_INVALID");
  }
  return ref;
}

/** git's numstat shows renames as "old => new" or "dir/{old => new}/file"; this returns the new path. */
export function newPathOf(raw) {
  const brace = raw.match(/^(.*)\{(.*) => (.*)\}(.*)$/);
  if (brace) return `${brace[1]}${brace[3]}${brace[4]}`.replace(/\/\//g, "/");
  const arrow = raw.indexOf(" => ");
  return arrow >= 0 ? raw.slice(arrow + 4) : raw;
}

/** Parses `git diff --numstat` output into [{ path, added, removed }]. Binary files count as zero lines. */
export function parseNumstat(text) {
  return text
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [added, removed, ...rest] = line.split("\t");
      return {
        path: newPathOf(rest.join("\t")),
        added: added === "-" ? 0 : Number(added),
        removed: removed === "-" ? 0 : Number(removed),
      };
    });
}

/**
 * Files changed between `base` and `head` in a local clone. Reads only: `git diff` never changes the repository.
 * `repo` is the folder of the clone, passed in by the server from the environment variable the pack names.
 */
export async function changedFiles({ repo, base, head, timeoutMs = 20000 }) {
  checkRef(base);
  checkRef(head);
  if (!repo) throw new AppError("The repository folder is not set (the environment variable named by the pack is empty)", 400, "REPO_NOT_SET");
  if (!existsSync(repo)) throw new AppError(`The repository folder does not exist: ${repo}`, 400, "REPO_NOT_FOUND");
  try {
    const { stdout } = await run("git", ["-C", repo, "-c", "core.quotepath=off", "diff", "--numstat", "-M", `${base}...${head}`], {
      timeout: timeoutMs,
      maxBuffer: 16 * 1024 * 1024,
    });
    return parseNumstat(stdout);
  } catch (error) {
    const detail = (error.stderr || error.message || "").toString().split("\n")[0].slice(0, 200);
    throw new AppError(`git could not compare ${base} and ${head}: ${detail}`, 400, "GIT_DIFF_FAILED");
  }
}
