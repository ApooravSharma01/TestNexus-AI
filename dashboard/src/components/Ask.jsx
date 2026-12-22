import { useState } from "react";

export function Ask() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState(null);
  const [error, setError] = useState("");
  const [voted, setVoted] = useState(false);
  const [busy, setBusy] = useState(false);

  async function ask(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setVoted(false);
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error?.message || "The question could not be answered.");
      setAnswer(body);
    } catch (err) {
      setError(err.message);
      setAnswer(null);
    } finally {
      setBusy(false);
    }
  }

  async function feedback(helpful) {
    await fetch("/api/ask/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: answer.question, helpful }),
    });
    setVoted(true);
  }

  return (
    <div className="stack-lg">
      <section className="panel" aria-labelledby="ask-heading">
        <div className="panel-head">
          <div>
            <h2 id="ask-heading">Ask the docs</h2>
            <p className="muted small">Finds the sections of the product&rsquo;s documents that answer a question. Every answer shows its source. When a local model is set, it also writes a short answer from those sections.</p>
          </div>
        </div>
        <form className="ask-form" onSubmit={ask}>
          <label className="visually-hidden" htmlFor="question">Question</label>
          <input id="question" type="search" placeholder="Ask a question about this product's documents" value={question} onChange={(e) => setQuestion(e.target.value)} minLength={3} maxLength={500} required />
          <button type="submit" className="button" disabled={busy}>
            {busy ? "Searching…" : "Ask"}
          </button>
        </form>
        {error && <p className="notice notice-error" role="alert">{error}</p>}
      </section>

      {answer && (
        <section className="panel" aria-live="polite" aria-label="Answers">
          <div className="panel-head">
            <p className="muted small">Searched {answer.searchedSections} sections.</p>
            {!voted ? (
              <div className="feedback" role="group" aria-label="Was this helpful?">
                <span className="muted small">Helpful?</span>
                <button type="button" className="button ghost small" onClick={() => feedback(true)}>Yes</button>
                <button type="button" className="button ghost small" onClick={() => feedback(false)}>No</button>
              </div>
            ) : (
              <span className="muted small">Thanks, feedback recorded.</span>
            )}
          </div>
          {answer.written ? (
            <div className="written-answer" aria-label="Written answer">
              <p className="muted small">
                Written by {answer.written.model} on this machine in {(answer.written.durationMs / 1000).toFixed(1)} s, from the sections
                below. Check the cited sections before you rely on it.
              </p>
              <p>{answer.written.text}</p>
            </div>
          ) : answer.writtenError ? (
            <p className="muted small">The local model was not used ({answer.writtenError}). The matching sections are shown instead.</p>
          ) : (
            <p className="muted small">Retrieval only. Set LOCAL_MODEL to have a local model write a short answer from these sections.</p>
          )}
          {answer.results.length === 0 ? (
            <p className="muted">No section of the documents matches this question.</p>
          ) : (
            <ol className="answers">
              {answer.results.map((result) => (
                <li key={`${result.file}-${result.heading}`}>
                  <div className="answer-source mono small">
                    {result.file} · {result.heading}
                  </div>
                  <p>{result.snippet}</p>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </div>
  );
}
