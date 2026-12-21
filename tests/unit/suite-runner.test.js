import assert from "node:assert/strict";
import test from "node:test";

import { commandFor, startCommand } from "../../src/suites/runner.js";

const node = (code) => ({ command: process.execPath, args: ["-e", code] });

test("a script name must be a plain npm script name", () => {
  assert.deepEqual(commandFor("test:e2e"), { command: "npm", args: ["run", "test:e2e"] });
  assert.throws(() => commandFor("x; rm -rf /"), /Invalid npm script name/);
  assert.throws(() => commandFor(""), /Invalid npm script name/);
});

test("a passing command resolves passed with its output", async () => {
  const result = await startCommand(node("console.log('hello')")).promise;
  assert.equal(result.status, "passed");
  assert.equal(result.exitCode, 0);
  assert.match(result.output, /hello/);
});

test("a failing command resolves failed with its exit code", async () => {
  const result = await startCommand(node("process.exit(3)")).promise;
  assert.equal(result.status, "failed");
  assert.equal(result.exitCode, 3);
});

test("a command that cannot start resolves error, not a crash", async () => {
  const result = await startCommand({ command: "/no/such/binary-for-tests", args: [] }).promise;
  assert.equal(result.status, "error");
  assert.equal(result.exitCode, null);
});

test("a command that runs past its timeout resolves timeout", async () => {
  const result = await startCommand(node("setTimeout(() => {}, 60000)"), { timeoutMs: 200 }).promise;
  assert.equal(result.status, "timeout");
});

test("cancel stops a running command and resolves cancelled", async () => {
  const handle = startCommand(node("setTimeout(() => {}, 60000)"));
  setTimeout(() => handle.cancel(), 100);
  const result = await handle.promise;
  assert.equal(result.status, "cancelled");
});

test("output keeps only the last part of a long log", async () => {
  const result = await startCommand(node("process.stdout.write('x'.repeat(30000))")).promise;
  assert.equal(result.output.length, 20000);
});

test("a suite with a command runs that argument list in the folder named by its cwd variable", async () => {
  const { runSuite, workingFolderFor } = await import("../../src/suites/runner.js");
  const suite = { id: "x", label: "x", command: [process.execPath, "-e", "console.log(process.cwd())"], cwd: "TEST_FOLDER_VAR" };
  process.env.TEST_FOLDER_VAR = process.cwd();
  try {
    assert.equal(workingFolderFor(suite), process.cwd());
    const result = await runSuite(suite).promise;
    assert.equal(result.status, "passed");
    assert.match(result.output, new RegExp(process.cwd().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  } finally {
    delete process.env.TEST_FOLDER_VAR;
  }
});

test("a suite whose cwd variable is not set is refused with a clear error", async () => {
  const { workingFolderFor } = await import("../../src/suites/runner.js");
  assert.throws(() => workingFolderFor({ id: "x", cwd: "TEST_UNSET_VAR" }, {}), /needs the environment variable TEST_UNSET_VAR/);
});
