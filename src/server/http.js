import { AppError } from "../utils/app-error.js";

export const MAX_BODY = 64 * 1024;

export function sendJson(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
}

/** Reads a JSON request body. An empty body is an empty object. Oversized or malformed bodies are refused. */
export async function readJsonBody(request) {
  let text = "";
  for await (const chunk of request) {
    text += chunk;
    if (text.length > MAX_BODY) throw new AppError("Request body too large", 413, "BODY_TOO_LARGE");
  }
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError("The request body must be JSON", 400, "BAD_JSON");
  }
}
