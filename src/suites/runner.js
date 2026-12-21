import { spawn } from "node:child_process";

import { AppError } from "../utils/app-error.js";
import { projectRoot } from "../utils/project-root.js";

const SCRIPT_NAME = /^[a-zA-Z0-9:_.-]+$/;
export const MAX_OUTPUT = 20000;

/** The command a suite runs: `npm run <npmScript>`. The script name is checked first, so it can't inject arguments. */
export function commandFor(npmScript) {
  if (!SCRIPT_NAME.test(npmScript || "")) {
    throw new AppError(`Invalid npm script name "${npmScript}"`, 500, "SUITE_SCRIPT_INVALID");
  }
  return { command: "npm", args: ["run", npmScript] };
}

/** Working folder for a suite: the folder named by the suite's cwd variable, or the project root. */
export function workingFolderFor(suite, env = process.env) {
  if (!suite.cwd) return projectRoot;
  const folder = env[suite.cwd];
  if (!folder) throw new AppError(`Suite "${suite.id}" needs the environment variable ${suite.cwd} to name its folder`, 500, "SUITE_CWD_NOT_SET");
  return folder;
}

function stopGroup(child, signal) {
  // On Unix the child leads its own process group, so the whole tree (npm and the tests it starts) gets the signal.
  try {
    if (process.platform !== "win32" && child.pid) process.kill(-child.pid, signal);
    else child.kill(signal);
  } catch {
    // The process already exited.
  }
}

/**
 * Starts one command and returns a handle: `promise` resolves with how it ended, and `cancel()` stops it.
 * Results: status is "passed", "failed", "error", "timeout" or "cancelled"; output keeps the last MAX_OUTPUT characters.
 * `spawnImpl` and `timeoutMs` exist so tests can run fake commands.
 */
export function startCommand({ command, args }, { cwd = projectRoot, timeoutMs = 30 * 60 * 1000, spawnImpl = spawn } = {}) {
  let child = null;
  let cancelRequested = false;
  let timedOut = false;
  let timer = null;

  const promise = new Promise((resolvePromise) => {
    const started = Date.now();
    let output = "";
    const keep = (chunk) => {
      output = (output + chunk.toString()).slice(-MAX_OUTPUT);
    };
    const finish = (fields) => resolvePromise({ durationMs: Date.now() - started, output, ...fields });

    try {
      child = spawnImpl(command, args, { cwd, env: process.env, detached: process.platform !== "win32" });
    } catch (error) {
      finish({ status: "error", exitCode: null, output: error.message });
      return;
    }
    timer = setTimeout(() => {
      timedOut = true;
      stopGroup(child, "SIGTERM");
    }, timeoutMs);
    child.stdout?.on("data", keep);
    child.stderr?.on("data", keep);
    child.on("error", (error) => {
      clearTimeout(timer);
      finish({ status: "error", exitCode: null, output: `${output}\n${error.message}`.trim() });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      let status = code === 0 ? "passed" : "failed";
      if (cancelRequested) status = "cancelled";
      else if (timedOut) status = "timeout";
      finish({ status, exitCode: code });
    });
  });

  return {
    promise,
    cancel() {
      cancelRequested = true;
      if (child) stopGroup(child, "SIGTERM");
    },
  };
}

/** Starts a suite: its argument list in its folder when it has one, otherwise its npm script in the project root. */
export function runSuite(suite, options = {}) {
  const cwd = workingFolderFor(suite);
  if (suite.command) return startCommand({ command: suite.command[0], args: suite.command.slice(1) }, { ...options, cwd });
  return startCommand(commandFor(suite.npmScript), { ...options, cwd });
}
