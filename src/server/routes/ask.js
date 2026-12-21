import { AppError } from "../../utils/app-error.js";
import { readJsonBody, sendJson } from "../http.js";
import { askDocs } from "../../features/ask.js";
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
