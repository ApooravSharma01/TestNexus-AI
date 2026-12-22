import { AppError } from "../../utils/app-error.js";
import { readJsonBody, sendJson } from "../http.js";
import { askDocs } from "../../features/ask.js";
import { answerWithLocalModel } from "../../features/local-model.js";
import { feedbackSummary, saveFeedback } from "../../store/features.js";

/** Ask the docs (feature "ask"): answers with sources, and records whether each answer helped. */
export async function handleAsk(ctx, request, response, url) {
  const path = url.pathname;
  const method = request.method;

  if (method === "POST" && path === "/api/ask") {
    ctx.requireFeature("ask");
    const body = await readJsonBody(request);
    const answer = askDocs(ctx.pack.sourceFiles.docs, body.question);
    if (answer.error) throw new AppError(answer.error, 400, "QUESTION_INVALID");
    // The sections are always returned. A local model, when configured, adds a short answer written from them.
    answer.mode = "retrieval";
    if (ctx.localModel && answer.results.length > 0) {
      try {
        const started = Date.now();
        const written = await answerWithLocalModel({ question: answer.question, sections: answer.results, ...ctx.localModel, fetchImpl: ctx.fetchImpl });
        answer.mode = "local-model";
        answer.written = { ...written, durationMs: Date.now() - started };
      } catch (error) {
        answer.writtenError = error.message;
      }
    }
    sendJson(response, 200, answer);
    return true;
  }
  if (method === "POST" && path === "/api/ask/feedback") {
    ctx.requireFeature("ask");
    const body = await readJsonBody(request);
    if (typeof body.question !== "string" || typeof body.helpful !== "boolean") {
      throw new AppError("Feedback needs a question and helpful (true or false)", 400, "FEEDBACK_INVALID");
    }
    const id = saveFeedback(ctx.db, { question: body.question.slice(0, 500), helpful: body.helpful });
    sendJson(response, 201, { id });
    return true;
  }
  if (method === "GET" && path === "/api/ask/feedback") {
    ctx.requireFeature("ask");
    sendJson(response, 200, feedbackSummary(ctx.db));
    return true;
  }
  return false;
}
