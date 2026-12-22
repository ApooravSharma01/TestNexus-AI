// Optional local model for Ask. It writes a short answer from the document sections that retrieval found, using a
// model that runs on this machine (for example through Ollama). No API key is used, and the host must be loopback, so
// no text leaves the machine. Off unless LOCAL_MODEL is set; when it fails, Ask still returns the sections.
const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

const SYSTEM_PROMPT = [
  "You answer questions about a product from its documentation.",
  "Use only the numbered sections you are given. Cite the sections you use as [1], [2].",
  "If the sections do not answer the question, say so in one sentence. Do not guess.",
  "Keep the answer under 80 words.",
].join(" ");

/** Throws unless the host is a loopback address. Returns the parsed URL. */
export function checkLocalHost(host) {
  let url;
  try {
    url = new URL(host);
  } catch {
    throw new Error(`LOCAL_MODEL_HOST is not a valid URL: ${host}`);
  }
  if (url.protocol !== "http:" || !LOOPBACK.has(url.hostname)) {
    throw new Error(`LOCAL_MODEL_HOST must be http on this machine (127.0.0.1 or localhost), not ${url.hostname}`);
  }
  return url;
}

/** The user message: each section numbered, with its file and heading. */
export function buildPrompt(question, sections) {
  const numbered = sections.map((section, index) => `[${index + 1}] ${section.file} · ${section.heading}\n${section.snippet}`);
  return `Sections:\n${numbered.join("\n\n")}\n\nQuestion: ${question}`;
}

/**
 * Asks the local model for an answer. Returns { text, model }. Throws on a refused connection, an error status,
 * a timeout or an empty answer, so the caller can fall back to the sections.
 */
export async function answerWithLocalModel({ question, sections, host, model, timeoutMs = 60000, fetchImpl = fetch }) {
  if (!model) throw new Error("No local model is set (LOCAL_MODEL).");
  if (sections.length === 0) throw new Error("No sections to answer from.");
  const url = checkLocalHost(host);
  const response = await fetchImpl(new URL("/api/chat", url), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: buildPrompt(question, sections) },
      ],
      options: { temperature: 0 },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`The local model answered HTTP ${response.status}.`);
  const body = await response.json();
  const text = String(body?.message?.content || "").trim();
  if (!text) throw new Error("The local model returned an empty answer.");
  return { text, model };
}
