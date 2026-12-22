import assert from "node:assert/strict";
import test from "node:test";

import { answerWithLocalModel, buildPrompt, checkLocalHost } from "../../src/features/local-model.js";

const SECTIONS = [
  { file: "refunds.md", heading: "Refunds", snippet: "Refunds go back within five working days." },
  { file: "orders.md", heading: "Statuses", snippet: "An order is shipped when it leaves the warehouse." },
];

/** A fake local model: records the request and answers with the given body. */
function fakeModel(reply, { status = 200 } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(init.body), signal: init.signal });
    return { ok: status === 200, status, json: async () => reply };
  };
  return { calls, fetchImpl };
}

test("the local model must be on this machine, over plain http", () => {
  assert.equal(checkLocalHost("http://127.0.0.1:11434").hostname, "127.0.0.1");
  assert.equal(checkLocalHost("http://localhost:11434").hostname, "localhost");
  assert.throws(() => checkLocalHost("https://example.com"), /must be http on this machine/);
  assert.throws(() => checkLocalHost("http://10.0.0.5:11434"), /not 10\.0\.0\.5/);
  assert.throws(() => checkLocalHost("not a url"), /not a valid URL/);
});

test("the prompt numbers each section so the answer can cite it", () => {
  const prompt = buildPrompt("how long does a refund take", SECTIONS);
  assert.ok(prompt.includes("[1] refunds.md · Refunds"));
  assert.ok(prompt.includes("[2] orders.md · Statuses"));
  assert.ok(prompt.endsWith("Question: how long does a refund take"));
});

test("an answer comes back with the model's text and name, and a timeout is set", async () => {
  const model = fakeModel({ message: { content: "Refunds take five working days [1]." } });
  const result = await answerWithLocalModel({
    question: "how long does a refund take",
    sections: SECTIONS,
    host: "http://127.0.0.1:11434",
    model: "qwen2.5:7b-instruct",
    fetchImpl: model.fetchImpl,
  });
  assert.deepEqual(result, { text: "Refunds take five working days [1].", model: "qwen2.5:7b-instruct" });
  const [call] = model.calls;
  assert.equal(call.url, "http://127.0.0.1:11434/api/chat");
  assert.equal(call.body.stream, false);
  assert.equal(call.body.options.temperature, 0);
  assert.equal(call.body.messages[0].role, "system");
  assert.ok(call.signal, "the request has a timeout signal");
});

test("the model is never asked without a model name or without sections", async () => {
  const model = fakeModel({ message: { content: "x" } });
  await assert.rejects(answerWithLocalModel({ question: "q", sections: SECTIONS, host: "http://127.0.0.1:11434", model: "", fetchImpl: model.fetchImpl }), /No local model is set/);
  await assert.rejects(answerWithLocalModel({ question: "q", sections: [], host: "http://127.0.0.1:11434", model: "m", fetchImpl: model.fetchImpl }), /No sections/);
  assert.equal(model.calls.length, 0);
});

test("an error status or an empty answer is an error, so the caller can fall back", async () => {
  await assert.rejects(answerWithLocalModel({ question: "q", sections: SECTIONS, host: "http://127.0.0.1:11434", model: "m", fetchImpl: fakeModel({}, { status: 500 }).fetchImpl }), /HTTP 500/);
  await assert.rejects(answerWithLocalModel({ question: "q", sections: SECTIONS, host: "http://127.0.0.1:11434", model: "m", fetchImpl: fakeModel({ message: { content: "  " } }).fetchImpl }), /empty answer/);
});
